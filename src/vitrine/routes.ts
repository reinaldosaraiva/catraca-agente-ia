// Vitrine, página pública do evento, compra web e "Meus ingressos" (spec F04 §6). A F04 só traduz os
// resultados de F02 (getPublicEvent/listPublicEvents) e F03 (purchaseTicket/listTicketsByUser) em HTML.
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { requireRole } from '../auth.js';
import { getPublicEvent, listPublicEvents, type PublicEvent } from '../events/service.js';
import { sendPage } from '../html.js';
import { listTicketsByUser, purchaseTicket } from '../tickets/service.js';
import {
  INVALID_CARD_MESSAGE,
  renderEventPage,
  renderMyTickets,
  renderStorefront,
  renderUnavailable,
  type EventPageContext,
} from '../storefront/views.js';

const MAX_EVENT_ID_LENGTH = 64;
const MAX_CARD_INPUT_LENGTH = 64;

type IdParams = { Params: { id: string } };

async function findPublicEvent(id: string): Promise<PublicEvent | null> {
  return id.length > MAX_EVENT_ID_LENGTH ? null : getPublicEvent(id);
}

function sendUnavailable(request: FastifyRequest, reply: FastifyReply): FastifyReply {
  return sendPage(reply, 404, { title: 'Evento indisponível', body: renderUnavailable(), user: request.user });
}

function sendEvent(request: FastifyRequest, reply: FastifyReply, status: number, event: PublicEvent, extra: Omit<EventPageContext, 'role'> = {}): FastifyReply {
  const body = renderEventPage(event, { role: request.user?.role ?? null, ...extra });
  return sendPage(reply, status, { title: event.name, body, user: request.user });
}

function cardNumberFrom(body: unknown): string {
  const raw = typeof body === 'object' && body !== null ? (body as Record<string, unknown>).cardNumber : undefined;
  if (typeof raw !== 'string' || raw.length > MAX_CARD_INPUT_LENGTH) return '';
  return raw.trim();
}

async function handlePurchase(request: FastifyRequest<IdParams>, reply: FastifyReply): Promise<FastifyReply> {
  const user = request.user;
  if (!user) throw new Error('compra web sem sessão: requireRole não foi aplicado');
  const eventId = request.params.id;
  if (eventId.length > MAX_EVENT_ID_LENGTH) return sendUnavailable(request, reply);
  const result = await purchaseTicket({
    eventId,
    channel: 'web',
    buyerEmail: user.email,
    userId: user.id,
    cardNumber: cardNumberFrom(request.body),
  });
  if (result.ok) return reply.redirect('/me/tickets', 303);
  if (result.error === 'event_not_available') return sendUnavailable(request, reply);
  const event = await findPublicEvent(eventId);
  if (!event) return sendUnavailable(request, reply);
  if (result.error === 'sold_out') return sendEvent(request, reply, 409, event, { soldOut: true });
  return sendEvent(request, reply, 422, event, { error: INVALID_CARD_MESSAGE });
}

export async function registerVitrineRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', async (request, reply) =>
    sendPage(reply, 200, { title: 'Catraca', body: renderStorefront(await listPublicEvents()), user: request.user }),
  );

  app.get<IdParams>('/events/:id', async (request, reply) => {
    const event = await findPublicEvent(request.params.id);
    return event ? sendEvent(request, reply, 200, event) : sendUnavailable(request, reply);
  });

  app.post<IdParams>('/events/:id/purchase', { preHandler: requireRole('participant') }, handlePurchase);

  app.get('/me/tickets', { preHandler: requireRole('participant') }, async (request, reply) => {
    const user = request.user;
    if (!user) throw new Error('meus ingressos sem sessão: requireRole não foi aplicado');
    const tickets = await listTicketsByUser(user.id);
    return sendPage(reply, 200, { title: 'Meus ingressos', body: renderMyTickets(tickets), user });
  });
}
