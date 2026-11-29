import { getPool } from '../../src/db.js';
import type { TicketView } from '../../src/tickets/types.js';
import { purchaseTicket } from '../../src/tickets/service.js';
import { processDueTickets } from '../../src/tickets/worker.js';
import { makeDue } from '../helpers/f03.js';

export const APPROVE_FAST = '4000000000000001';
export const DECLINE_SLOW = '4000000000000004';

export async function buyPending(eventId: string, cardNumber = APPROVE_FAST): Promise<TicketView> {
  const result = await purchaseTicket({ eventId, channel: 'partner', buyerEmail: 'f06@example.com', userId: null, cardNumber });
  if (!result.ok) throw new Error(`compra falhou: ${result.error}`);
  return result.ticket;
}

export async function resolveNow(ticketId: string): Promise<void> {
  await makeDue(ticketId);
  await processDueTickets();
}

export async function buyConfirmed(eventId: string): Promise<TicketView> {
  const ticket = await buyPending(eventId, APPROVE_FAST);
  await resolveNow(ticket.ticketId);
  return ticket;
}

export async function setTicketStatus(ticketId: string, status: string): Promise<void> {
  await getPool().query('UPDATE tickets SET status = $2, resolved_at = now() WHERE id = $1', [ticketId, status]);
}

export async function cancelEventInDb(eventId: string): Promise<void> {
  await getPool().query("UPDATE events SET status = 'cancelled', cancelled_at = now() WHERE id = $1", [eventId]);
}

export async function ticketState(ticketId: string): Promise<{ status: string; checkedIn: boolean }> {
  const { rows } = await getPool().query('SELECT status, checked_in_at FROM tickets WHERE id = $1', [ticketId]);
  return { status: rows[0].status, checkedIn: rows[0].checked_in_at !== null };
}
