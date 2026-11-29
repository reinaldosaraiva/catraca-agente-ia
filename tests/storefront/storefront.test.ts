import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closePool, getPool } from '../../src/db.js';
import { buildTestApp } from '../helpers/app.js';
import { HAS_DATABASE, makeEvent } from '../helpers/f03.js';
import { buyWeb, count, getPage, newSession } from './helpers.js';

describe.skipIf(!HAS_DATABASE)('vitrine GET / (R02, F04-C01, X07)', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildTestApp();
  });

  afterAll(async () => {
    await app.close();
    await closePool();
  });

  it('rascunho e cancelado fora, publicado dentro, igual com e sem sessão', async () => {
    const draft = await makeEvent({ status: 'draft' });
    const published = await makeEvent({ capacity: 4 });
    const cancelled = await makeEvent({ capacity: 4 });
    await getPool().query("UPDATE events SET status = 'cancelled', cancelled_at = now() WHERE id = $1", [cancelled.id]);
    const participant = await newSession(app);
    for (const sid of [undefined, participant.sid]) {
      const res = await getPage(app, '/', sid);
      expect(res.statusCode).toBe(200);
      expect(count(res.body, `data-event-id="${draft.id}"`)).toBe(0);
      expect(count(res.body, `data-event-id="${cancelled.id}"`)).toBe(0);
      expect(count(res.body, `data-event-id="${published.id}"`)).toBe(1);
      expect(res.body).toContain(`href="/events/${published.id}"`);
    }
  });

  it('vagas exibidas vêm de event_stats (compra pendente já ocupa)', async () => {
    const event = await makeEvent({ capacity: 3 });
    const buyer = await newSession(app);
    expect((await buyWeb(app, event.id, buyer.sid)).statusCode).toBe(303);
    const res = await getPage(app, '/');
    const item = res.body.split('\n').find((line) => line.includes(`data-event-id="${event.id}"`));
    expect(item).toContain('<span data-available>2</span>');
  });
});
