import { afterAll, describe, expect, it } from 'vitest';
import { cancelEvent } from '../../src/cancel/cancel.js';
import { closePool, getPool } from '../../src/db.js';
import { purchaseTicket } from '../../src/tickets/service.js';
import type { PurchaseResult } from '../../src/tickets/types.js';
import { HAS_DATABASE } from '../helpers/f03.js';
import { newOrganizerUser, publishedEventOf } from './helpers.js';

afterAll(closePool);

const ROUNDS = 20;
const BUYERS = 30;

describe.skipIf(!HAS_DATABASE)('compras concorrentes durante o cancelamento (X06, F07-RN04)', () => {
  it(`${ROUNDS} rodadas de ${BUYERS} compras com cancelamento no meio terminam sem pendente nem confirmado`, async () => {
    const org = await newOrganizerUser();
    let okTotal = 0;
    let refusedTotal = 0;
    for (let round = 0; round < ROUNDS; round += 1) {
      const event = await publishedEventOf(org.id, { capacity: 50 });
      const buy = (): Promise<PurchaseResult> =>
        purchaseTicket({ eventId: event.id, channel: 'partner', buyerEmail: 'x06@example.com', userId: null, cardNumber: '4000000000000003' });
      const firstHalf = Array.from({ length: BUYERS / 2 }, buy);
      const cancel = cancelEvent({ orgId: org.id, eventId: event.id });
      const secondHalf = Array.from({ length: BUYERS / 2 }, buy);
      const [results, cancelled] = await Promise.all([Promise.all([...firstHalf, ...secondHalf]), cancel]);
      expect(cancelled).toBe('cancelled');

      const failures = results.flatMap((r) => (r.ok ? [] : [r.error]));
      expect(failures.filter((e) => e !== 'event_not_available')).toEqual([]);
      const { rows } = await getPool().query('SELECT id, status FROM tickets WHERE event_id = $1', [event.id]);
      expect(rows.filter((r) => r.status === 'pending' || r.status === 'confirmed')).toHaveLength(0);
      const created = results.filter((r) => r.ok).map((r) => (r.ok ? r.ticket.ticketId : ''));
      expect(rows.map((r) => r.id as string).sort()).toEqual(created.sort());
      expect(rows.every((r) => r.status === 'cancelled')).toBe(true);
      okTotal += created.length;
      refusedTotal += failures.length;
    }
    expect(okTotal).toBeGreaterThan(0);
    expect(refusedTotal).toBeGreaterThan(0);
  });
});
