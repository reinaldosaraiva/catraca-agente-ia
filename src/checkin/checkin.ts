// Check-in (spec F06 §6, R10): ordem fixa das mensagens e marcação atômica sob lockEvent (D7, DL2, DL3).
import type pg from 'pg';
import { lockEvent, withTx } from '../db.js';
import type { TicketStatus } from '../domain.js';

export const CHECKIN_MESSAGES = Object.freeze({
  invalid: 'Ingresso inválido para este evento',
  cancelled: 'Evento cancelado',
  notConfirmed: 'Ingresso não confirmado',
  used: 'Ingresso já utilizado',
  ok: 'Entrada liberada',
} as const);

export type CheckinMessage = (typeof CHECKIN_MESSAGES)[keyof typeof CHECKIN_MESSAGES];

export const MAX_CODE_INPUT_LENGTH = 64;
const MAX_EVENT_ID_LENGTH = 64;

export function normalizeCode(raw: string): string {
  return raw.trim().toUpperCase();
}

interface LockedTicket {
  id: string;
  status: TicketStatus;
  checked_in_at: Date | null;
}

async function lockTicket(tx: pg.PoolClient, eventId: string, code: string): Promise<LockedTicket | null> {
  const { rows } = await tx.query<LockedTicket>(
    'SELECT id, status, checked_in_at FROM tickets WHERE event_id = $1 AND code = $2 FOR UPDATE',
    [eventId, code],
  );
  return rows[0] ?? null;
}

async function markUsed(tx: pg.PoolClient, ticketId: string): Promise<boolean> {
  const result = await tx.query(
    "UPDATE tickets SET checked_in_at = now() WHERE id = $1 AND status = 'confirmed' AND checked_in_at IS NULL",
    [ticketId],
  );
  return (result.rowCount ?? 0) === 1;
}

export async function checkIn(input: { eventId: string; code: string }, opts: { pool?: pg.Pool } = {}): Promise<CheckinMessage> {
  if (input.eventId.length > MAX_EVENT_ID_LENGTH || input.code.length > MAX_CODE_INPUT_LENGTH) {
    return CHECKIN_MESSAGES.invalid;
  }
  const code = normalizeCode(input.code);
  if (code.length === 0) return CHECKIN_MESSAGES.invalid;
  return withTx(async (tx): Promise<CheckinMessage> => {
    const event = await lockEvent(tx, input.eventId);
    if (event === null) return CHECKIN_MESSAGES.invalid;
    const ticket = await lockTicket(tx, input.eventId, code);
    if (ticket === null) return CHECKIN_MESSAGES.invalid;
    if (event.status === 'cancelled') return CHECKIN_MESSAGES.cancelled;
    if (ticket.status !== 'confirmed') return CHECKIN_MESSAGES.notConfirmed;
    if (ticket.checked_in_at !== null) return CHECKIN_MESSAGES.used;
    return (await markUsed(tx, ticket.id)) ? CHECKIN_MESSAGES.ok : CHECKIN_MESSAGES.used;
  }, opts.pool);
}
