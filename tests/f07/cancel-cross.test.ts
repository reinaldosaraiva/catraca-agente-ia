import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cancelEvent } from '../../src/cancel/cancel.js';
import { checkIn, CHECKIN_MESSAGES } from '../../src/checkin/checkin.js';
import { closePool, getEventStats, getPool } from '../../src/db.js';
import { renderPanelSection } from '../../src/panel/section.js';
import { buildTestApp } from '../helpers/app.js';
import { HAS_DATABASE, countTickets } from '../helpers/f03.js';
import { buyConfirmed, buyPending, resolveNow } from '../f06/helpers.js';
import { api, buy } from '../partner/helpers.js';
import { buyWeb, count, getPage, newSession } from '../storefront/helpers.js';
import { newOrganizerUser, publishedEventOf } from './helpers.js';

describe.skipIf(!HAS_DATABASE)('efeito do cancelamento nas outras features (X15, X16, X17, F07-RN10)', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildTestApp();
  });

  afterAll(async () => {
    await app.close();
    await closePool();
  });

  it('vitrine, API, Meus ingressos, check-in e painel depois de cancelar', async () => {
    const org = await newOrganizerUser();
    const event = await publishedEventOf(org.id, { capacity: 5, priceCents: 3000 });
    const participant = await newSession(app);
    expect((await buyWeb(app, event.id, participant.sid)).statusCode).toBe(303);
    const { rows } = await getPool().query('SELECT id, code FROM tickets WHERE event_id = $1', [event.id]);
    await resolveNow(rows[0].id);
    const webCode = rows[0].code as string;
    const partnerConfirmed = await buyConfirmed(event.id);
    const partnerPending = await buyPending(event.id, '4000000000000003');

    expect(count((await getPage(app, '/')).body, `data-event-id="${event.id}"`)).toBe(1);
    const listedBefore: Array<{ id: string }> = (await api(app, 'GET', '/api/partner/events')).json();
    expect(listedBefore.map((e) => e.id)).toContain(event.id);

    expect(await cancelEvent({ orgId: org.id, eventId: event.id })).toBe('cancelled');

    expect(count((await getPage(app, '/')).body, `data-event-id="${event.id}"`)).toBe(0);
    expect(count((await getPage(app, '/', participant.sid)).body, `data-event-id="${event.id}"`)).toBe(0);
    expect((await getPage(app, `/events/${event.id}`)).statusCode).toBe(404);

    const listed: Array<{ id: string }> = (await api(app, 'GET', '/api/partner/events')).json();
    expect(listed.map((e) => e.id)).not.toContain(event.id);
    const apiBuy = await buy(app, event.id);
    expect([apiBuy.statusCode, apiBuy.json()]).toEqual([404, { error: 'event_not_available' }]);
    const ticketStatus = async (id: string) => (await api(app, 'GET', `/api/partner/tickets/${id}`)).json().status;
    expect(await ticketStatus(partnerConfirmed.ticketId)).toBe('refunded');
    expect(await ticketStatus(partnerPending.ticketId)).toBe('cancelled');

    const before = await countTickets(event.id);
    expect((await buyWeb(app, event.id, participant.sid)).statusCode).toBe(404);
    expect(await countTickets(event.id)).toBe(before);
    const mine = (await getPage(app, '/me/tickets', participant.sid)).body;
    expect(mine).toContain(`<tr data-ticket="${webCode}">`);
    expect(mine.split('\n').find((l) => l.includes(webCode))).toContain('<td data-status>estornado</td>');

    expect(await checkIn({ eventId: event.id, code: webCode })).toBe(CHECKIN_MESSAGES.cancelled);
    expect(await checkIn({ eventId: event.id, code: partnerPending.code })).toBe(CHECKIN_MESSAGES.cancelled);
    expect(await checkIn({ eventId: event.id, code: 'ZZZZZZZZ' })).toBe(CHECKIN_MESSAGES.invalid);

    const stats = await getEventStats(getPool(), event.id);
    const panel = renderPanelSection(stats!);
    for (const [key, value] of [['confirmed', '0'], ['pending', '0'], ['checkins', '0'], ['available', '0'], ['revenue', 'R$ 0,00'], ['refunded', '2']]) {
      expect(panel).toContain(`data-stat="${key}">${value}<`);
    }
  });
});
