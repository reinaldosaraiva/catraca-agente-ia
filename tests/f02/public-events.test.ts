import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closePool, getEventStats, getPool } from '../../src/db.js';
import type { SessionUser } from '../../src/domain.js';
import { publicEventsMain } from '../../src/events/public-events-tool.js';
import { getPublicEvent, listPublicEvents } from '../../src/events/service.js';
import { createEvent, createUser, insertTicket } from '../helpers/factories.js';

const HOUR_MS = 60 * 60 * 1000;
let organizer: SessionUser;

beforeAll(async () => {
  organizer = await createUser({ role: 'organizer' });
});

afterAll(closePool);

describe('listPublicEvents / getPublicEvent (R02, D6)', () => {
  it('inclui published e exclui draft e cancelled', async () => {
    const [published, draft, cancelled] = await Promise.all(
      (['published', 'draft', 'cancelled'] as const).map((status) => createEvent({ organizerId: organizer.id, status })),
    );
    const ids = (await listPublicEvents()).map((e) => e.id);
    expect(ids).toContain(published!.id);
    expect(ids).not.toContain(draft!.id);
    expect(ids).not.toContain(cancelled!.id);
    expect(await getPublicEvent(draft!.id)).toBeNull();
    expect(await getPublicEvent(cancelled!.id)).toBeNull();
  });

  it('availableSeats = event_stats.available com pending e confirmed', async () => {
    const event = await createEvent({ organizerId: organizer.id, status: 'published', capacity: 5, priceCents: 1234 });
    for (const status of ['pending', 'confirmed', 'declined'] as const) await insertTicket({ eventId: event.id, status });
    const stats = await getEventStats(getPool(), event.id);
    expect(await getPublicEvent(event.id)).toEqual({
      id: event.id,
      name: event.name,
      venue: event.venue,
      startsAt: event.startsAt,
      priceCents: 1234,
      capacity: 5,
      availableSeats: stats!.available,
    });
    expect(stats!.available).toBe(3);
  });

  it('ordena por starts_at e, no empate, por id', async () => {
    const base = Date.now() + 400 * 24 * HOUR_MS;
    const create = (offsetHours: number) =>
      createEvent({ organizerId: organizer.id, status: 'published', startsAt: new Date(base + offsetHours * HOUR_MS) });
    const late = await create(2);
    const tieA = await create(1);
    const tieB = await create(1);
    const early = await create(0);
    const [firstTie, secondTie] = [tieA.id, tieB.id].sort();
    const mine = new Set([late.id, tieA.id, tieB.id, early.id]);
    const order = (await listPublicEvents()).filter((e) => mine.has(e.id)).map((e) => e.id);
    expect(order).toEqual([early.id, firstTie, secondTie, late.id]);
  });
});

describe('ferramenta public-events (D14)', () => {
  it('--id devolve o evento com startsAt em -03:00, ou null para rascunho', async () => {
    const published = await createEvent({ organizerId: organizer.id, status: 'published' });
    const draft = await createEvent({ organizerId: organizer.id });
    expect(await publicEventsMain(['--id', published.id])).toMatchObject({
      id: published.id,
      startsAt: expect.stringMatching(/-03:00$/),
    });
    expect(await publicEventsMain(['--id', draft.id])).toBeNull();
  });

  it('sem argumentos devolve exatamente os publicados', async () => {
    const result = (await publicEventsMain([])) as Array<{ id: string }>;
    const { rows } = await getPool().query("SELECT id FROM events WHERE status = 'published' ORDER BY id");
    expect(result.map((e) => e.id).sort()).toEqual(rows.map((r) => r.id as string));
  });
});
