import { afterAll, describe, expect, it } from 'vitest';
import { closePool, getPool } from '../../src/db.js';
import { findTicketByCode, getTicket, listTicketsByUser } from '../../src/tickets/service.js';
import { createUser, insertTicket } from '../helpers/factories.js';
import { HAS_DATABASE, makeEvent } from '../helpers/f03.js';

afterAll(closePool);

describe.skipIf(!HAS_DATABASE)('getTicket', () => {
  it('devolve o TicketView de qualquer canal', async () => {
    const event = await makeEvent();
    const row = await insertTicket({ eventId: event.id, status: 'confirmed', channel: 'partner', checkedIn: true });
    expect(await getTicket(row.id)).toEqual({
      ticketId: row.id,
      code: row.code,
      eventId: event.id,
      status: 'confirmed',
      checkedIn: true,
      channel: 'partner',
      buyerEmail: row.buyerEmail,
      userId: null,
      priceCents: row.priceCents,
      createdAt: row.createdAt,
      resolvedAt: row.resolvedAt,
    });
  });

  it('devolve null para id inexistente', async () => {
    expect(await getTicket('tkt_naoexis')).toBeNull();
  });
});

describe.skipIf(!HAS_DATABASE)('listTicketsByUser', () => {
  it('lista só os ingressos do usuário, com o evento, do mais novo ao mais antigo', async () => {
    const [user, other] = [await createUser(), await createUser()];
    const first = await makeEvent({ name: 'Primeiro' });
    const second = await makeEvent({ name: 'Segundo' });
    const older = await insertTicket({ eventId: first.id, status: 'pending', userId: user.id });
    await getPool().query("UPDATE tickets SET created_at = created_at - interval '1 hour' WHERE id = $1", [older.id]);
    const newer = await insertTicket({ eventId: second.id, status: 'confirmed', userId: user.id });
    await insertTicket({ eventId: first.id, status: 'pending', userId: other.id });
    await insertTicket({ eventId: first.id, status: 'pending', channel: 'partner' });

    const list = await listTicketsByUser(user.id);
    expect(list.map((t) => t.ticketId)).toEqual([newer.id, older.id]);
    expect(list.map((t) => t.eventName)).toEqual(['Segundo', 'Primeiro']);
    expect(list[0]?.eventStartsAt).toEqual(second.startsAt);
  });

  it('devolve lista vazia para usuário sem ingressos', async () => {
    const user = await createUser();
    expect(await listTicketsByUser(user.id)).toEqual([]);
  });
});

describe.skipIf(!HAS_DATABASE)('findTicketByCode', () => {
  it('encontra pelo código no mesmo evento, também em minúsculas e com espaços', async () => {
    const event = await makeEvent();
    const row = await insertTicket({ eventId: event.id, status: 'confirmed' });
    expect((await findTicketByCode(event.id, row.code))?.ticketId).toBe(row.id);
    expect((await findTicketByCode(event.id, ` ${row.code.toLowerCase()} `))?.ticketId).toBe(row.id);
  });

  it('devolve null para código de outro evento ou inexistente', async () => {
    const event = await makeEvent();
    const other = await makeEvent();
    const row = await insertTicket({ eventId: event.id, status: 'confirmed' });
    expect(await findTicketByCode(other.id, row.code)).toBeNull();
    expect(await findTicketByCode(event.id, 'ZZZZZZZZ')).toBeNull();
  });

  it('devolve null para entrada longa sem consultar com ela', async () => {
    const event = await makeEvent();
    expect(await findTicketByCode(event.id, 'A'.repeat(10_000))).toBeNull();
  });
});
