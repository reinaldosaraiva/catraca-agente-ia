import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closePool, getPool } from '../../src/db.js';
import type { EventRow } from '../../src/domain.js';
import { updateEvent } from '../../src/events/service.js';
import { validateEventInput, type ValidEventInput } from '../../src/events/validation.js';
import { buildTestApp } from '../helpers/app.js';
import { createEvent, insertTicket } from '../helpers/factories.js';
import { eventColumns, eventFields, newOrganizer, postForm, type Organizer } from './helpers.js';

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

function validInput(overrides: Record<string, string>): ValidEventInput {
  const result = validateEventInput(eventFields(overrides));
  if (!result.ok) throw new Error(result.errors.join(' '));
  return result.value;
}

async function eventWithTwoOccupied(): Promise<EventRow> {
  const event = await createEvent({ organizerId: org.user.id, status: 'published', capacity: 5, priceCents: 10000 });
  for (const status of ['pending', 'confirmed', 'declined'] as const) {
    await insertTicket({ eventId: event.id, status, priceCents: 10000 });
  }
  return event;
}

describe('R03: lotação contra vagas ocupadas', () => {
  it('lotação 1 com 2 ocupadas responde 409 e nada muda', async () => {
    const event = await eventWithTwoOccupied();
    const res = await postForm(app, org.sid, `/org/events/${event.id}/edit`, eventFields({ capacity: '1' }));
    expect(res.statusCode).toBe(409);
    expect(res.body).toContain('<p class="error" data-error>A lotação não pode ser menor que as vagas ocupadas (2).</p>');
    expect((await eventColumns(event.id))?.capacity).toBe(5);
  });

  it('serviço devolve capacity_below_occupied com a ocupação', async () => {
    const event = await eventWithTwoOccupied();
    const result = await updateEvent(org.user.id, event.id, validInput({ capacity: '1' }));
    expect(result).toMatchObject({ ok: false, reason: 'capacity_below_occupied', occupied: 2 });
  });

  it.each([2, 3])('lotação %i é aceita', async (capacity) => {
    const event = await eventWithTwoOccupied();
    const res = await postForm(app, org.sid, `/org/events/${event.id}/edit`, eventFields({ capacity: String(capacity) }));
    expect(res.statusCode).toBe(303);
    expect((await eventColumns(event.id))?.capacity).toBe(capacity);
  });

  it('evento cancelado não edita (409)', async () => {
    const event = await createEvent({ organizerId: org.user.id, status: 'cancelled', name: 'Cancelado' });
    const res = await postForm(app, org.sid, `/org/events/${event.id}/edit`, eventFields({ name: 'Outro' }));
    expect(res.statusCode).toBe(409);
    expect(res.body).toContain('Evento cancelado não pode ser alterado.');
    expect(res.body).not.toContain('data-form=');
    expect((await eventColumns(event.id))?.name).toBe('Cancelado');
  });

  it('evento cancelado não publica (409)', async () => {
    const event = await createEvent({ organizerId: org.user.id, status: 'cancelled' });
    expect((await postForm(app, org.sid, `/org/events/${event.id}/publish`)).statusCode).toBe(409);
  });

  it('preço novo não altera price_cents dos ingressos existentes', async () => {
    const event = await eventWithTwoOccupied();
    const res = await postForm(app, org.sid, `/org/events/${event.id}/edit`, eventFields({ capacity: '5', price: '150,00' }));
    expect(res.statusCode).toBe(303);
    expect((await eventColumns(event.id))?.price_cents).toBe(15000);
    const { rows } = await getPool().query('SELECT DISTINCT price_cents FROM tickets WHERE event_id = $1', [event.id]);
    expect(rows).toEqual([{ price_cents: 10000 }]);
  });
});
