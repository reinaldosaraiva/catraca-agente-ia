// Formas JSON do contrato fixo do brief, com as chaves na ordem do brief (spec F05 §6, L9).
import type { PublicEvent } from '../events/service.js';
import { toIsoSaoPaulo } from '../format.js';
import type { TicketStatus } from '../domain.js';
import type { TicketView } from '../tickets/types.js';

export interface PartnerEvent {
  id: string;
  name: string;
  startsAt: string;
  priceCents: number;
  availableSeats: number;
}

export interface PartnerPurchase {
  ticketId: string;
  code: string;
  status: TicketStatus;
}

export interface PartnerTicket {
  ticketId: string;
  code: string;
  eventId: string;
  status: TicketStatus;
  checkedIn: boolean;
}

export function formatStartsAt(d: Date): string {
  return toIsoSaoPaulo(d);
}

export function toPartnerEvent(e: PublicEvent): PartnerEvent {
  return {
    id: e.id,
    name: e.name,
    startsAt: formatStartsAt(e.startsAt),
    priceCents: e.priceCents,
    availableSeats: e.availableSeats,
  };
}

export function toPartnerPurchase(t: TicketView): PartnerPurchase {
  return { ticketId: t.ticketId, code: t.code, status: t.status };
}

export function toPartnerTicket(t: TicketView): PartnerTicket {
  return { ticketId: t.ticketId, code: t.code, eventId: t.eventId, status: t.status, checkedIn: t.checkedIn };
}
