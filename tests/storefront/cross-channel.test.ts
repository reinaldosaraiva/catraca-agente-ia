import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closePool } from '../../src/db.js';
import { purchaseTicket } from '../../src/tickets/service.js';
import { processDueTickets } from '../../src/tickets/worker.js';
import { buildTestApp } from '../helpers/app.js';
import { HAS_DATABASE, countTickets, makeEvent } from '../helpers/f03.js';
import { APPROVE_FAST, buyWeb, count, getPage, newSession } from './helpers.js';

describe.skipIf(!HAS_DATABASE)('integração entre canais', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildTestApp();
  });

  afterAll(async () => {
    await app.close();
    await closePool();
  });

  it('X11: compra web 0001 fica confirmado após o atraso escalado do gateway', async () => {
    const name = `X11 ${Date.now()}`;
    const event = await makeEvent({ capacity: 2, name });
    const participant = await newSession(app);
    expect((await buyWeb(app, event.id, participant.sid, APPROVE_FAST)).statusCode).toBe(303);
    const deadline = Date.now() + 5000;
    let status = '';
    while (Date.now() < deadline) {
      await processDueTickets();
      const page = (await getPage(app, '/me/tickets', participant.sid)).body;
      status = /data-event>[^<]*<\/td><td data-status>([^<]*)</.exec(page.split('\n').find((l) => l.includes(name)) ?? '')?.[1] ?? '';
      if (status === 'confirmado') break;
      await new Promise((r) => setTimeout(r, 50));
    }
    expect(status).toBe('confirmado');
  });

  it('X18: lotação 2, uma compra web e uma de parceiro esgotam os dois canais', async () => {
    const event = await makeEvent({ capacity: 2 });
    const a = await newSession(app);
    const b = await newSession(app);
    expect((await buyWeb(app, event.id, a.sid)).statusCode).toBe(303);
    const partner = () =>
      purchaseTicket({ eventId: event.id, channel: 'partner', buyerEmail: 'x18@example.com', userId: null, cardNumber: APPROVE_FAST });
    expect((await partner()).ok).toBe(true);
    expect(count((await getPage(app, `/events/${event.id}`, b.sid)).body, '<p data-soldout>Ingressos esgotados</p>')).toBe(1);
    expect((await buyWeb(app, event.id, b.sid)).statusCode).toBe(409);
    expect(await partner()).toEqual({ ok: false, error: 'sold_out' });
    expect(await countTickets(event.id)).toBe(2);
  });
});
