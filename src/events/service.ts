// Regras e consultas de eventos do organizador (spec F02 §4.1, D6, D7).
import type pg from 'pg';
import { getEventStats, getPool, lockEvent, mapEventRow, withTx } from '../db.js';
import type { EventRow } from '../domain.js';
import { newId } from '../ids.js';
import type { ValidEventInput } from './validation.js';

export interface PublicEvent {
  id: string;
  name: string;
  venue: string;
  startsAt: Date;
  priceCents: number;
  capacity: number;
  availableSeats: number; // event_stats.available (D6)
}

export type EventMutationError =
  | { ok: false; reason: 'not_found' }
  | { ok: false; reason: 'cancelled'; message: string }
  | { ok: false; reason: 'not_draft'; message: string }
  | { ok: false; reason: 'capacity_below_occupied'; message: string; occupied: number };

export type EventMutationResult = { ok: true; event: EventRow } | EventMutationError;

export const CANCELLED_MESSAGE = 'Evento cancelado não pode ser alterado.';
export const NOT_DRAFT_MESSAGE = 'Só rascunho pode ser publicado.';

export function capacityBelowOccupiedMessage(occupied: number): string {
  return `A lotação não pode ser menor que as vagas ocupadas (${occupied}).`;
}

const NOT_FOUND: EventMutationError = Object.freeze({ ok: false, reason: 'not_found' });
const CANCELLED: EventMutationError = Object.freeze({ ok: false, reason: 'cancelled', message: CANCELLED_MESSAGE });
const NOT_DRAFT: EventMutationError = Object.freeze({ ok: false, reason: 'not_draft', message: NOT_DRAFT_MESSAGE });

const PUBLIC_EVENT_SELECT = `
  SELECT e.id, e.name, e.venue, e.starts_at, e.price_cents, e.capacity, s.available
    FROM events e JOIN event_stats s ON s.event_id = e.id
   WHERE e.status = 'published'`;

function mapPublicEvent(row: Record<string, unknown>): PublicEvent {
  return {
    id: row.id as string,
    name: row.name as string,
    venue: row.venue as string,
    startsAt: row.starts_at as Date,
    priceCents: Number(row.price_cents),
    capacity: Number(row.capacity),
    availableSeats: Number(row.available),
  };
}

export async function createEvent(organizerId: string, input: ValidEventInput): Promise<EventRow> {
  const { rows } = await getPool().query(
    `INSERT INTO events (id, organizer_id, name, venue, starts_at, capacity, price_cents, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'draft') RETURNING *`,
    [newId('evt'), organizerId, input.name, input.venue, input.startsAt, input.capacity, input.priceCents],
  );
  return mapEventRow(rows[0]);
}

// Trava a linha (D7) e devolve o evento só se for do organizador; caso contrário, null (R13).
async function lockOwnedEvent(tx: pg.PoolClient, organizerId: string, eventId: string): Promise<EventRow | null> {
  const event = await lockEvent(tx, eventId);
  return event && event.organizerId === organizerId ? event : null;
}

async function checkCapacity(tx: pg.PoolClient, eventId: string, capacity: number): Promise<EventMutationError | null> {
  const stats = await getEventStats(tx, eventId);
  const occupied = stats?.occupied ?? 0;
  if (capacity >= occupied) return null;
  return { ok: false, reason: 'capacity_below_occupied', message: capacityBelowOccupiedMessage(occupied), occupied };
}

export async function updateEvent(organizerId: string, eventId: string, input: ValidEventInput): Promise<EventMutationResult> {
  return withTx(async (tx) => {
    const event = await lockOwnedEvent(tx, organizerId, eventId);
    if (!event) return NOT_FOUND;
    if (event.status === 'cancelled') return CANCELLED;
    const capacityError = await checkCapacity(tx, eventId, input.capacity);
    if (capacityError) return capacityError;
    const { rows } = await tx.query(
      `UPDATE events SET name = $2, venue = $3, starts_at = $4, capacity = $5, price_cents = $6, updated_at = now()
        WHERE id = $1 RETURNING *`,
      [eventId, input.name, input.venue, input.startsAt, input.capacity, input.priceCents],
    );
    return { ok: true, event: mapEventRow(rows[0]) };
  });
}

export async function publishEvent(organizerId: string, eventId: string): Promise<EventMutationResult> {
  return withTx(async (tx) => {
    const event = await lockOwnedEvent(tx, organizerId, eventId);
    if (!event) return NOT_FOUND;
    if (event.status === 'cancelled') return CANCELLED;
    if (event.status !== 'draft') return NOT_DRAFT;
    const { rows } = await tx.query(
      `UPDATE events SET status = 'published', published_at = now(), updated_at = now() WHERE id = $1 RETURNING *`,
      [eventId],
    );
    return { ok: true, event: mapEventRow(rows[0]) };
  });
}

export async function getOwnedEvent(organizerId: string, eventId: string): Promise<EventRow | null> {
  const { rows } = await getPool().query('SELECT * FROM events WHERE id = $1 AND organizer_id = $2', [eventId, organizerId]);
  return rows[0] ? mapEventRow(rows[0]) : null;
}

export async function listOwnedEvents(organizerId: string): Promise<EventRow[]> {
  const { rows } = await getPool().query(
    'SELECT * FROM events WHERE organizer_id = $1 ORDER BY starts_at ASC, id ASC',
    [organizerId],
  );
  return rows.map(mapEventRow);
}

export async function listPublicEvents(): Promise<PublicEvent[]> {
  const { rows } = await getPool().query(`${PUBLIC_EVENT_SELECT} ORDER BY e.starts_at ASC, e.id ASC`);
  return rows.map(mapPublicEvent);
}

export async function getPublicEvent(eventId: string): Promise<PublicEvent | null> {
  const { rows } = await getPool().query(`${PUBLIC_EVENT_SELECT} AND e.id = $1`, [eventId]);
  return rows[0] ? mapPublicEvent(rows[0]) : null;
}
