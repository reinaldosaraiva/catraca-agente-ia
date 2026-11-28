import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { closePool } from '../../src/db.js';
import type { EventRow } from '../../src/domain.js';
import { createEvent } from '../helpers/factories.js';
import { buildTestApp, eventColumn, eventFields, get, newOrganizer, post, type Organizer } from './helpers.js';
import { pingCalls } from './test-sections.js';

let app: FastifyInstance;
let orgA: Organizer;
let orgB: Organizer;
let draft: EventRow;
const SECRET_NAME = `Segredo de A ${Date.now()}`;
const SECRET_VENUE = `Porão secreto ${Date.now()}`;

beforeAll(async () => {
  app = await buildTestApp();
  orgA = await newOrganizer(app);
  orgB = await newOrganizer(app);
  draft = await createEvent({ organizerId: orgA.user.id, name: SECRET_NAME, venue: SECRET_VENUE, capacity: 7 });
});

beforeEach(() => {
  pingCalls.length = 0;
});

afterAll(async () => {
  await app.close();
  await closePool();
});

function expectNoEventData(body: string): void {
  for (const needle of [SECRET_NAME, SECRET_VENUE, 'data-event-name', 'data-event-status', 'data-form', draft.id]) {
    expect(body).not.toContain(needle);
  }
}

describe('isolamento entre organizadores (R13)', () => {
  it('lista de B não traz o evento de A', async () => {
    const res = await get(app, '/org/events', orgB.sid);
    expect(res.body).not.toContain(draft.id);
    expect(res.body).not.toContain(SECRET_NAME);
  });

  it('GET da gestão: 404 sem dados', async () => {
    const res = await get(app, `/org/events/${draft.id}`, orgB.sid);
    expect(res.statusCode).toBe(404);
    expect(res.body).toContain('Evento não encontrado.');
    expectNoEventData(res.body);
  });

  it('POST edit: 404 sem dados e banco inalterado', async () => {
    const res = await post(app, `/org/events/${draft.id}/edit`, orgB.sid, eventFields({ name: 'Invadido', capacity: '99' }));
    expect(res.statusCode).toBe(404);
    expectNoEventData(res.body);
    expect(await eventColumn(draft.id, 'name')).toBe(SECRET_NAME);
    expect(await eventColumn(draft.id, 'capacity')).toBe(7);
  });

  it('POST publish: 404 e continua rascunho', async () => {
    const res = await post(app, `/org/events/${draft.id}/publish`, orgB.sid);
    expect(res.statusCode).toBe(404);
    expectNoEventData(res.body);
    expect(await eventColumn(draft.id, 'status')).toBe('draft');
  });

  it('POST de ação registrada: 404 e handle nunca chamado', async () => {
    const res = await post(app, `/org/events/${draft.id}/test-ping`, orgB.sid, { msg: 'x' });
    expect(res.statusCode).toBe(404);
    expectNoEventData(res.body);
    expect(pingCalls).toHaveLength(0);
  });

  it('evento inexistente: 404 igual ao alheio', async () => {
    const res = await get(app, '/org/events/evt_zzzzzzzz', orgA.sid);
    expect(res.statusCode).toBe(404);
    expect(res.body).toContain('Evento não encontrado.');
  });
});
