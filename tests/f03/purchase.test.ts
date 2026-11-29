import { afterAll, describe, expect, it } from 'vitest';
import { closePool, getEventStats, getPool } from '../../src/db.js';
import type { PurchaseInput } from '../../src/tickets/types.js';
import { purchaseTicket } from '../../src/tickets/service.js';
import { createUser, insertTicket } from '../helpers/factories.js';
import { HAS_DATABASE, countTickets, makeEvent, readTicketRow } from '../helpers/f03.js';

afterAll(closePool);

const APPROVE_FAST = '4000000000000001';
const APPROVE_SLOW = '4000000000000003';

function partnerInput(eventId: string, overrides: Partial<PurchaseInput> = {}): PurchaseInput {
  return { eventId, channel: 'partner', buyerEmail: 'buyer@example.com', userId: null, cardNumber: APPROVE_FAST, ...overrides };
}

describe.skipIf(!HAS_DATABASE)('purchaseTicket: sucesso', () => {
  it('X02: o ingresso nasce pending e já ocupa vaga em event_stats', async () => {
    const event = await makeEvent({ capacity: 2 });
    expect(await getEventStats(getPool(), event.id)).toMatchObject({ occupied: 0, available: 2 });
    const result = await purchaseTicket(partnerInput(event.id));
    expect(result).toMatchObject({ ok: true, ticket: { status: 'pending', eventId: event.id, checkedIn: false } });
    expect(await getEventStats(getPool(), event.id)).toMatchObject({ occupied: 1, available: 1, pending: 1 });
  });

  it('responde sem esperar o gateway lento (< 1000 ms)', async () => {
    const event = await makeEvent({ capacity: 2 });
    const started = performance.now();
    const result = await purchaseTicket(partnerInput(event.id, { cardNumber: APPROVE_SLOW }));
    expect(performance.now() - started).toBeLessThan(1000);
    expect(result.ok).toBe(true);
  });

  it('congela o preço vigente na compra', async () => {
    const event = await makeEvent({ capacity: 5, priceCents: 10000 });
    const first = await purchaseTicket(partnerInput(event.id));
    await getPool().query('UPDATE events SET price_cents = 15000 WHERE id = $1', [event.id]);
    const second = await purchaseTicket(partnerInput(event.id));
    expect([first, second].map((r) => (r.ok ? r.ticket.priceCents : null))).toEqual([10000, 15000]);
  });

  it('canal web grava user_id e o e-mail normalizado', async () => {
    const user = await createUser();
    const event = await makeEvent();
    const result = await purchaseTicket(
      partnerInput(event.id, { channel: 'web', userId: user.id, buyerEmail: ` ${user.email.toUpperCase()} ` }),
    );
    expect(result).toMatchObject({ ok: true, ticket: { channel: 'web', userId: user.id, buyerEmail: user.email } });
  });

  it('grava só card_last4 e o desfecho do gateway, nunca o número completo', async () => {
    const event = await makeEvent();
    const result = await purchaseTicket(partnerInput(event.id, { cardNumber: '4111222233330002' }));
    if (!result.ok) throw new Error(result.error);
    const row = await readTicketRow(result.ticket.ticketId);
    expect(row).toMatchObject({ cardLast4: '0002', gatewayOutcome: 'declined', resolvedAt: null });
    expect(row.gatewayRespondAt.getTime()).toBeGreaterThan(row.createdAt.getTime());
    const { rows } = await getPool().query('SELECT row_to_json(t)::text AS j FROM tickets t WHERE id = $1', [row.id]);
    expect(rows[0].j).not.toContain('4111222233330002');
  });
});

describe.skipIf(!HAS_DATABASE)('purchaseTicket: erros sem criar ingresso', () => {
  it.each([
    ['cartão curto', { cardNumber: '123' }],
    ['cartão com espaços', { cardNumber: '4000 0000 0000 0001' }],
    ['e-mail inválido', { buyerEmail: 'sem-arroba' }],
    ['canal desconhecido', { channel: 'phone' as never }],
    ['web sem usuário', { channel: 'web' as const }],
    ['parceiro com usuário', { userId: 'usr_seedpart' }],
  ])('invalid_request: %s', async (_label, overrides) => {
    const event = await makeEvent();
    expect(await purchaseTicket(partnerInput(event.id, overrides))).toEqual({ ok: false, error: 'invalid_request' });
    expect(await countTickets(event.id)).toBe(0);
  });

  it('sold_out quando não há vaga', async () => {
    const event = await makeEvent({ capacity: 1 });
    await insertTicket({ eventId: event.id, status: 'pending' });
    expect(await purchaseTicket(partnerInput(event.id))).toEqual({ ok: false, error: 'sold_out' });
    expect(await countTickets(event.id)).toBe(1);
  });

  it.each(['draft', 'cancelled'] as const)('event_not_available para evento %s', async (status) => {
    const event = await makeEvent({ status });
    expect(await purchaseTicket(partnerInput(event.id))).toEqual({ ok: false, error: 'event_not_available' });
    expect(await countTickets(event.id)).toBe(0);
  });

  it('event_not_available para evento inexistente', async () => {
    expect(await purchaseTicket(partnerInput('evt_zzzzzzzz'))).toEqual({ ok: false, error: 'event_not_available' });
  });
});

describe.skipIf(!HAS_DATABASE)('purchaseTicket: ordem dos erros', () => {
  it('cartão inválido vence evento inexistente', async () => {
    const result = await purchaseTicket(partnerInput('evt_zzzzzzzz', { cardNumber: '123' }));
    expect(result).toEqual({ ok: false, error: 'invalid_request' });
  });

  it('evento cancelado e lotado responde event_not_available', async () => {
    const event = await makeEvent({ capacity: 1 });
    await insertTicket({ eventId: event.id, status: 'pending' });
    await getPool().query("UPDATE events SET status = 'cancelled', cancelled_at = now() WHERE id = $1", [event.id]);
    expect(await purchaseTicket(partnerInput(event.id))).toEqual({ ok: false, error: 'event_not_available' });
  });
});
