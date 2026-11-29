import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closePool, getPool } from '../../src/db.js';
import { buildTestApp } from '../helpers/app.js';
import { HAS_DATABASE, countTickets, makeEvent } from '../helpers/f03.js';
import { buyWeb, count, getPage, newSession } from './helpers.js';

describe.skipIf(!HAS_DATABASE)('POST /events/:id/purchase (F04-C02, F04-C03, F04-C05)', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildTestApp();
  });

  afterAll(async () => {
    await app.close();
    await closePool();
  });

  it('participante compra: 303 para /me/tickets e ingresso web pendente com user_id', async () => {
    const event = await makeEvent({ capacity: 2 });
    const participant = await newSession(app);
    const res = await buyWeb(app, event.id, participant.sid);
    expect([res.statusCode, res.headers.location]).toEqual([303, '/me/tickets']);
    const { rows } = await getPool().query('SELECT status, user_id, channel, buyer_email FROM tickets WHERE event_id = $1', [event.id]);
    expect(rows).toEqual([{ status: 'pending', user_id: participant.user.id, channel: 'web', buyer_email: participant.user.email }]);
  });

  it('cartão inválido dá 422 com data-error e o formulário de novo, sem ingresso', async () => {
    const event = await makeEvent({ capacity: 2 });
    const participant = await newSession(app);
    for (const card of ['123', '400000000000000', '400000000000000A', '40000000000000001', '', 'x'.repeat(100)]) {
      const res = await buyWeb(app, event.id, participant.sid, card);
      expect(res.statusCode, card).toBe(422);
      expect(count(res.body, 'class="error" data-error')).toBe(1);
      expect(res.body).toContain('Número do cartão inválido: informe 16 dígitos.');
      expect(count(res.body, 'name="cardNumber"')).toBe(1);
    }
    expect(await countTickets(event.id)).toBe(0);
  });

  it('cartão com espaços nas pontas é aceito (só trim)', async () => {
    const event = await makeEvent({ capacity: 2 });
    const participant = await newSession(app);
    expect((await buyWeb(app, event.id, participant.sid, '  4000000000000001  ')).statusCode).toBe(303);
  });

  it('visitante vai ao login e organizador recebe 403, sem ingresso', async () => {
    const event = await makeEvent({ capacity: 2 });
    const organizer = await newSession(app, 'organizer');
    const visitor = await buyWeb(app, event.id, undefined);
    expect([visitor.statusCode, visitor.headers.location]).toEqual([303, '/login']);
    expect((await buyWeb(app, event.id, organizer.sid)).statusCode).toBe(403);
    expect(await countTickets(event.id)).toBe(0);
  });

  it('corrida: formulário carregado, outro compra a última vaga, o POST dá 409 esgotado', async () => {
    const event = await makeEvent({ capacity: 1 });
    const first = await newSession(app);
    const second = await newSession(app);
    expect(count((await getPage(app, `/events/${event.id}`, first.sid)).body, 'name="cardNumber"')).toBe(1);
    expect((await buyWeb(app, event.id, second.sid)).statusCode).toBe(303);
    const res = await buyWeb(app, event.id, first.sid);
    expect(res.statusCode).toBe(409);
    expect(count(res.body, '<p data-soldout>Ingressos esgotados</p>')).toBe(1);
    expect(count(res.body, 'name="cardNumber"')).toBe(0);
    expect(await countTickets(event.id)).toBe(1);
  });

  it('evento rascunho, cancelado ou inexistente dá 404', async () => {
    const participant = await newSession(app);
    const draft = await makeEvent({ status: 'draft' });
    const cancelled = await makeEvent({ status: 'cancelled' });
    for (const id of [draft.id, cancelled.id, 'evt_inexist']) {
      const res = await buyWeb(app, id, participant.sid);
      expect(res.statusCode).toBe(404);
      expect(res.body).toContain('Evento indisponível.');
    }
    expect(await countTickets(draft.id)).toBe(0);
  });
});
