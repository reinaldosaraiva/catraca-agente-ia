import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closePool, getPool } from '../../src/db.js';
import { buildTestApp } from '../helpers/app.js';
import { HAS_DATABASE, countTickets, makeEvent, readTicketRow } from '../helpers/f03.js';
import { api, buy, purchaseBody } from './helpers.js';

const INVALID = JSON.stringify({ buyerEmail: 'sem-arroba', cardNumber: '123' });

describe.skipIf(!HAS_DATABASE)('POST /api/partner/events/:id/purchases', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildTestApp();
  });

  afterAll(async () => {
    await app.close();
    await closePool();
  });

  function post(eventId: string, body?: string, contentType?: string) {
    return api(app, 'POST', `/api/partner/events/${eventId}/purchases`, { body, contentType });
  }

  it('202 com exatamente ticketId, code e status pending; ingresso partner sem usuário (F05-C03)', async () => {
    const event = await makeEvent({ capacity: 2 });
    const res = await buy(app, event.id);
    expect(res.statusCode).toBe(202);
    const body = res.json();
    expect(Object.keys(body)).toEqual(['ticketId', 'code', 'status']);
    expect(body.status).toBe('pending');
    expect(body.code).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/);
    const row = await readTicketRow(body.ticketId);
    expect(row).toMatchObject({ channel: 'partner', userId: null, eventId: event.id });
  });

  it('corpos inválidos dão 422 sem criar ingresso', async () => {
    const event = await makeEvent({ capacity: 5 });
    const cases: Array<[string | undefined, string | undefined]> = [
      ['{malformado', undefined],
      ['', undefined],
      [undefined, undefined],
      ['[]', undefined],
      ['null', undefined],
      [INVALID, undefined],
      [JSON.stringify({ buyerEmail: 'a@b.com', cardNumber: 4000000000000001 }), undefined],
      [purchaseBody(), 'text/plain'],
      [new URLSearchParams({ buyerEmail: 'a@b.com', cardNumber: '4000000000000001' }).toString(), 'application/x-www-form-urlencoded'],
    ];
    for (const [body, contentType] of cases) {
      const res = await post(event.id, body, contentType);
      expect([res.statusCode, res.json()], `corpo ${String(body)} / ${String(contentType)}`).toEqual([
        422,
        { error: 'invalid_request' },
      ]);
    }
    expect(await countTickets(event.id)).toBe(0);
  });

  it('ordem 422 -> 404 -> 409 (F05-C04), sem ingresso em nenhum erro', async () => {
    const draft = await makeEvent({ status: 'draft' });
    const cancelled = await makeEvent({ status: 'cancelled', capacity: 1 });
    const full = await makeEvent({ capacity: 1 });
    expect((await buy(app, full.id)).statusCode).toBe(202);

    const expectError = async (eventId: string, body: string, status: number, error: string) => {
      const res = await post(eventId, body);
      expect([res.statusCode, res.json()]).toEqual([status, { error }]);
    };
    await expectError('evt_inexist', INVALID, 422, 'invalid_request');
    await expectError(full.id, INVALID, 422, 'invalid_request');
    await expectError('evt_inexist', purchaseBody(), 404, 'event_not_available');
    await expectError(`evt_${'x'.repeat(80)}`, purchaseBody(), 404, 'event_not_available');
    await expectError(draft.id, purchaseBody(), 404, 'event_not_available');
    await expectError(cancelled.id, purchaseBody(), 404, 'event_not_available');
    await expectError(full.id, purchaseBody(), 409, 'sold_out');
    const cancelledFull = await makeEvent({ capacity: 1 });
    expect((await buy(app, cancelledFull.id)).statusCode).toBe(202);
    await getPool().query("UPDATE events SET status = 'cancelled', cancelled_at = now() WHERE id = $1", [cancelledFull.id]);
    await expectError(cancelledFull.id, purchaseBody(), 404, 'event_not_available');

    expect(await countTickets(draft.id)).toBe(0);
    expect(await countTickets(cancelled.id)).toBe(0);
    expect(await countTickets(full.id)).toBe(1);
  });
});
