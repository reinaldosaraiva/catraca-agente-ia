import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closePool, getPool } from '../../src/db.js';
import { buildTestApp } from '../helpers/app.js';
import { HAS_DATABASE, makeEvent } from '../helpers/f03.js';
import { api, buy } from './helpers.js';

interface Listed {
  id: string;
  name: string;
  startsAt: string;
  priceCents: number;
  availableSeats: number;
}

describe.skipIf(!HAS_DATABASE)('GET /api/partner/events', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildTestApp();
  });

  afterAll(async () => {
    await app.close();
    await closePool();
  });

  async function list(): Promise<Listed[]> {
    const res = await api(app, 'GET', '/api/partner/events');
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toMatch(/^application\/json/);
    return res.json();
  }

  it('rascunho e cancelado ficam fora; publicado entra com a forma exata (X08, F05-C02)', async () => {
    const draft = await makeEvent({ status: 'draft' });
    const cancelled = await makeEvent({ status: 'cancelled' });
    const published = await makeEvent({ capacity: 3, priceCents: 10000, name: 'Jazz F05' });
    const items = await list();
    const ids = items.map((e) => e.id);
    expect(ids).not.toContain(draft.id);
    expect(ids).not.toContain(cancelled.id);
    const mine = items.find((e) => e.id === published.id)!;
    expect(Object.keys(mine)).toEqual(['id', 'name', 'startsAt', 'priceCents', 'availableSeats']);
    expect(mine).toMatchObject({ name: 'Jazz F05', priceCents: 10000, availableSeats: 3 });
    expect(mine.startsAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}-03:00$/);
  });

  it('availableSeats cai após compra pendente e o esgotado continua listado com 0', async () => {
    const event = await makeEvent({ capacity: 1 });
    expect((await buy(app, event.id)).statusCode).toBe(202);
    const mine = (await list()).find((e) => e.id === event.id);
    expect(mine?.availableSeats).toBe(0);
  });

  it('evento cancelado depois de publicado some da listagem', async () => {
    const event = await makeEvent({ capacity: 2 });
    await getPool().query("UPDATE events SET status = 'cancelled', cancelled_at = now() WHERE id = $1", [event.id]);
    expect((await list()).map((e) => e.id)).not.toContain(event.id);
  });
});
