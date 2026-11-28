import { afterAll, describe, expect, it } from 'vitest';
import { closePool, getEventStats, getPool } from '../../src/db.js';
import type { TicketStatus } from '../../src/domain.js';
import { purchaseTicket } from '../../src/tickets/service.js';
import { processDueTickets, startGatewayWorker } from '../../src/tickets/worker.js';
import { HAS_DATABASE, makeDue, makeEvent, readTicketRow } from '../helpers/f03.js';

afterAll(closePool);

async function buy(eventId: string, cardNumber: string): Promise<string> {
  const result = await purchaseTicket({ eventId, channel: 'partner', buyerEmail: 'w@example.com', userId: null, cardNumber });
  if (!result.ok) throw new Error(result.error);
  return result.ticket.ticketId;
}

async function setStatus(ticketId: string, status: TicketStatus): Promise<void> {
  await getPool().query('UPDATE tickets SET status = $2 WHERE id = $1', [ticketId, status]);
}

async function waitForStatus(ticketId: string, timeoutMs: number): Promise<TicketStatus> {
  const deadline = Date.now() + timeoutMs;
  let row = await readTicketRow(ticketId);
  while (row.status === 'pending' && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 50));
    row = await readTicketRow(ticketId);
  }
  return row.status;
}

describe.skipIf(!HAS_DATABASE)('processDueTickets', () => {
  it('approved vira confirmed e declined vira declined, devolvendo a vaga', async () => {
    const event = await makeEvent({ capacity: 2 });
    const approved = await buy(event.id, '4000000000000003');
    const declined = await buy(event.id, '4000000000000004');
    expect(await getEventStats(getPool(), event.id)).toMatchObject({ available: 0 });
    await makeDue(approved);
    await makeDue(declined);
    expect(await processDueTickets()).toBeGreaterThanOrEqual(2);
    expect((await readTicketRow(approved)).status).toBe('confirmed');
    expect(await readTicketRow(declined)).toMatchObject({ status: 'declined', resolvedAt: expect.any(Date) });
    expect(await getEventStats(getPool(), event.id)).toMatchObject({ confirmed: 1, declined: 1, available: 1 });
  });

  it('não toca ingresso pendente ainda no prazo', async () => {
    const event = await makeEvent();
    const ticketId = await buy(event.id, '4000000000000003');
    await processDueTickets();
    expect((await readTicketRow(ticketId)).status).toBe('pending');
  });

  it.each(['cancelled', 'refunded'] as const)('resposta tardia não altera %s (R11)', async (status) => {
    const event = await makeEvent();
    const ticketId = await buy(event.id, '4000000000000003');
    await setStatus(ticketId, status);
    await makeDue(ticketId);
    await processDueTickets();
    expect(await readTicketRow(ticketId)).toMatchObject({ status, resolvedAt: null });
  });

  it('segunda execução não altera nada', async () => {
    const event = await makeEvent();
    const ticketId = await buy(event.id, '4000000000000001');
    await makeDue(ticketId);
    await processDueTickets();
    const before = await readTicketRow(ticketId);
    await processDueTickets();
    expect(await readTicketRow(ticketId)).toEqual(before);
  });
});

describe.skipIf(!HAS_DATABASE)('startGatewayWorker', () => {
  it('resolve 0001 e 0004 com a escala dos gates em até 3 s e stop() encerra', async () => {
    const event = await makeEvent();
    const fast = await buy(event.id, '4000000000000001');
    const slow = await buy(event.id, '4000000000000004');
    const worker = startGatewayWorker();
    try {
      expect(await waitForStatus(fast, 3000)).toBe('confirmed');
      expect(await waitForStatus(slow, 3000)).toBe('declined');
    } finally {
      await worker.stop();
    }
  });
});

describe('startGatewayWorker sem banco', () => {
  it('erro num ciclo vai para onError e o laço continua', async () => {
    const errors: unknown[] = [];
    const broken = { query: async () => Promise.reject(new Error('banco fora')) } as never;
    const worker = startGatewayWorker({ pool: broken, intervalMs: 10, onError: (err) => errors.push(err) });
    await new Promise((resolve) => setTimeout(resolve, 100));
    await worker.stop();
    expect(errors.length).toBeGreaterThanOrEqual(2);
    const seen = errors.length;
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(errors.length).toBe(seen);
  });
});
