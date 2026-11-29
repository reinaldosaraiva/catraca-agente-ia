import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closePool } from '../../src/db.js';
import { processDueTickets } from '../../src/tickets/worker.js';
import { buildTestApp } from '../helpers/app.js';
import { HAS_DATABASE, makeDue, makeEvent } from '../helpers/f03.js';
import { api, APPROVE_FAST, buy, DECLINE_SLOW } from './helpers.js';

describe.skipIf(!HAS_DATABASE)('X12: recusa do gateway devolve a vaga', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildTestApp();
  });

  afterAll(async () => {
    await app.close();
    await closePool();
  });

  async function seats(eventId: string): Promise<number | undefined> {
    const events: Array<{ id: string; availableSeats: number }> = (await api(app, 'GET', '/api/partner/events')).json();
    return events.find((e) => e.id === eventId)?.availableSeats;
  }

  it('0004 pendente ocupa vaga, depois fica declined e a vaga volta', async () => {
    const event = await makeEvent({ capacity: 2 });
    const approved = (await buy(app, event.id, APPROVE_FAST)).json();
    const declined = (await buy(app, event.id, DECLINE_SLOW)).json();
    expect(declined.status).toBe('pending');
    expect(await seats(event.id)).toBe(0);
    expect((await buy(app, event.id)).statusCode).toBe(409);

    await makeDue(approved.ticketId);
    await makeDue(declined.ticketId);
    await processDueTickets();

    const status = async (id: string) => (await api(app, 'GET', `/api/partner/tickets/${id}`)).json().status;
    expect(await status(approved.ticketId)).toBe('confirmed');
    expect(await status(declined.ticketId)).toBe('declined');
    expect(await seats(event.id)).toBe(1);
  });
});
