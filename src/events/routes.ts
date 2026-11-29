// Área do organizador (spec F02 §5, D10). Toda rota /:id resolve o evento via getOwnedEvent (R13).
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { requireRole } from '../auth.js';
import { getEventStats, getPool } from '../db.js';
import type { EventRow, SessionUser } from '../domain.js';
import { errorMessage, sendPage } from '../html.js';
import { EDIT_BLOCK_ORDER, getManageAction, listManageSections, type ManageSectionContext } from './manage-sections.js';
import { createEvent, getOwnedEvent, listOwnedEvents, publishEvent, updateEvent, type EventMutationError } from './service.js';
import { validateEventInput } from './validation.js';
import { EMPTY_FORM, renderEventList, renderManagePage, renderNewEventForm, type EventFormValues } from './views.js';
import './sections/index.js';

export const MAX_FORM_FIELD_LENGTH = 1024;
const MAX_EVENT_ID_LENGTH = 64;
export const INVALID_FORM_MESSAGE = 'Formulário inválido.';
const NOT_FOUND_MESSAGE = 'Evento não encontrado.';

type FormBody = Readonly<Record<string, string>>;
type IdParams = { Params: { id: string } };
type ActionParams = { Params: { id: string; action: string } };

interface ManageRender {
  errors?: readonly string[];
  values?: EventFormValues;
  flash?: Readonly<Record<string, unknown>>;
}

// Fail-closed: campo repetido (array), não textual ou acima do limite invalida o formulário inteiro.
export function parseFormBody(raw: unknown): FormBody | null {
  if (raw === undefined || raw === null) return {};
  if (typeof raw !== 'object') return null;
  const body: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value !== 'string' || value.length > MAX_FORM_FIELD_LENGTH) return null;
    body[key] = value;
  }
  return body;
}

function formValuesFrom(body: FormBody): EventFormValues {
  const { name = '', startsAt = '', venue = '', capacity = '', price = '' } = body;
  return { name, startsAt, venue, capacity, price };
}

function organizerOf(request: FastifyRequest): SessionUser {
  if (!request.user) throw new Error('rota do organizador sem sessão: requireRole não foi aplicado');
  return request.user;
}

function sendNotFound(request: FastifyRequest, reply: FastifyReply): FastifyReply {
  return sendPage(reply, 404, { title: NOT_FOUND_MESSAGE, body: errorMessage(NOT_FOUND_MESSAGE), user: request.user });
}

async function findOwnedEvent(request: FastifyRequest, eventId: string): Promise<EventRow | null> {
  if (eventId.length > MAX_EVENT_ID_LENGTH) return null;
  return getOwnedEvent(organizerOf(request).id, eventId);
}

async function renderSections(ctx: ManageSectionContext): Promise<{ before: string[]; after: string[] }> {
  const before: string[] = [];
  const after: string[] = [];
  for (const section of listManageSections()) {
    const html = await section.render(ctx);
    (section.order < EDIT_BLOCK_ORDER ? before : after).push(html);
  }
  return { before, after };
}

async function sendManagePage(
  request: FastifyRequest,
  reply: FastifyReply,
  status: number,
  event: EventRow,
  opts: ManageRender = {},
): Promise<FastifyReply> {
  const stats = await getEventStats(getPool(), event.id);
  if (!stats) throw new Error(`event_stats ausente para ${event.id}`);
  const ctx: ManageSectionContext = { event, stats, organizer: organizerOf(request), flash: opts.flash ?? {} };
  const sections = await renderSections(ctx);
  const body = renderManagePage({
    event,
    errors: opts.errors ?? [],
    values: opts.values,
    sectionsBefore: sections.before,
    sectionsAfter: sections.after,
  });
  return sendPage(reply, status, { title: event.name, body, user: request.user });
}

function redirectToManage(reply: FastifyReply, eventId: string): FastifyReply {
  return reply.redirect(`/org/events/${eventId}`, 303);
}

