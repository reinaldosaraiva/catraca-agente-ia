// API de parceiros de contrato fixo (spec F05 §6). O hook de chave fica na instância raiz recebida de
// buildApp(), antes do roteamento e do parse do corpo, para que 401 vença 422 e 404 (L1, L11).
import type { FastifyError, FastifyInstance } from 'fastify';
import { loadConfig } from '../config.js';
import { listPublicEvents } from '../events/service.js';
import { getTicket, purchaseTicket } from '../tickets/service.js';
import { partnerAuthHook, PARTNER_PREFIX } from './auth.js';
import { toPartnerEvent, toPartnerPurchase, toPartnerTicket } from './serialize.js';
import { isJsonContentType, parsePurchaseBody } from './validation.js';

const MAX_ID_LENGTH = 64;

type EventParams = { Params: { eventId: string } };
type TicketParams = { Params: { ticketId: string } };

const PURCHASE_ERROR_STATUS = Object.freeze({ invalid_request: 422, event_not_available: 404, sold_out: 409 });

function isBodyError(error: FastifyError): boolean {
  return (error.code ?? '').startsWith('FST_ERR_CTP_') || error.statusCode === 400 || error.statusCode === 415;
}

async function partnerApi(api: FastifyInstance): Promise<void> {
  api.setErrorHandler((error: FastifyError, request, reply) => {
    if (isBodyError(error)) return reply.code(422).send({ error: 'invalid_request' });
    request.log.error({ err: error }, 'api de parceiros: erro inesperado');
    return reply.code(500).send({ error: 'internal_error' });
  });
  api.setNotFoundHandler((_request, reply) => reply.code(404).send({ error: 'not_found' }));

  api.get('/events', async () => (await listPublicEvents()).map(toPartnerEvent));

  api.post<EventParams>('/events/:eventId/purchases', async (request, reply) => {
    const body = isJsonContentType(request.headers['content-type']) ? parsePurchaseBody(request.body) : null;
    if (!body) return reply.code(422).send({ error: 'invalid_request' });
    const { eventId } = request.params;
    if (eventId.length > MAX_ID_LENGTH) return reply.code(404).send({ error: 'event_not_available' });
    const result = await purchaseTicket({ eventId, channel: 'partner', buyerEmail: body.buyerEmail, userId: null, cardNumber: body.cardNumber });
    if (!result.ok) return reply.code(PURCHASE_ERROR_STATUS[result.error]).send({ error: result.error });
    return reply.code(202).send(toPartnerPurchase(result.ticket));
  });

  api.get<TicketParams>('/tickets/:ticketId', async (request, reply) => {
    const ticket = await getTicket(request.params.ticketId);
    if (!ticket) return reply.code(404).send({ error: 'ticket_not_found' });
    return toPartnerTicket(ticket);
  });
}

export async function registerPartnerRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('onRequest', partnerAuthHook(loadConfig().partnerApiKey));
  await app.register(partnerApi, { prefix: PARTNER_PREFIX });
}
