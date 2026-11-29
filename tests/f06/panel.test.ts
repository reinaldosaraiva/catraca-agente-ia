import { afterAll, describe, expect, it } from 'vitest';
import { checkIn } from '../../src/checkin/checkin.js';
import { closePool, getEventStats, getPool } from '../../src/db.js';
import type { EventStats } from '../../src/domain.js';
import { renderPanelSection } from '../../src/panel/section.js';
import { HAS_DATABASE, makeEvent } from '../helpers/f03.js';
import { buyConfirmed, buyPending, DECLINE_SLOW, resolveNow, setTicketStatus } from './helpers.js';

afterAll(closePool);

async function stats(eventId: string): Promise<EventStats> {
  const s = await getEventStats(getPool(), eventId);
  if (!s) throw new Error('sem event_stats');
  return s;
}

function panelOf(html: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of html.matchAll(/data-stat="([a-z]+)">([^<]*)</g)) out[m[1]!] = m[2]!;
  return out;
}

describe.skipIf(!HAS_DATABASE)('painel = event_stats (X05, X19, F06-C03)', () => {
  it('acompanha compra pendente, confirmação, recusa e check-in', async () => {
    const event = await makeEvent({ capacity: 3, priceCents: 10000 });
    const approved = await buyPending(event.id);
    const declined = await buyPending(event.id, DECLINE_SLOW);
    expect(panelOf(renderPanelSection(await stats(event.id)))).toEqual({
      confirmed: '0', pending: '2', checkins: '0', available: '1', revenue: 'R$ 0,00', refunded: '0',
    });
    await resolveNow(approved.ticketId);
    await resolveNow(declined.ticketId);
    await checkIn({ eventId: event.id, code: approved.code });
    const s = await stats(event.id);
    expect(panelOf(renderPanelSection(s))).toEqual({
      confirmed: '1', pending: '0', checkins: '1', available: '2', revenue: 'R$ 100,00', refunded: '0',
    });
    expect([s.confirmed, s.checkins, s.available, s.revenueCents]).toEqual([1, 1, 2, 10000]);
  });

  it('receita usa o preço congelado de cada ingresso: 100 + 100 + 150 = R$ 350,00', async () => {
    const event = await makeEvent({ capacity: 3, priceCents: 10000 });
    await buyConfirmed(event.id);
    await buyConfirmed(event.id);
    await getPool().query('UPDATE events SET price_cents = 15000 WHERE id = $1', [event.id]);
    await buyConfirmed(event.id);
    expect(panelOf(renderPanelSection(await stats(event.id))).revenue).toBe('R$ 350,00');
  });

  it('estornado conta em Estornados e sai da Receita', async () => {
    const event = await makeEvent({ capacity: 3, priceCents: 10000 });
    const kept = await buyConfirmed(event.id);
    const refunded = await buyConfirmed(event.id);
    await setTicketStatus(refunded.ticketId, 'refunded');
    expect(kept.ticketId).not.toBe(refunded.ticketId);
    expect(panelOf(renderPanelSection(await stats(event.id)))).toMatchObject({ revenue: 'R$ 100,00', refunded: '1', confirmed: '1' });
  });

  it('marcação exata dos seis números', () => {
    const html = renderPanelSection({
      eventId: 'evt_x', capacity: 5, eventStatus: 'published', pending: 0, confirmed: 3, declined: 0,
      cancelled: 0, refunded: 0, checkins: 0, occupied: 3, available: 2, revenueCents: 35000,
    });
    expect(html).toContain('<dt>Receita</dt><dd data-stat="revenue">R$ 350,00</dd>');
    expect(html.match(/data-stat="/g)).toHaveLength(6);
  });
});
