import { describe, expect, it } from 'vitest';
import type { PublicEvent } from '../../src/events/service.js';
import { renderEventPage, renderMyTickets, renderStorefront, renderUnavailable, SOLD_OUT_HTML } from '../../src/storefront/views.js';
import type { UserTicketView } from '../../src/tickets/types.js';

const EVENT: PublicEvent = {
  id: 'evt_abcd1234',
  name: 'Jazz <script>alert(1)</script>',
  venue: 'Porão & Cia',
  startsAt: new Date('2026-12-06T00:00:00Z'),
  priceCents: 10000,
  capacity: 2,
  availableSeats: 2,
};

const TICKET: UserTicketView = {
  ticketId: 'tkt_x',
  code: 'K7Q2M9XA',
  eventId: EVENT.id,
  status: 'pending',
  checkedIn: false,
  channel: 'web',
  buyerEmail: 'a@b.com',
  userId: 'usr_x',
  priceCents: 10000,
  createdAt: new Date(),
  resolvedAt: null,
  eventName: 'Jazz no Porão',
  eventStartsAt: EVENT.startsAt,
};

describe('views da vitrine', () => {
  it('vitrine com marcadores, data, preço, vagas e nome escapado', () => {
    const html = renderStorefront([EVENT]);
    expect(html).toContain('<ul data-events>');
    expect(html).toContain('<li data-event-id="evt_abcd1234"><a href="/events/evt_abcd1234">');
    expect(html).toContain('05/12/2026 21:00');
    expect(html).toContain('R$ 100,00');
    expect(html).toContain('<span data-available>2</span>');
    expect(html).toContain('Jazz &lt;script&gt;');
    expect(html).not.toContain('<script>');
    expect(renderStorefront([])).toContain('<p data-empty>Nenhum evento à venda.</p>');
  });

  it('bloco de compra: esgotado vence papel; visitante, organizador e participante', () => {
    expect(renderEventPage({ ...EVENT, availableSeats: 0 }, { role: 'participant' })).toContain(SOLD_OUT_HTML);
    expect(renderEventPage({ ...EVENT, availableSeats: 0 }, { role: null })).not.toContain('Entre para comprar');
    expect(renderEventPage(EVENT, { role: null })).toContain('href="/login?next=/events/evt_abcd1234"');
    expect(renderEventPage(EVENT, { role: 'organizer' })).not.toContain('name="cardNumber"');
    const participant = renderEventPage(EVENT, { role: 'participant' });
    expect(participant).toContain('<form method="post" action="/events/evt_abcd1234/purchase">');
    expect(participant).toContain('name="cardNumber"');
    expect(participant).toContain('<h1 data-event-name>Jazz &lt;script&gt;');
    expect(renderEventPage(EVENT, { role: 'participant', soldOut: true })).not.toContain('name="cardNumber"');
  });

  it('erro de cartão e página indisponível com class="error" data-error', () => {
    expect(renderEventPage(EVENT, { role: 'participant', error: 'x' })).toContain('<p class="error" data-error>x</p>');
    expect(renderUnavailable()).toBe('<p class="error" data-error>Evento indisponível.</p>');
  });

  it('meus ingressos com data-ticket, data-event, data-status e data-code', () => {
    const html = renderMyTickets([TICKET]);
    expect(html).toContain(
      '<tr data-ticket="K7Q2M9XA"><td data-event>Jazz no Porão</td><td data-status>pendente</td><td data-code>K7Q2M9XA</td></tr>',
    );
    expect(renderMyTickets([])).toContain('<p data-empty>Você ainda não tem ingressos.</p>');
  });
});
