import { afterAll, describe, expect, it } from 'vitest';
import { cancelEvent } from '../../src/cancel/cancel.js';
import { checkIn } from '../../src/checkin/checkin.js';
import { closePool, getPool } from '../../src/db.js';
import { createEvent } from '../helpers/factories.js';
import { HAS_DATABASE } from '../helpers/f03.js';
import { buyConfirmed, buyPending, DECLINE_SLOW, resolveNow } from '../f06/helpers.js';
import { eventSnapshot, newOrganizerUser, publishedEventOf, ticketStatuses } from './helpers.js';

afterAll(closePool);

describe.skipIf(!HAS_DATABASE)('cancelEvent: cascata atômica (F07-RN03, F07-C02)', () => {
  it('confirmado e confirmado com check-in viram refunded, pendente vira cancelled, recusado fica', async () => {
    const org = await newOrganizerUser();
    const event = await publishedEventOf(org.id);
    const confirmed = await buyConfirmed(event.id);
    const checkedIn = await buyConfirmed(event.id);
    expect(await checkIn({ eventId: event.id, code: checkedIn.code })).toBe('Entrada liberada');
    const pending = await buyPending(event.id, '4000000000000003');
    const declined = await buyPending(event.id, DECLINE_SLOW);
    await resolveNow(declined.ticketId);
    expect((await eventSnapshot(event.id)).cancelledAt).toBeNull();

    expect(await cancelEvent({ orgId: org.id, eventId: event.id })).toBe('cancelled');

    expect(await ticketStatuses(event.id)).toEqual({
      [confirmed.ticketId]: 'refunded',
      [checkedIn.ticketId]: 'refunded',
      [pending.ticketId]: 'cancelled',
      [declined.ticketId]: 'declined',
    });
    const { rows } = await getPool().query('SELECT checked_in_at FROM tickets WHERE id = $1', [checkedIn.ticketId]);
    expect(rows[0].checked_in_at).not.toBeNull();
    const snap = await eventSnapshot(event.id);
    expect(snap.status).toBe('cancelled');
    expect(snap.cancelledAt).toBeInstanceOf(Date);
  });

  it('rascunho e segundo cancelamento dão not_published sem escrever', async () => {
    const org = await newOrganizerUser();
    const draft = await createEvent({ organizerId: org.id, status: 'draft' });
    expect(await cancelEvent({ orgId: org.id, eventId: draft.id })).toBe('not_published');
    expect((await eventSnapshot(draft.id)).status).toBe('draft');

    const event = await publishedEventOf(org.id);
    expect(await cancelEvent({ orgId: org.id, eventId: event.id })).toBe('cancelled');
    const first = (await eventSnapshot(event.id)).cancelledAt;
    expect(await cancelEvent({ orgId: org.id, eventId: event.id })).toBe('not_published');
    expect((await eventSnapshot(event.id)).cancelledAt).toEqual(first);
  });

  it('outro organizador e evento inexistente dão not_found sem mudar nada', async () => {
    const owner = await newOrganizerUser();
    const other = await newOrganizerUser();
    const event = await publishedEventOf(owner.id);
    const ticket = await buyConfirmed(event.id);
    expect(await cancelEvent({ orgId: other.id, eventId: event.id })).toBe('not_found');
    expect(await cancelEvent({ orgId: owner.id, eventId: 'evt_inexist' })).toBe('not_found');
    expect((await eventSnapshot(event.id)).status).toBe('published');
    expect(await ticketStatuses(event.id)).toEqual({ [ticket.ticketId]: 'confirmed' });
  });
});
