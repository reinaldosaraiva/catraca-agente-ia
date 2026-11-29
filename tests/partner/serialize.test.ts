import { describe, expect, it } from 'vitest';
import { formatStartsAt, toPartnerEvent, toPartnerPurchase, toPartnerTicket } from '../../src/partner/serialize.js';
import type { TicketView } from '../../src/tickets/types.js';

const TICKET: TicketView = {
  ticketId: 'tkt_51xqab12',
  code: 'K7Q2M9XA',
  eventId: 'evt_8f2kq1za',
  status: 'confirmed',
  checkedIn: false,
  channel: 'web',
  buyerEmail: 'ana@example.com',
  userId: 'usr_x',
  priceCents: 10000,
  createdAt: new Date(),
  resolvedAt: null,
};

describe('serialização do contrato fixo', () => {
  it('startsAt em -03:00 com segundos e sem milissegundos', () => {
    expect(formatStartsAt(new Date('2026-12-06T00:00:00Z'))).toBe('2026-12-05T21:00:00-03:00');
    expect(formatStartsAt(new Date('2026-12-06T00:00:00.789Z'))).toBe('2026-12-05T21:00:00-03:00');
  });

  it('evento com as chaves exatas e na ordem do brief', () => {
    const json = JSON.stringify(
      toPartnerEvent({
        id: 'evt_8f2kq1za',
        name: 'Jazz no Porão',
        venue: 'Porão',
        startsAt: new Date('2026-12-06T00:00:00Z'),
        priceCents: 10000,
        capacity: 2,
        availableSeats: 2,
      }),
    );
    expect(json).toBe(
      '{"id":"evt_8f2kq1za","name":"Jazz no Porão","startsAt":"2026-12-05T21:00:00-03:00","priceCents":10000,"availableSeats":2}',
    );
  });

  it('compra e consulta com as chaves exatas', () => {
    expect(JSON.stringify(toPartnerPurchase({ ...TICKET, status: 'pending' }))).toBe(
      '{"ticketId":"tkt_51xqab12","code":"K7Q2M9XA","status":"pending"}',
    );
    expect(JSON.stringify(toPartnerTicket(TICKET))).toBe(
      '{"ticketId":"tkt_51xqab12","code":"K7Q2M9XA","eventId":"evt_8f2kq1za","status":"confirmed","checkedIn":false}',
    );
  });
});
