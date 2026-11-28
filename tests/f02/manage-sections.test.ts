import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { closePool } from '../../src/db.js';
import type { EventRow } from '../../src/domain.js';
import {
  registerManageAction,
  registerManageSection,
  type ManageActionInput,
} from '../../src/events/manage-sections.js';
import { esc } from '../../src/html.js';
import { buildTestApp } from '../helpers/app.js';
import { createEvent } from '../helpers/factories.js';
import { getPage, newOrganizer, postForm, type Organizer } from './helpers.js';

const pingHandle = vi.fn(async (input: ManageActionInput) => ({
  kind: 'render' as const,
  status: 200,
  flash: { 'test-ping': `pong ${input.event.id} ${input.body.msg ?? ''}` },
}));

registerManageSection({ id: 'test-before', order: 10, render: () => '<section data-test="before"></section>' });
registerManageSection({
  id: 'test-ping',
  order: 150,
  render: (ctx) => `<section data-test="after" data-available="${ctx.stats.available}">${esc(ctx.flash['test-ping'])}</section>`,
});
registerManageAction({ name: 'test-ping', handle: pingHandle });

let app: FastifyInstance;
let owner: Organizer;
let other: Organizer;
let event: EventRow;

beforeAll(async () => {
  app = await buildTestApp();
  owner = await newOrganizer(app);
  other = await newOrganizer(app);
  event = await createEvent({ organizerId: owner.user.id, capacity: 4 });
});

afterAll(async () => {
  await app.close();
  await closePool();
});

describe('seções e ações plugáveis na gestão', () => {
  it('seções aparecem antes e depois do bloco de edição, com stats', async () => {
    const body = (await getPage(app, owner.sid, `/org/events/${event.id}`)).body;
    const before = body.indexOf('data-test="before"');
    const edit = body.indexOf('data-form="edit"');
    const after = body.indexOf('data-test="after"');
    expect(before).toBeGreaterThan(-1);
    expect(before).toBeLessThan(edit);
    expect(edit).toBeLessThan(after);
    expect(body).toContain('data-available="4"');
  });

  it('ação registrada recebe o evento do dono e o flash é renderizado escapado', async () => {
    const res = await postForm(app, owner.sid, `/org/events/${event.id}/test-ping`, { msg: '<oi>' });
    expect(res.statusCode).toBe(200);
    expect(pingHandle).toHaveBeenCalledTimes(1);
    expect(pingHandle.mock.calls[0]?.[0].event.id).toBe(event.id);
    expect(res.body).toContain(`pong ${event.id} &lt;oi&gt;`);
  });

  it('outro organizador recebe 404 e handle não é chamado', async () => {
    pingHandle.mockClear();
    const res = await postForm(app, other.sid, `/org/events/${event.id}/test-ping`);
    expect(res.statusCode).toBe(404);
    expect(pingHandle).not.toHaveBeenCalled();
  });

  it('ação não registrada responde 404', async () => {
    const res = await postForm(app, owner.sid, `/org/events/${event.id}/test-nao-existe`);
    expect(res.statusCode).toBe(404);
  });
});
