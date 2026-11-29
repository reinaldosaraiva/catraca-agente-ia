import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closePool, getPool } from '../../src/db.js';
import { purchaseTicket } from '../../src/tickets/service.js';
import { buildTestApp } from '../helpers/app.js';
import { createUser } from '../helpers/factories.js';
import { HAS_DATABASE, makeEvent } from '../helpers/f03.js';
import { api, APPROVE_FAST, buy } from './helpers.js';

describe.skipIf(!HAS_DATABASE)('GET /api/partner/tickets/:id (F05-C05)', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildTestApp();
  });

  afterAll(async () => {
    await app.close();
    await closePool();
  });

  function get(ticketId: string) {
    return api(app, 'GET', `/api/partner/tickets/${ticketId}`);
  }

  it('ingresso de API com a forma exata', async () => {
    const event = await makeEvent({ capacity: 2 });
    const bought = (await buy(app, event.id)).json();
    const res = await get(bought.ticketId);
    expect(res.statusCode).toBe(200);
    expect(res.body).toBe(
      JSON.stringify({ ticketId: bought.ticketId, code: bought.code, eventId: event.id, status: 'pending', checkedIn: false }),
    );
  });

  it('ingresso web também é consultável e checkedIn acompanha checked_in_at', async () => {
    const event = await makeEvent({ capacity: 2 });
    const user = await createUser();
    const result = await purchaseTicket({
      eventId: event.id,
      channel: 'web',
      buyerEmail: user.email,
      userId: user.id,
      cardNumber: APPROVE_FAST,
    });
    if (!result.ok) throw new Error(result.error);
    const id = result.ticket.ticketId;
    expect((await get(id)).json()).toMatchObject({ ticketId: id, eventId: event.id, checkedIn: false });
    await getPool().query("UPDATE tickets SET status = 'confirmed', checked_in_at = now() WHERE id = $1", [id]);
    expect((await get(id)).json()).toMatchObject({ status: 'confirmed', checkedIn: true });
  });

  it('inexistente e id gigante dão 404 ticket_not_found', async () => {
    for (const id of ['tkt_inexist', `tkt_${'x'.repeat(80)}`]) {
      const res = await get(id);
      expect([res.statusCode, res.json()]).toEqual([404, { error: 'ticket_not_found' }]);
    }
  });
});
