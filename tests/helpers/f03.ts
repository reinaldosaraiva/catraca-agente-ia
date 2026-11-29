// Apoio aos testes da F03. Os testes com Postgres só rodam quando há DATABASE_URL (gates no host de containers).
import { getPool, mapTicketRow } from '../../src/db.js';
import type { EventRow, EventStatus, TicketRow } from '../../src/domain.js';
import { createEvent, createUser } from './factories.js';

export const HAS_DATABASE = Boolean(process.env.DATABASE_URL);

export async function makeEvent(
  opts: { capacity?: number; priceCents?: number; status?: EventStatus; name?: string } = {},
): Promise<EventRow> {
  const organizer = await createUser({ role: 'organizer' });
  return createEvent({ organizerId: organizer.id, status: 'published', ...opts });
}

export async function countTickets(eventId: string): Promise<number> {
  const { rows } = await getPool().query('SELECT count(*)::int AS n FROM tickets WHERE event_id = $1', [eventId]);
  return Number(rows[0].n);
}

export async function readTicketRow(ticketId: string): Promise<TicketRow> {
  const { rows } = await getPool().query('SELECT * FROM tickets WHERE id = $1', [ticketId]);
  return mapTicketRow(rows[0]);
}

// Antecipa o prazo do gateway para o worker poder resolver o ingresso já no próximo ciclo.
export async function makeDue(ticketId: string): Promise<void> {
  await getPool().query(
    "UPDATE tickets SET gateway_respond_at = clock_timestamp() - interval '1 second' WHERE id = $1",
    [ticketId],
  );
}
