// Cancelamento do evento (spec F07 §6, D9): uma transação sob lockEvent muda o evento e a cascata de ingressos.
import type pg from 'pg';
import { lockEvent, withTx } from '../db.js';

export type CancelResult = 'cancelled' | 'not_found' | 'not_published';

const CANCEL_EVENT_SQL = `UPDATE events SET status = 'cancelled', cancelled_at = now(), updated_at = now()
  WHERE id = $1 AND status = 'published'`;

const CANCEL_TICKETS_SQL = `UPDATE tickets
  SET status = CASE status WHEN 'confirmed' THEN 'refunded' WHEN 'pending' THEN 'cancelled' END
  WHERE event_id = $1 AND status IN ('pending', 'confirmed')`;

export async function cancelEvent(input: { orgId: string; eventId: string }, opts: { pool?: pg.Pool } = {}): Promise<CancelResult> {
  return withTx(async (tx): Promise<CancelResult> => {
    const event = await lockEvent(tx, input.eventId);
    if (event === null || event.organizerId !== input.orgId) return 'not_found';
    if (event.status !== 'published') return 'not_published';
    await tx.query(CANCEL_EVENT_SQL, [input.eventId]);
    await tx.query(CANCEL_TICKETS_SQL, [input.eventId]);
    return 'cancelled';
  }, opts.pool);
}
