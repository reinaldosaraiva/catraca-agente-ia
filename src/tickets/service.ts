import type pg from 'pg';
import { getEventStats, getPool, lockEvent, mapTicketRow, withTx } from '../db.js';
import type { TicketChannel, TicketRow } from '../domain.js';
import { isValidEmail, normalizeEmail } from '../format.js';
import { newId } from '../ids.js';
import { cardLast4, isValidCardNumber } from './card.js';
import { generateTicketCode } from './code.js';
import { decideGateway, type GatewayDecision } from './gateway.js';
import type { PurchaseInput, PurchaseResult, TicketView, UserTicketView } from './types.js';

const MAX_ID_LENGTH = 64; // corte antes do banco para ids vindos de fora
const TICKET_CODE_LENGTH = 8;
const MAX_INSERT_ATTEMPTS = 10;
const CHANNELS: readonly TicketChannel[] = Object.freeze(['web', 'partner']);

export class TicketInsertError extends Error {
  override name = 'TicketInsertError';
}

export function toTicketView(row: TicketRow): TicketView {
  return {
    ticketId: row.id,
    code: row.code,
    eventId: row.eventId,
    status: row.status,
    checkedIn: row.checkedInAt !== null,
    channel: row.channel,
    buyerEmail: row.buyerEmail,
    userId: row.userId,
    priceCents: row.priceCents,
    createdAt: row.createdAt,
    resolvedAt: row.resolvedAt,
  };
}

function isBoundedId(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= MAX_ID_LENGTH;
}

function hasConsistentBuyer(input: PurchaseInput): boolean {
  if (input.channel === 'web') return isBoundedId(input.userId);
  return input.userId === null;
}

function isValidPurchase(input: PurchaseInput): boolean {
  return (
    isBoundedId(input.eventId) &&
    CHANNELS.includes(input.channel) &&
    typeof input.buyerEmail === 'string' &&
    isValidEmail(normalizeEmail(input.buyerEmail)) &&
    isValidCardNumber(input.cardNumber) &&
    hasConsistentBuyer(input)
  );
}

// created_at e gateway_respond_at saem do mesmo clock_timestamp() (decisão local 3).
const INSERT_TICKET_SQL = `
  WITH clock AS (SELECT clock_timestamp() AS ts)
  INSERT INTO tickets (id, code, event_id, user_id, buyer_email, channel, price_cents, status,
                       card_last4, gateway_outcome, gateway_respond_at, created_at)
  SELECT $1, $2, $3, $4, $5, $6, $7, 'pending', $8, $9,
         clock.ts + make_interval(secs => $10::double precision / 1000), clock.ts
  FROM clock
  ON CONFLICT DO NOTHING
  RETURNING *`;

async function insertPendingTicket(
  tx: pg.PoolClient,
  input: PurchaseInput,
  priceCents: number,
  decision: GatewayDecision,
): Promise<TicketRow> {
  for (let attempt = 1; attempt <= MAX_INSERT_ATTEMPTS; attempt += 1) {
    const { rows } = await tx.query(INSERT_TICKET_SQL, [
      newId('tkt'),
      generateTicketCode(),
      input.eventId,
      input.userId,
      normalizeEmail(input.buyerEmail),
      input.channel,
      priceCents,
      cardLast4(input.cardNumber),
      decision.outcome,
      decision.delayMs,
    ]);
    if (rows[0]) return mapTicketRow(rows[0]);
  }
  throw new TicketInsertError(`sem id/código livre após ${MAX_INSERT_ATTEMPTS} tentativas`);
}

export async function purchaseTicket(
  input: PurchaseInput,
  opts: { pool?: pg.Pool; random?: () => number } = {},
): Promise<PurchaseResult> {
  if (!isValidPurchase(input)) return { ok: false, error: 'invalid_request' };
  const decision = decideGateway(input.cardNumber, { random: opts.random });
  return withTx(async (tx): Promise<PurchaseResult> => {
    const event = await lockEvent(tx, input.eventId);
    if (event === null || event.status !== 'published') return { ok: false, error: 'event_not_available' };
    const stats = await getEventStats(tx, input.eventId);
    if (stats === null || stats.available <= 0) return { ok: false, error: 'sold_out' };
    const row = await insertPendingTicket(tx, input, event.priceCents, decision);
    return { ok: true, ticket: toTicketView(row) };
  }, opts.pool);
}

export async function getTicket(ticketId: string): Promise<TicketView | null> {
  if (!isBoundedId(ticketId)) return null;
  const { rows } = await getPool().query('SELECT * FROM tickets WHERE id = $1', [ticketId]);
  return rows[0] ? toTicketView(mapTicketRow(rows[0])) : null;
}

export async function listTicketsByUser(userId: string): Promise<UserTicketView[]> {
  if (!isBoundedId(userId)) return [];
  const { rows } = await getPool().query(
    `SELECT t.*, e.name AS event_name, e.starts_at AS event_starts_at
     FROM tickets t JOIN events e ON e.id = t.event_id
     WHERE t.user_id = $1
     ORDER BY t.created_at DESC, t.id DESC`,
    [userId],
  );
  return rows.map((row) => ({
    ...toTicketView(mapTicketRow(row)),
    eventName: row.event_name as string,
    eventStartsAt: row.event_starts_at as Date,
  }));
}

export async function findTicketByCode(eventId: string, code: string): Promise<TicketView | null> {
  if (!isBoundedId(eventId) || typeof code !== 'string' || code.length > MAX_ID_LENGTH) return null;
  const normalized = code.trim().toUpperCase();
  if (normalized.length !== TICKET_CODE_LENGTH) return null;
  const { rows } = await getPool().query('SELECT * FROM tickets WHERE code = $1 AND event_id = $2', [
    normalized,
    eventId,
  ]);
  return rows[0] ? toTicketView(mapTicketRow(rows[0])) : null;
}
