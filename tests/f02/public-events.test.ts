import { afterAll, describe, expect, it } from 'vitest';
import { closePool, getEventStats, getPool } from '../../src/db.js';
import { getPublicEvent, listPublicEvents } from '../../src/events/service.js';
import { createEvent, createUser, insertTicket } from '../helpers/factories.js';

afterAll(closePool);

describe('listPublicEvents / getPublicEvent (R02, R05)', () => {
  it('inclui publicados e exclui rascunho e cancelado', async () => {
    const organizer = await createUser({ role: 'organizer' });
    const published = await createEvent({ organizerId: organizer.id, status: 'published' });
    const draft = await createEvent({ organizerId: organizer.id, status: 'draft' });
    const cancelled = await createEvent({ organizerId: organizer.id, status: 'cancelled' });
    const ids = (await listPublicEvents()).map((e) => e.id);
    expect(ids).toContain(published.id);
    expect(ids).not.toContain(draft.id);
    expect(ids).not.toContain(cancelled.id);
  });

  it('availableSeats é event_stats.available com pending e confirmed', async () => {
    const organizer = await createUser({ role: 'organizer' });
    const event = await createEvent({ organizerId: organizer.id, status: 'published', capacity: 5, priceCents: 7000 });
    await insertTicket({ eventId: event.id, status: 'pending' });
    await insertTicket({ eventId: event.id, status: 'confirmed' });
    await insertTicket({ eventId: event.id, status: 'declined' });
    const stats = await getEventStats(getPool(), event.id);
    const listed = (await listPublicEvents()).find((e) => e.id === event.id);
    expect(listed).toEqual({
      id: event.id,
      name: event.name,
      venue: event.venue,
      startsAt: event.startsAt,
      priceCents: 7000,
      capacity: 5,
      availableSeats: stats?.available,
    });
    expect(listed?.availableSeats).toBe(3);
  });

  it('ordena por starts_at e id', async () => {
    const events = await listPublicEvents();
    const keys = events.map((e) => [e.startsAt.getTime(), e.id] as const);
    const sorted = [...keys].sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : 1));
    expect(keys).toEqual(sorted);
  });

  it('getPublicEvent de rascunho é null e de publicado é o evento', async () => {
    const organizer = await createUser({ role: 'organizer' });
    const draft = await createEvent({ organizerId: organizer.id });
    const published = await createEvent({ organizerId: organizer.id, status: 'published' });
    expect(await getPublicEvent(draft.id)).toBeNull();
    expect((await getPublicEvent(published.id))?.id).toBe(published.id);
  });

  it('getPublicEvent com id grande demais é null sem consultar', async () => {
    expect(await getPublicEvent('x'.repeat(10_000))).toBeNull();
  });
});
