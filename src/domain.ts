export type UserRole = 'participant' | 'organizer';
export type EventStatus = 'draft' | 'published' | 'cancelled';
export type TicketStatus = 'pending' | 'confirmed' | 'declined' | 'cancelled' | 'refunded';
export type TicketChannel = 'web' | 'partner';
export type GatewayOutcome = 'approved' | 'declined';

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export interface EventRow {
  id: string;
  organizerId: string;
  name: string;
  venue: string;
  startsAt: Date;
  capacity: number;
  priceCents: number;
  status: EventStatus;
  createdAt: Date;
  updatedAt: Date;
  publishedAt: Date | null;
  cancelledAt: Date | null;
}

export interface TicketRow {
  id: string;
  code: string;
  eventId: string;
  userId: string | null;
  buyerEmail: string;
  channel: TicketChannel;
  priceCents: number;
  status: TicketStatus;
  checkedInAt: Date | null;
  cardLast4: string;
  gatewayOutcome: GatewayOutcome;
  gatewayRespondAt: Date;
  resolvedAt: Date | null;
  createdAt: Date;
}

export interface EventStats {
  eventId: string;
  capacity: number;
  eventStatus: EventStatus;
  pending: number;
  confirmed: number;
  declined: number;
  cancelled: number;
  refunded: number;
  checkins: number;
  occupied: number;
  available: number;
  revenueCents: number;
}

export const TICKET_STATUS_LABEL: Readonly<Record<TicketStatus, string>> = Object.freeze({
  pending: 'pendente',
  confirmed: 'confirmado',
  declined: 'recusado',
  cancelled: 'cancelado',
  refunded: 'estornado',
});

export const EVENT_STATUS_LABEL: Readonly<Record<EventStatus, string>> = Object.freeze({
  draft: 'rascunho',
  published: 'publicado',
  cancelled: 'cancelado',
});
