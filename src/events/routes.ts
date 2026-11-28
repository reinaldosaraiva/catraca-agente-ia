import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { requireRole } from '../auth.js';
import { getEventStats, getPool } from '../db.js';
import type { EventRow, SessionUser } from '../domain.js';
import { errorMessage, sendPage } from '../html.js';
import { getManageAction, listManageSections, type ManageSection } from './manage-sections.js';
import * as service from './service.js';
import { validateEventInput } from './validation.js';
import { renderEventForm, renderEventList, renderManagePage, type EventFormValues } from './views.js';
import './sections/index.js';

const EDIT_BLOCK_ORDER = 100;
const STATUS_BY_REASON = Object.freeze({ not_found: 404, cancelled: 409, not_draft: 409, capacity_below_occupied: 409 });
const MAX_FORM_FIELD_LENGTH = 1024;

type IdParams = { Params: { id: string } };
type ActionParams = { Params: { id: string; action: string } };

interface ManageRender {
  event: EventRow;
  organizer: SessionUser;
  status: number;
  errors?: readonly string[];
  flash?: Readonly<Record<string, unknown>>;
}

function organizerOf(request: FastifyRequest): SessionUser {
  if (!request.user) throw new Error('rota do organizador sem sessão');
  return request.user;
}

function bodyOf(request: FastifyRequest): Readonly<Record<string, string>> {
  const raw = request.body;
  if (typeof raw !== 'object' || raw === null) return {};
  const entries = Object.entries(raw as Record<string, unknown>).filter(
    (entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1].length <= MAX_FORM_FIELD_LENGTH,
  );
  return Object.fromEntries(entries);
}

function typedValues(body: Readonly<Record<string, string>>): EventFormValues {
  const field = (key: string): string => body[key] ?? '';
  return { name: field('name'), startsAt: field('startsAt'), venue: field('venue'), capacity: field('capacity'), price: field('price') };
}

function sendNotFound(request: FastifyRequest, reply: FastifyReply): FastifyReply {
  return sendPage(reply, 404, { title: 'Evento não encontrado', body: errorMessage('Evento não encontrado.'), user: request.user });
}

async function renderSections(list: readonly ManageSection[], ctx: Parameters<ManageSection['render']>[0]): Promise<string[]> {
  return Promise.all(list.map(async (section) => section.render(ctx)));
}

async function sendManagePage(reply: FastifyReply, view: ManageRender): Promise<FastifyReply> {
  const stats = await getEventStats(getPool(), view.event.id);
  if (!stats) throw new Error(`event_stats ausente para ${view.event.id}`);
  const ctx = { event: view.event, stats, organizer: view.organizer, flash: view.flash ?? {} };
  const all = listManageSections();
  const sectionsBefore = await renderSections(all.filter((s) => s.order < EDIT_BLOCK_ORDER), ctx);
  const sectionsAfter = await renderSections(all.filter((s) => s.order > EDIT_BLOCK_ORDER), ctx);
  const body = renderManagePage({ event: view.event, sectionsBefore, sectionsAfter, errors: view.errors ?? [] });
  return sendPage(reply, view.status, { title: view.event.name, body, user: view.organizer });
}

function redirectToManage(reply: FastifyReply, eventId: string): FastifyReply {
  return reply.redirect(`/org/events/${encodeURIComponent(eventId)}`, 303);
}

async function handleCreate(request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const organizer = organizerOf(request);
  const body = bodyOf(request);
  const result = validateEventInput(body);
  if (!result.ok) {
    const page = renderEventForm(typedValues(body), result.errors);
    return sendPage(reply, 422, { title: 'Novo evento', body: page, user: organizer });
  }
  const event = await service.createEvent(organizer.id, result.value);
  return redirectToManage(reply, event.id);
}

async function handleEdit(request: FastifyRequest<IdParams>, reply: FastifyReply): Promise<FastifyReply> {
  const organizer = organizerOf(request);
  const event = await service.getOwnedEvent(organizer.id, request.params.id);
  if (!event) return sendNotFound(request, reply);
  const input = validateEventInput(bodyOf(request));
  if (!input.ok) return sendManagePage(reply, { event, organizer, status: 422, errors: input.errors });
  const result = await service.updateEvent(organizer.id, event.id, input.value);
  if (result.ok) return redirectToManage(reply, event.id);
  if (result.reason === 'not_found') return sendNotFound(request, reply);
  const current = (await service.getOwnedEvent(organizer.id, event.id)) ?? event;
  return sendManagePage(reply, { event: current, organizer, status: STATUS_BY_REASON[result.reason], errors: [result.message] });
}

async function handlePublish(request: FastifyRequest<IdParams>, reply: FastifyReply): Promise<FastifyReply> {
  const organizer = organizerOf(request);
  const result = await service.publishEvent(organizer.id, request.params.id);
  if (result.ok) return redirectToManage(reply, result.event.id);
  if (result.reason === 'not_found') return sendNotFound(request, reply);
  const event = await service.getOwnedEvent(organizer.id, request.params.id);
  if (!event) return sendNotFound(request, reply);
  return sendManagePage(reply, { event, organizer, status: STATUS_BY_REASON[result.reason], errors: [result.message] });
}

async function handleAction(request: FastifyRequest<ActionParams>, reply: FastifyReply): Promise<FastifyReply> {
  const organizer = organizerOf(request);
  const event = await service.getOwnedEvent(organizer.id, request.params.id);
  if (!event) return sendNotFound(request, reply);
  const action = getManageAction(request.params.action);
  if (!action) return sendNotFound(request, reply);
  const result = await action.handle({ event, organizer, body: bodyOf(request) });
  if (result.kind === 'redirect') return redirectToManage(reply, event.id);
  const current = (await service.getOwnedEvent(organizer.id, event.id)) ?? event;
  return sendManagePage(reply, { event: current, organizer, status: result.status ?? 200, flash: result.flash });
}

export async function registerOrgRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = requireRole('organizer');
  app.get('/org/events', { preHandler }, async (request, reply) => {
    const events = await service.listOwnedEvents(organizerOf(request).id);
    return sendPage(reply, 200, { title: 'Área do organizador', body: renderEventList(events), user: request.user });
  });
  app.get('/org/events/new', { preHandler }, async (request, reply) =>
    sendPage(reply, 200, { title: 'Novo evento', body: renderEventForm(), user: request.user }),
  );
  app.post('/org/events/new', { preHandler }, handleCreate);
  app.get<IdParams>('/org/events/:id', { preHandler }, async (request, reply) => {
    const organizer = organizerOf(request);
    const event = await service.getOwnedEvent(organizer.id, request.params.id);
    return event ? sendManagePage(reply, { event, organizer, status: 200 }) : sendNotFound(request, reply);
  });
  app.post<IdParams>('/org/events/:id/edit', { preHandler }, handleEdit);
  app.post<IdParams>('/org/events/:id/publish', { preHandler }, handlePublish);
  app.post<ActionParams>('/org/events/:id/:action', { preHandler }, handleAction);
}
