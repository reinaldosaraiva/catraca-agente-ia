import { afterAll, describe, expect, it } from 'vitest';
import { closePool, getEventStats, getPool } from '../../src/db.js';
import type { TicketStatus } from '../../src/domain.js';
import { createEvent, createUser, insertTicket } from '../helpers/factories.js';

afterAll(closePool);

async function seedTickets(eventId: string, specs: Array<[TicketStatus, boolean]>): Promise<void> {
  for (const [status, checkedIn] of specs) {
    await insertTicket({ eventId, status, checkedIn, priceCents: 3000 });
  }
}

describe('event_stats', () => {
  it('conta cada status, check-ins só de confirmados e receita só de confirmados', async () => {
    const organizer = await createUser({ role: 'organizer' });
    const event = await createEvent({ organizerId: organizer.id, status: 'published', capacity: 20 });
    await seedTickets(event.id, [
      ['pending', false],
      ['pending', false],
      ['confirmed', true],
      ['confirmed', false],
      ['confirmed', false],
      ['declined', false],
      ['cancelled', true],
      ['refunded', true],
      ['refunded', false],
    ]);
    expect(await getEventStats(getPool(), event.id)).toEqual({
      eventId: event.id,
      capacity: 20,
      eventStatus: 'published',
      pending: 2,
      confirmed: 3,
      declined: 1,
      cancelled: 1,
      refunded: 2,
      checkins: 1,
      occupied: 5,
      available: 15,
      revenueCents: 9000,
    });
  });

  it('evento sem ingressos tem tudo zerado e available = capacity', async () => {
    const organizer = await createUser({ role: 'organizer' });
    const event = await createEvent({ organizerId: organizer.id, capacity: 7 });
    const stats = await getEventStats(getPool(), event.id);
    expect(stats).toMatchObject({ occupied: 0, available: 7, revenueCents: 0, checkins: 0 });
  });

  it('evento cancelado tem available = 0', async () => {
    const organizer = await createUser({ role: 'organizer' });
    const event = await createEvent({ organizerId: organizer.id, status: 'cancelled', capacity: 5 });
    await seedTickets(event.id, [['refunded', false]]);
    expect(await getEventStats(getPool(), event.id)).toMatchObject({ eventStatus: 'cancelled', available: 0, refunded: 1 });
  });

  it('retorna null para evento inexistente', async () => {
    expect(await getEventStats(getPool(), 'evt_naoexist')).toBeNull();
  });
});