async function sendMutationError(
  request: FastifyRequest,
  reply: FastifyReply,
  event: EventRow,
  error: EventMutationError,
  values?: EventFormValues,
): Promise<FastifyReply> {
  if (error.reason === 'not_found') return sendNotFound(request, reply);
  const current = (await findOwnedEvent(request, event.id)) ?? event;
  return sendManagePage(request, reply, 409, current, { errors: [error.message], values });
}

async function handleCreate(request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const user = request.user;
  const body = parseFormBody(request.body);
  if (!body) return sendPage(reply, 422, { title: 'Novo evento', body: renderNewEventForm(EMPTY_FORM, [INVALID_FORM_MESSAGE]), user });
  const result = validateEventInput(body);
  if (!result.ok) {
    return sendPage(reply, 422, { title: 'Novo evento', body: renderNewEventForm(formValuesFrom(body), result.errors), user });
  }
  const event = await createEvent(organizerOf(request).id, result.value);
  return redirectToManage(reply, event.id);
}

async function handleEdit(request: FastifyRequest<IdParams>, reply: FastifyReply): Promise<FastifyReply> {
  const event = await findOwnedEvent(request, request.params.id);
  if (!event) return sendNotFound(request, reply);
  const body = parseFormBody(request.body);
  if (!body) return sendManagePage(request, reply, 422, event, { errors: [INVALID_FORM_MESSAGE] });
  const values = formValuesFrom(body);
  const input = validateEventInput(body);
  if (!input.ok) return sendManagePage(request, reply, 422, event, { errors: input.errors, values });
  const result = await updateEvent(organizerOf(request).id, event.id, input.value);
  if (!result.ok) return sendMutationError(request, reply, event, result, values);
  return redirectToManage(reply, event.id);
}

async function handlePublish(request: FastifyRequest<IdParams>, reply: FastifyReply): Promise<FastifyReply> {
  const event = await findOwnedEvent(request, request.params.id);
  if (!event) return sendNotFound(request, reply);
  const result = await publishEvent(organizerOf(request).id, event.id);
  if (!result.ok) return sendMutationError(request, reply, event, result);
  return redirectToManage(reply, event.id);
}

async function handleAction(request: FastifyRequest<ActionParams>, reply: FastifyReply): Promise<FastifyReply> {
  const event = await findOwnedEvent(request, request.params.id);
  const action = getManageAction(request.params.action);
  if (!event || !action) return sendNotFound(request, reply);
  const body = parseFormBody(request.body);
  if (!body) return sendManagePage(request, reply, 422, event, { errors: [INVALID_FORM_MESSAGE] });
  const result = await action.handle({ event, organizer: organizerOf(request), body });
  if (result.kind === 'redirect') return redirectToManage(reply, event.id);
  const current = await findOwnedEvent(request, event.id);
  if (!current) return sendNotFound(request, reply);
  return sendManagePage(request, reply, result.status ?? 200, current, { flash: result.flash });
}

export async function registerOrgRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = requireRole('organizer');
  app.get('/org/events', { preHandler }, async (request, reply) => {
    const events = await listOwnedEvents(organizerOf(request).id);
    return sendPage(reply, 200, { title: 'Área do organizador', body: renderEventList(events), user: request.user });
  });
  app.get('/org/events/new', { preHandler }, async (request, reply) =>
    sendPage(reply, 200, { title: 'Novo evento', body: renderNewEventForm(EMPTY_FORM), user: request.user }),
  );
  app.post('/org/events/new', { preHandler }, handleCreate);
  app.get<IdParams>('/org/events/:id', { preHandler }, async (request, reply) => {
    const event = await findOwnedEvent(request, request.params.id);
    return event ? sendManagePage(request, reply, 200, event) : sendNotFound(request, reply);
  });
  app.post<IdParams>('/org/events/:id/edit', { preHandler }, handleEdit);
  app.post<IdParams>('/org/events/:id/publish', { preHandler }, handlePublish);
  app.post<ActionParams>('/org/events/:id/:action', { preHandler }, handleAction);
}
