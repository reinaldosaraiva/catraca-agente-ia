import type { TicketChannel, TicketStatus } from '../domain.js';

export interface TicketView {
  ticketId: string;
  code: string;
  eventId: string;
  status: TicketStatus;
  checkedIn: boolean; // checked_in_at IS NOT NULL
  channel: TicketChannel;
  buyerEmail: string;
  userId: string | null;
  priceCents: number; // preço congelado na compra (R03, R12)
  createdAt: Date;
  resolvedAt: Date | null;
}

export interface UserTicketView extends TicketView {
  eventName: string;
  eventStartsAt: Date;
}

export interface PurchaseInput {
  eventId: string;
  channel: TicketChannel; // 'web' (F04) | 'partner' (F05)
  buyerEmail: string; // web: e-mail do participante logado
  userId: string | null; // web: obrigatório; partner: null
  cardNumber: string; // exatamente 16 dígitos
}

export type PurchaseError = 'invalid_request' | 'event_not_available' | 'sold_out';

export type PurchaseResult = { ok: true; ticket: TicketView } | { ok: false; error: PurchaseError };
