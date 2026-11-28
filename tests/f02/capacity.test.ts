import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closePool, getPool } from '../../src/db.js';
import { capacityBelowOccupiedMessage, CANCELLED_MESSAGE, updateEvent } from '../../src/events/service.js';
import { validateEventInput, type ValidEventInput } from '../../src/events/validation.js';
import { createEvent, insertTicket } from '../helpers/factories.js';
import { buildTestApp, eventColumn, eventFields, newOrganizer, post, type Organizer } from './helpers.js';

let app: FastifyInstance;
let org: Organizer;

beforeAll(async () => {
  app = await buildTestApp();
  org = await newOrganizer(app);
});

afterAll(async () => {
  await app.close();
  await closePool();
});

function input(patch: Record<string, string>): ValidEventInput {
  const result = validateEventInput(eventFields(patch));
  if (!result.ok) throw new Error(result.errors.join(' '));
  return result.value;
}

async function eventWithTwoOccupied(): Promise<string> {
  const event = await createEvent({ organizerId: org.user.id, status: 'published', capacity: 5, priceCents: 10000 });
  for (const status of ['pending', 'confirmed', 'declined'] as const) {
    await insertTicket({ eventId: event.id, status, priceCents: 10000 });
  }
  return event.id;
}

describe('lotação x ocupação (R03, D6)', () => {
  it('lotação 1 com 2 ocupadas: 409 com mensagem e nada muda', async () => {
    const id = await eventWithTwoOccupied();
    const res = await post(app, `/org/events/${id}/edit`, org.sid, eventFields({ capacity: '1' }));
    expect(res.statusCode).toBe(409);
    expect(res.body).toContain(`<p class="error" data-error>${capacityBelowOccupiedMessage(2)}</p>`);
    expect(await eventColumn(id, 'capacity')).toBe(5);
  });

  it('serviço devolve capacity_below_occupied com a ocupação', async () => {
    const id = await eventWithTwoOccupied();
    expect(await updateEvent(org.user.id, id, input({ capacity: '1' }))).toMatchObject({
      ok: false,
      reason: 'capacity_below_occupied',
      occupied: 2,
    });
  });

  it.each([2, 3])('lotação %i aceita', async (capacity) => {
    const id = await eventWithTwoOccupied();
    const res = await post(app, `/org/events/${id}/edit`, org.sid, eventFields({ capacity: String(capacity) }));
    expect(res.statusCode).toBe(303);
    expect(await eventColumn(id, 'capacity')).toBe(capacity);
  });

  it('evento cancelado não edita: 409 sem formulário', async () => {
    const event = await createEvent({ organizerId: org.user.id, status: 'cancelled', name: 'Cancelado' });
    const res = await post(app, `/org/events/${event.id}/edit`, org.sid, eventFields({ name: 'Mudou' }));
    expect(res.statusCode).toBe(409);
    expect(res.body).toContain(CANCELLED_MESSAGE);
    expect(res.body).not.toContain('data-form=');
    expect(await eventColumn(event.id, 'name')).toBe('Cancelado');
    expect((await post(app, `/org/events/${event.id}/publish`, org.sid)).statusCode).toBe(409);
  });

  it('preço novo não altera price_cents de ingressos existentes', async () => {
    const id = await eventWithTwoOccupied();
    const res = await post(app, `/org/events/${id}/edit`, org.sid, eventFields({ capacity: '5', price: '150,00' }));
    expect(res.statusCode).toBe(303);
    expect(await eventColumn(id, 'price_cents')).toBe(15000);
    const { rows } = await getPool().query('SELECT DISTINCT price_cents FROM tickets WHERE event_id = $1', [id]);
    expect(rows).toEqual([{ price_cents: 10000 }]);
  });
});
