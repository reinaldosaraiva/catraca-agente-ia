import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { closePool } from '../../src/db.js';
import type { EventRow } from '../../src/domain.js';
import { registerManageAction } from '../../src/events/manage-sections.js';
import { buildTestApp } from '../helpers/app.js';
import { createEvent } from '../helpers/factories.js';
import { eventColumns, eventFields, getPage, newOrganizer, postForm, type Organizer } from './helpers.js';

const EVENT_NAME = 'Evento Secreto de A';
const EVENT_VENUE = 'Local Secreto de A';
const isolationHandle = vi.fn(async () => ({ kind: 'redirect' as const }));
registerManageAction({ name: 'test-isolation', handle: isolationHandle });

let app: FastifyInstance;
let orgA: Organizer;
let orgB: Organizer;
let eventOfA: EventRow;

beforeAll(async () => {
  app = await buildTestApp();
  orgA = await newOrganizer(app);
  orgB = await newOrganizer(app);
  eventOfA = await createEvent({ organizerId: orgA.user.id, name: EVENT_NAME, venue: EVENT_VENUE, capacity: 7 });
});

afterAll(async () => {
  await app.close();
  await closePool();
});

function expectNoEventData(body: string): void {
  expect(body).not.toContain(EVENT_NAME);
  expect(body).not.toContain(EVENT_VENUE);
  expect(body).not.toMatch(/data-event-name|data-event-status|data-form|data-stat/);
}

describe('R13: organizador B no evento de A', () => {
  it('lista de B não contém o evento de A', async () => {
    const res = await getPage(app, orgB.sid, '/org/events');
    expect(res.body).not.toContain(eventOfA.id);
    expect(res.body).not.toContain(EVENT_NAME);
  });

  it('GET da gestão responde 404 sem dados', async () => {
    const res = await getPage(app, orgB.sid, `/org/events/${eventOfA.id}`);
    expect(res.statusCode).toBe(404);
    expectNoEventData(res.body);
  });

  it('POST edit responde 404 e o banco não muda', async () => {
    const before = await eventColumns(eventOfA.id);
    const res = await postForm(app, orgB.sid, `/org/events/${eventOfA.id}/edit`, eventFields({ name: 'Invadido' }));
    expect(res.statusCode).toBe(404);
    expectNoEventData(res.body);
    expect(await eventColumns(eventOfA.id)).toEqual(before);
  });

  it('POST publish responde 404 e continua rascunho', async () => {
    const res = await postForm(app, orgB.sid, `/org/events/${eventOfA.id}/publish`);
    expect(res.statusCode).toBe(404);
    expectNoEventData(res.body);
    expect((await eventColumns(eventOfA.id))?.status).toBe('draft');
  });

  it('POST de ação registrada responde 404 sem chamar handle', async () => {
    const res = await postForm(app, orgB.sid, `/org/events/${eventOfA.id}/test-isolation`);
    expect(res.statusCode).toBe(404);
    expectNoEventData(res.body);
    expect(isolationHandle).not.toHaveBeenCalled();
  });
});
