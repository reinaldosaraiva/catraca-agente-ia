import { afterAll, describe, expect, it } from 'vitest';
import { cancelEvent } from '../../src/cancel/cancel.js';
import { closePool } from '../../src/db.js';
import { processDueTickets } from '../../src/tickets/worker.js';
import { HAS_DATABASE, makeDue } from '../helpers/f03.js';
import { buyConfirmed, buyPending, DECLINE_SLOW } from '../f06/helpers.js';
import { newOrganizerUser, publishedEventOf, ticketStatuses } from './helpers.js';

afterAll(closePool);

const APPROVE_SLOW = '4000000000000003';

describe.skipIf(!HAS_DATABASE)('resposta tardia do gateway (X14, F07-C03, F07-RN05)', () => {
  it('pendentes cancelados antes da resposta continuam cancelled; estornado continua refunded', async () => {
    const org = await newOrganizerUser();
    const event = await publishedEventOf(org.id);
    const confirmed = await buyConfirmed(event.id);
    const lateApproved = await buyPending(event.id, APPROVE_SLOW);
    const lateDeclined = await buyPending(event.id, DECLINE_SLOW);

    expect(await cancelEvent({ orgId: org.id, eventId: event.id })).toBe('cancelled');
    await makeDue(lateApproved.ticketId);
    await makeDue(lateDeclined.ticketId);
    await processDueTickets();

    expect(await ticketStatuses(event.id)).toEqual({
      [confirmed.ticketId]: 'refunded',
      [lateApproved.ticketId]: 'cancelled',
      [lateDeclined.ticketId]: 'cancelled',
    });
  });
});
