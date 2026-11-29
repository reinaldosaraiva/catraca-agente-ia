import { getPool } from '../../src/db.js';
import { createEvent, createUser } from '../helpers/factories.js';
import type { EventRow, SessionUser } from '../../src/domain.js';

export async function newOrganizerUser(): Promise<SessionUser> {
  return createUser({ role: 'organizer' });
}

export async function publishedEventOf(organizerId: string, opts: { capacity?: number; priceCents?: number; name?: string } = {}): Promise<EventRow> {
  return createEvent({ organizerId, status: 'published', capacity: opts.capacity ?? 5, priceCents: opts.priceCents ?? 5000, name: opts.name });
}

export async function ticketStatuses(eventId: string): Promise<Record<string, string>> {
  const { rows } = await getPool().query('SELECT id, status FROM tickets WHERE event_id = $1', [eventId]);
  return Object.fromEntries(rows.map((r) => [r.id as string, r.status as string]));
}

export async function eventSnapshot(eventId: string): Promise<{ status: string; name: string; capacity: number; priceCents: number; cancelledAt: Date | null }> {
  const { rows } = await getPool().query('SELECT status, name, capacity, price_cents, cancelled_at FROM events WHERE id = $1', [eventId]);
  const r = rows[0];
  return { status: r.status, name: r.name, capacity: r.capacity, priceCents: r.price_cents, cancelledAt: r.cancelled_at };
}
