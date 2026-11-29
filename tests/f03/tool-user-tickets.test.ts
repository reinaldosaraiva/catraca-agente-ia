import { afterAll, describe, expect, it } from 'vitest';
import { closePool } from '../../src/db.js';
import { main } from '../../src/tools/user-tickets.js';
import { createUser, insertTicket } from '../helpers/factories.js';
import { HAS_DATABASE, makeEvent } from '../helpers/f03.js';

afterAll(closePool);

describe.skipIf(!HAS_DATABASE)('tool user-tickets', () => {
  it('lista só os ingressos do usuário do --email', async () => {
    const [owner, other] = [await createUser(), await createUser()];
    const event = await makeEvent({ name: 'Evento da Ferramenta' });
    const mine = await insertTicket({ eventId: event.id, status: 'confirmed', userId: owner.id });
    await insertTicket({ eventId: event.id, status: 'confirmed', userId: other.id });
    const list = await main(['--email', owner.email.toUpperCase()]);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ ticketId: mine.id, code: mine.code, eventName: 'Evento da Ferramenta' });
  });

  it('e-mail sem usuário devolve lista vazia', async () => {
    expect(await main(['--email', 'ninguem@example.com'])).toEqual([]);
  });
});
