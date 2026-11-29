import { afterAll, describe, expect, it } from 'vitest';
import { checkIn, CHECKIN_MESSAGES, normalizeCode } from '../../src/checkin/checkin.js';
import { closePool } from '../../src/db.js';
import { HAS_DATABASE, makeEvent } from '../helpers/f03.js';
import { buyConfirmed, buyPending, cancelEventInDb, setTicketStatus, ticketState } from './helpers.js';

afterAll(closePool);

describe('normalizeCode (F06-RN01)', () => {
  it('apara e põe em maiúsculas', () => {
    expect(normalizeCode('  abcd2345  ')).toBe('ABCD2345');
    expect(normalizeCode('   ')).toBe('');
  });
});

describe.skipIf(!HAS_DATABASE)('checkIn: ordem de R10 (F06-RN02)', () => {
  it('as cinco mensagens e status inalterado após a entrada', async () => {
    const event = await makeEvent({ capacity: 5 });
    const pending = await buyPending(event.id);
    const confirmed = await buyConfirmed(event.id);
    expect(await checkIn({ eventId: event.id, code: 'ZZZZZZZZ' })).toBe(CHECKIN_MESSAGES.invalid);
    expect(await checkIn({ eventId: event.id, code: pending.code })).toBe(CHECKIN_MESSAGES.notConfirmed);
    expect(await checkIn({ eventId: event.id, code: confirmed.code })).toBe(CHECKIN_MESSAGES.ok);
    expect(await checkIn({ eventId: event.id, code: confirmed.code })).toBe(CHECKIN_MESSAGES.used);
    expect(await ticketState(confirmed.ticketId)).toEqual({ status: 'confirmed', checkedIn: true });
  });

  it('código normalizado, vazio e de outro evento', async () => {
    const event = await makeEvent({ capacity: 5 });
    const other = await makeEvent({ capacity: 5 });
    const mine = await buyConfirmed(event.id);
    const foreign = await buyConfirmed(other.id);
    expect(await checkIn({ eventId: event.id, code: '' })).toBe(CHECKIN_MESSAGES.invalid);
    expect(await checkIn({ eventId: event.id, code: '   ' })).toBe(CHECKIN_MESSAGES.invalid);
    expect(await checkIn({ eventId: event.id, code: foreign.code })).toBe(CHECKIN_MESSAGES.invalid);
    expect(await checkIn({ eventId: event.id, code: 'x'.repeat(65) })).toBe(CHECKIN_MESSAGES.invalid);
    expect(await checkIn({ eventId: event.id, code: `  ${mine.code.toLowerCase()}  ` })).toBe(CHECKIN_MESSAGES.ok);
    expect(await ticketState(foreign.ticketId)).toEqual({ status: 'confirmed', checkedIn: false });
  });

  it('recusado, cancelado e estornado dão Ingresso não confirmado', async () => {
    const event = await makeEvent({ capacity: 5 });
    for (const status of ['declined', 'cancelled', 'refunded']) {
      const ticket = await buyPending(event.id);
      await setTicketStatus(ticket.ticketId, status);
      expect(await checkIn({ eventId: event.id, code: ticket.code })).toBe(CHECKIN_MESSAGES.notConfirmed);
      expect(await ticketState(ticket.ticketId)).toEqual({ status, checkedIn: false });
    }
  });

  it('evento cancelado: código do evento vira Evento cancelado; código inexistente continua inválido', async () => {
    const event = await makeEvent({ capacity: 5 });
    const confirmed = await buyConfirmed(event.id);
    const used = await buyConfirmed(event.id);
    const pending = await buyPending(event.id);
    expect(await checkIn({ eventId: event.id, code: used.code })).toBe(CHECKIN_MESSAGES.ok);
    await cancelEventInDb(event.id);
    expect(await checkIn({ eventId: event.id, code: 'ZZZZZZZZ' })).toBe(CHECKIN_MESSAGES.invalid);
    for (const ticket of [confirmed, pending, used]) {
      expect(await checkIn({ eventId: event.id, code: ticket.code })).toBe(CHECKIN_MESSAGES.cancelled);
    }
    expect((await ticketState(confirmed.ticketId)).checkedIn).toBe(false);
  });

  it('evento inexistente é código inválido', async () => {
    expect(await checkIn({ eventId: 'evt_inexist', code: 'ABCD2345' })).toBe(CHECKIN_MESSAGES.invalid);
  });
});
