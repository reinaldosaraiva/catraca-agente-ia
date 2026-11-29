import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closePool } from '../../src/db.js';
import { getManageAction, listManageSections } from '../../src/events/manage-sections.js';
import '../../src/events/sections/index.js';
import { findTicketByCode } from '../../src/tickets/service.js';
import { loginAs } from '../helpers/app.js';
import { createEvent } from '../helpers/factories.js';
import { HAS_DATABASE } from '../helpers/f03.js';
import { buildTestApp, countMatches, get, newOrganizer, post, type Organizer } from '../f02/helpers.js';
import { buyConfirmed, cancelEventInDb } from './helpers.js';

describe('registro pelo ponto de extensão da F02', () => {
  it('ação checkin e seções checkin (10) e panel (20)', () => {
    expect(getManageAction('checkin')).toBeDefined();
    const sections = listManageSections().filter((s) => s.id === 'checkin' || s.id === 'panel');
    expect(sections.map((s) => [s.id, s.order])).toEqual([
      ['checkin', 10],
      ['panel', 20],
    ]);
  });
});

describe.skipIf(!HAS_DATABASE)('rotas de check-in e painel (X09, F06-C04)', () => {
  let app: FastifyInstance;
  let owner: Organizer;
  let other: Organizer;

  beforeAll(async () => {
    app = await buildTestApp();
    owner = await newOrganizer(app);
    other = await newOrganizer(app);
  });

  afterAll(async () => {
    await app.close();
    await closePool();
  });

  async function ownedEvent(name: string) {
    return createEvent({ organizerId: owner.user.id, status: 'published', capacity: 3, priceCents: 10000, name });
  }

  it('dono vê as duas seções, os seis números e o campo code', async () => {
    const event = await ownedEvent(`F06 painel ${Date.now()}`);
    const res = await get(app, `/org/events/${event.id}`, owner.sid);
    expect(res.statusCode).toBe(200);
    for (const marker of ['data-section="checkin"', 'data-section="panel"', 'name="code"', `action="/org/events/${event.id}/checkin"`]) {
      expect(countMatches(res.body, marker), marker).toBe(1);
    }
    expect(countMatches(res.body, 'data-stat="')).toBe(6);
    expect(res.body).not.toContain('data-checkin-result');
  });

  it('POST checkin responde 200 com o resultado e o painel atualizado; status não muda', async () => {
    const event = await ownedEvent(`F06 post ${Date.now()}`);
    const ticket = await buyConfirmed(event.id);
    const res = await post(app, `/org/events/${event.id}/checkin`, owner.sid, { code: ticket.code });
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('<p data-checkin-result>Entrada liberada</p>');
    expect(res.body).toContain('<dd data-stat="checkins">1</dd>');
    expect(await findTicketByCode(event.id, ticket.code)).toMatchObject({ checkedIn: true, status: 'confirmed' });
    const again = await post(app, `/org/events/${event.id}/checkin`, owner.sid, { code: ticket.code });
    expect(again.body).toContain('<p data-checkin-result>Ingresso já utilizado</p>');
  });

  it('RN08: evento cancelado mantém o campo e responde Evento cancelado', async () => {
    const event = await ownedEvent(`F06 cancelado ${Date.now()}`);
    const ticket = await buyConfirmed(event.id);
    await cancelEventInDb(event.id);
    const page = await get(app, `/org/events/${event.id}`, owner.sid);
    expect(countMatches(page.body, `action="/org/events/${event.id}/checkin"`)).toBe(1);
    const res = await post(app, `/org/events/${event.id}/checkin`, owner.sid, { code: ticket.code });
    expect(res.body).toContain('<p data-checkin-result>Evento cancelado</p>');
  });

  it('outro organizador: GET e POST 404 sem dados, ingresso intacto', async () => {
    const name = `F06 alheio ${Date.now()}`;
    const event = await ownedEvent(name);
    const ticket = await buyConfirmed(event.id);
    for (const res of [
      await get(app, `/org/events/${event.id}`, other.sid),
      await post(app, `/org/events/${event.id}/checkin`, other.sid, { code: ticket.code }),
    ]) {
      expect(res.statusCode).toBe(404);
      for (const leak of [name, 'data-stat', 'data-checkin-result', ticket.code]) expect(res.body).not.toContain(leak);
    }
    expect(await findTicketByCode(event.id, ticket.code)).toMatchObject({ checkedIn: false });
  });

  it('participante recebe 403 e visitante vai ao login; nada muda', async () => {
    const event = await ownedEvent(`F06 papel ${Date.now()}`);
    const ticket = await buyConfirmed(event.id);
    const participant = await loginAs(app, 'participante@catraca.dev', 'catraca123');
    expect((await get(app, `/org/events/${event.id}`, participant)).statusCode).toBe(403);
    expect((await post(app, `/org/events/${event.id}/checkin`, participant, { code: ticket.code })).statusCode).toBe(403);
    const visitor = await post(app, `/org/events/${event.id}/checkin`, undefined, { code: ticket.code });
    expect([visitor.statusCode, visitor.headers.location]).toEqual([303, '/login']);
    expect(await findTicketByCode(event.id, ticket.code)).toMatchObject({ checkedIn: false });
  });
});
