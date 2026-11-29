import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closePool } from '../../src/db.js';
import { buildTestApp } from '../helpers/app.js';
import { HAS_DATABASE, makeEvent } from '../helpers/f03.js';
import { buyWeb, count, getPage, newSession } from './helpers.js';

describe.skipIf(!HAS_DATABASE)('GET /events/:id', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildTestApp();
  });

  afterAll(async () => {
    await app.close();
    await closePool();
  });

  it('participante vê o formulário; visitante vê o link de login; organizador não vê formulário', async () => {
    const event = await makeEvent({ capacity: 2, name: `Página ${Date.now()}` });
    const participant = await newSession(app);
    const organizer = await newSession(app, 'organizer');
    const asParticipant = await getPage(app, `/events/${event.id}`, participant.sid);
    expect(asParticipant.statusCode).toBe(200);
    expect(count(asParticipant.body, 'name="cardNumber"')).toBe(1);
    expect(asParticipant.body).toContain(`<h1 data-event-name>${event.name}</h1>`);
    const asVisitor = await getPage(app, `/events/${event.id}`);
    expect(count(asVisitor.body, 'name="cardNumber"')).toBe(0);
    expect(asVisitor.body).toContain(`href="/login?next=/events/${event.id}"`);
    const asOrganizer = await getPage(app, `/events/${event.id}`, organizer.sid);
    expect(count(asOrganizer.body, 'name="cardNumber"')).toBe(0);
  });

  it('sem vaga mostra Ingressos esgotados sem formulário para qualquer papel', async () => {
    const event = await makeEvent({ capacity: 1 });
    const buyer = await newSession(app);
    expect((await buyWeb(app, event.id, buyer.sid)).statusCode).toBe(303);
    const other = await newSession(app);
    for (const sid of [other.sid, undefined]) {
      const res = await getPage(app, `/events/${event.id}`, sid);
      expect(count(res.body, '<p data-soldout>Ingressos esgotados</p>')).toBe(1);
      expect(count(res.body, 'name="cardNumber"')).toBe(0);
    }
  });

  it('rascunho, cancelado e inexistente dão 404 sem dados do evento', async () => {
    const name = `Oculto ${Date.now()}`;
    const draft = await makeEvent({ status: 'draft', name });
    const cancelled = await makeEvent({ status: 'cancelled', name });
    for (const id of [draft.id, cancelled.id, 'evt_inexist', `evt_${'x'.repeat(70)}`]) {
      const res = await getPage(app, `/events/${id}`);
      expect(res.statusCode).toBe(404);
      expect(res.body).toContain('<p class="error" data-error>Evento indisponível.</p>');
      expect(res.body).not.toContain(name);
      expect(res.body).not.toContain('data-available');
    }
  });
});
