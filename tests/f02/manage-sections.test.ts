import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { closePool } from '../../src/db.js';
import {
  EDIT_BLOCK_ORDER,
  getManageAction,
  listManageSections,
  registerManageAction,
  registerManageSection,
} from '../../src/events/manage-sections.js';
import type { EventRow } from '../../src/domain.js';
import { createEvent } from '../helpers/factories.js';
import { buildTestApp, get, newOrganizer, post, type Organizer } from './helpers.js';
import { pingCalls } from './test-sections.js';

const noop = { render: () => '' };
const noopAction = { handle: async () => ({ kind: 'redirect' as const }) };

describe('registro (unitário)', () => {
  it('lista ordenada por order e depois id', () => {
    registerManageSection({ id: 'test-z', order: 50, ...noop });
    registerManageSection({ id: 'test-a', order: 50, ...noop });
    const ids = listManageSections().map((s) => s.id);
    expect(ids.indexOf('test-before')).toBeLessThan(ids.indexOf('test-a'));
    expect(ids.indexOf('test-a')).toBeLessThan(ids.indexOf('test-z'));
    expect(ids.indexOf('test-z')).toBeLessThan(ids.indexOf('test-after'));
  });

  it('id de seção duplicado lança erro', () => {
    expect(() => registerManageSection({ id: 'test-before', order: 1, ...noop })).toThrow(/duplicada/);
  });

  it('ordem do bloco de edição (100) é recusada em vez de sumir da página', () => {
    expect(() => registerManageSection({ id: 'test-hundred', order: EDIT_BLOCK_ORDER, ...noop })).toThrow(/ordem/);
    expect(listManageSections().map((s) => s.id)).not.toContain('test-hundred');
  });

  it.each(['edit', 'publish'])('nome reservado %s lança erro', (name) => {
    expect(() => registerManageAction({ name, ...noopAction })).toThrow(/reservado/);
  });

  it('nome de ação duplicado ou fora do padrão lança erro', () => {
    expect(() => registerManageAction({ name: 'test-ping', ...noopAction })).toThrow(/duplicada/);
    expect(() => registerManageAction({ name: 'Test Ping', ...noopAction })).toThrow(/inválido/);
  });

  it('getManageAction devolve a ação registrada ou undefined', () => {
    expect(getManageAction('test-ping')?.name).toBe('test-ping');
    expect(getManageAction('test-nada')).toBeUndefined();
  });
});

describe('página de gestão com seções e ações (HTTP)', () => {
  let app: FastifyInstance;
  let owner: Organizer;
  let event: EventRow;

  beforeAll(async () => {
    app = await buildTestApp();
    owner = await newOrganizer(app);
    event = await createEvent({ organizerId: owner.user.id, status: 'published' });
  });

  beforeEach(() => {
    pingCalls.length = 0;
  });

  afterAll(async () => {
    await app.close();
    await closePool();
  });

  it('seções aparecem antes e depois do bloco de edição, na ordem', async () => {
    const body = (await get(app, `/org/events/${event.id}`, owner.sid)).body;
    const before = body.indexOf('data-section="test-before"');
    const edit = body.indexOf('data-section="edit"');
    const after = body.indexOf('data-section="test-after"');
    expect(before).toBeGreaterThan(body.indexOf('data-event-name'));
    expect(before).toBeLessThan(edit);
    expect(edit).toBeLessThan(after);
    expect(body).toContain('data-occupied="0"');
  });

  it('ação registrada recebe o evento do dono e re-renderiza com flash escapado', async () => {
    const res = await post(app, `/org/events/${event.id}/test-ping`, owner.sid, { msg: '<x>' });
    expect(res.statusCode).toBe(201);
    expect(res.body).toContain('pong &lt;&lt;x&gt;&gt;');
    expect(pingCalls).toHaveLength(1);
    expect(pingCalls[0]!.event.id).toBe(event.id);
    expect(pingCalls[0]!.organizer.id).toBe(owner.user.id);
  });

  it('ação com redirect responde 303 para a gestão', async () => {
    const res = await post(app, `/org/events/${event.id}/test-ping`, owner.sid, { mode: 'redirect' });
    expect(res.statusCode).toBe(303);
    expect(res.headers.location).toBe(`/org/events/${event.id}`);
  });

  it('ação não registrada responde 404', async () => {
    const res = await post(app, `/org/events/${event.id}/test-nada`, owner.sid);
    expect(res.statusCode).toBe(404);
    expect(pingCalls).toHaveLength(0);
  });
});
