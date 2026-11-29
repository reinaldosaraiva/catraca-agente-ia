import { afterAll, describe, expect, it } from 'vitest';
import { closePool } from '../../src/db.js';
import { getTicket } from '../../src/tickets/service.js';
import { main } from '../../src/tools/ticket.js';
import { insertTicket } from '../helpers/factories.js';
import { HAS_DATABASE, makeEvent } from '../helpers/f03.js';

afterAll(closePool);

describe.skipIf(!HAS_DATABASE)('tool ticket', () => {
  it('devolve o TicketView do id posicional', async () => {
    const event = await makeEvent();
    const row = await insertTicket({ eventId: event.id, status: 'pending', channel: 'partner' });
    expect(await main([row.id])).toEqual(await getTicket(row.id));
  });

  it('id inexistente vira ticket_not_found', async () => {
    expect(await main(['tkt_naoexis'])).toEqual({ error: 'ticket_not_found' });
  });
});
