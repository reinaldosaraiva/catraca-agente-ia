import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closePool } from '../../src/db.js';
import { getManageAction, listManageSections } from '../../src/events/manage-sections.js';
import '../../src/events/sections/index.js';
import { loginAs } from '../helpers/app.js';
import { createEvent } from '../helpers/factories.js';
import { HAS_DATABASE } from '../helpers/f03.js';
import { buildTestApp, countMatches, eventFields, get, newOrganizer, post, type Organizer } from '../f02/helpers.js';
import { buyConfirmed } from '../f06/helpers.js';
import { eventSnapshot, ticketStatuses } from './helpers.js';

describe('registro pelo ponto de extensão da F02', () => {
  it('ação cancel e seção cancel (ordem 200)', () => {
    expect(getManageAction('cancel')).toBeDefined();
    expect(listManageSections().find((s) => s.id === 'cancel')?.order).toBe(200);
  });
});

describe.skipIf(!HAS_DATABASE)('rotas do cancelamento (F07-C01, F07-C04, X10)', () => {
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

  const published = (name = `F07 ${Date.now()}`) =>
    createEvent({ organizerId: owner.user.id, status: 'published', capacity: 5, priceCents: 5000, name });

  it('publicado oferece cancelar; POST 303 e a página do cancelado fica só com aviso, check-in e painel', async () => {
    const event = await published();
    const before = await get(app, `/org/events/${event.id}`, owner.sid);
    expect(countMatches(before.body, `<form method="post" action="/org/events/${event.id}/cancel">`)).toBe(1);
    expect(before.body).toContain('Cancelar evento');

    const res = await post(app, `/org/events/${event.id}/cancel`, owner.sid);
    expect([res.statusCode, res.headers.location]).toEqual([303, `/org/events/${event.id}`]);

    const page = await get(app, `/org/events/${event.id}`, owner.sid);
    expect(page.statusCode).toBe(200);
    for (const action of ['edit', 'publish', 'cancel']) expect(page.body).not.toContain(`action="/org/events/${event.id}/${action}"`);
    for (const field of ['name', 'startsAt', 'venue', 'capacity', 'price']) expect(page.body).not.toContain(`name="${field}"`);
    expect(countMatches(page.body, '<p data-event-cancelled>Evento cancelado</p>')).toBe(1);
    expect(page.body).toContain(`action="/org/events/${event.id}/checkin"`);
    expect(page.body).toContain('data-section="panel"');
  });

  it('edit, publish e cancel em evento cancelado dão 409 e não mudam nada', async () => {
    const name = `F07 irreversivel ${Date.now()}`;
    const event = await published(name);
    const ticket = await buyConfirmed(event.id);
    expect((await post(app, `/org/events/${event.id}/cancel`, owner.sid)).statusCode).toBe(303);

    const edit = await post(app, `/org/events/${event.id}/edit`, owner.sid, eventFields({ name: 'Outro', capacity: '10', price: '99,00' }));
    expect(edit.statusCode).toBe(409);
    expect(edit.body).toContain('data-error');
    expect((await post(app, `/org/events/${event.id}/publish`, owner.sid)).statusCode).toBe(409);
    const again = await post(app, `/org/events/${event.id}/cancel`, owner.sid);
    expect(again.statusCode).toBe(409);
    expect(again.body).toContain('<p class="error" data-error>Só evento publicado pode ser cancelado</p>');

    expect(await eventSnapshot(event.id)).toMatchObject({ status: 'cancelled', name, capacity: 5, priceCents: 5000 });
    expect(await ticketStatuses(event.id)).toEqual({ [ticket.ticketId]: 'refunded' });
  });

  it('rascunho não oferece cancelar e o POST dá 409', async () => {
    const draft = await createEvent({ organizerId: owner.user.id, status: 'draft' });
    const page = await get(app, `/org/events/${draft.id}`, owner.sid);
    expect(page.body).not.toContain(`action="/org/events/${draft.id}/cancel"`);
    const res = await post(app, `/org/events/${draft.id}/cancel`, owner.sid);
    expect(res.statusCode).toBe(409);
    expect(res.body).toContain('<p class="error" data-error>Só evento publicado pode ser cancelado</p>');
    expect((await eventSnapshot(draft.id)).status).toBe('draft');
  });

  it('outro organizador 404 sem dados; participante 403; visitante ao login; nada muda', async () => {
    const name = `F07 alheio ${Date.now()}`;
    const event = await published(name);
    const byOther = await post(app, `/org/events/${event.id}/cancel`, other.sid);
    expect(byOther.statusCode).toBe(404);
    expect(byOther.body).not.toContain(name);
    const participant = await loginAs(app, 'participante@catraca.dev', 'catraca123');
    expect((await post(app, `/org/events/${event.id}/cancel`, participant)).statusCode).toBe(403);
    const visitor = await post(app, `/org/events/${event.id}/cancel`, undefined);
    expect([visitor.statusCode, visitor.headers.location]).toEqual([303, '/login']);
    expect((await eventSnapshot(event.id)).status).toBe('published');
  });
});
