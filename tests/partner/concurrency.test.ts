import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closePool } from '../../src/db.js';
import { buildTestApp } from '../helpers/app.js';
import { HAS_DATABASE, countTickets, makeEvent } from '../helpers/f03.js';
import { KEY, purchaseBody } from './helpers.js';

const ROUNDS = 10;
const BURST = 30;
const CAPACITY = 5;

describe.skipIf(!HAS_DATABASE)('rajada HTTP real (F05-C06)', () => {
  let app: FastifyInstance;
  let base: string;

  beforeAll(async () => {
    app = await buildTestApp();
    base = await app.listen({ port: 0, host: '127.0.0.1' });
  });

  afterAll(async () => {
    await app.close();
    await closePool();
  });

  it(`${ROUNDS} rodadas de ${BURST} compras simultâneas em lotação ${CAPACITY}`, async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      const event = await makeEvent({ capacity: CAPACITY });
      const statuses = await Promise.all(
        Array.from({ length: BURST }, async () => {
          const res = await fetch(`${base}/api/partner/events/${event.id}/purchases`, {
            method: 'POST',
            headers: { 'x-api-key': KEY, 'content-type': 'application/json' },
            body: purchaseBody(),
          });
          await res.arrayBuffer();
          return res.status;
        }),
      );
      expect(statuses.filter((s) => s === 202)).toHaveLength(CAPACITY);
      expect(statuses.filter((s) => s === 409)).toHaveLength(BURST - CAPACITY);
      expect(await countTickets(event.id)).toBe(CAPACITY);
    }
  });
});
