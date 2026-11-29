import { afterAll, describe, expect, it } from 'vitest';
import { closePool } from '../../src/db.js';
import { main } from '../../src/tools/find-ticket.js';
import { insertTicket } from '../helpers/factories.js';
import { HAS_DATABASE, makeEvent } from '../helpers/f03.js';

afterAll(closePool);

describe.skipIf(!HAS_DATABASE)('tool find-ticket', () => {
  it('encontra pelo código no mesmo evento, inclusive em minúsculas', async () => {
    const event = await makeEvent();
    const row = await insertTicket({ eventId: event.id, status: 'confirmed' });
    expect(await main(['--event', event.id, '--code', row.code])).toMatchObject({ ticketId: row.id });
    expect(await main(['--event', event.id, '--code', row.code.toLowerCase()])).toMatchObject({ ticketId: row.id });
  });

  it('outro evento ou código inexistente devolvem null', async () => {
    const [event, other] = [await makeEvent(), await makeEvent()];
    const row = await insertTicket({ eventId: event.id, status: 'confirmed' });
    expect(await main(['--event', other.id, '--code', row.code])).toBeNull();
    expect(await main(['--event', event.id, '--code', 'ZZZZZZZZ'])).toBeNull();
  });
});
