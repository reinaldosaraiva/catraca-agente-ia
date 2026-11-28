import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closePool, createPool, getEventStats, getPool } from '../../src/db.js';
import type { PurchaseResult } from '../../src/tickets/types.js';
import { purchaseTicket } from '../../src/tickets/service.js';
import { insertTicket } from '../helpers/factories.js';
import { HAS_DATABASE, countTickets, makeEvent } from '../helpers/f03.js';

const BURST = 30;
const CAPACITY = 5;
const ROUNDS = 10;

let burstPool: pg.Pool;

beforeAll(() => {
  if (HAS_DATABASE) burstPool = createPool({ max: BURST });
});

afterAll(async () => {
  await burstPool?.end();
  await closePool();
});

// Todas as chamadas são criadas antes de qualquer uma começar: a barreira as libera juntas.
async function burst(eventId: string): Promise<PurchaseResult[]> {
  let release!: () => void;
  const barrier = new Promise<void>((resolve) => (release = resolve));
  const calls = Array.from({ length: BURST }, async (_, i) => {
    await barrier;
    return purchaseTicket(
      { eventId, channel: 'partner', buyerEmail: `burst${i}@example.com`, userId: null, cardNumber: '4000000000000001' },
      { pool: burstPool },
    );
  });
  release();
  return Promise.all(calls);
}

function tally(results: PurchaseResult[]): { ok: number; soldOut: number } {
  const ok = results.filter((r) => r.ok).length;
  const soldOut = results.filter((r) => !r.ok && r.error === 'sold_out').length;
  return { ok, soldOut };
}

describe.skipIf(!HAS_DATABASE)('concorrência (D7, R07)', () => {
  it(`${ROUNDS} rodadas de ${BURST} compras simultâneas em lotação ${CAPACITY} geram exatamente ${CAPACITY}`, async () => {
    for (let round = 1; round <= ROUNDS; round += 1) {
      const event = await makeEvent({ capacity: CAPACITY });
      expect(tally(await burst(event.id)), `rodada ${round}`).toEqual({ ok: CAPACITY, soldOut: BURST - CAPACITY });
      expect(await countTickets(event.id)).toBe(CAPACITY);
      expect(await getEventStats(getPool(), event.id)).toMatchObject({ occupied: CAPACITY, available: 0 });
    }
  });

  it('com 2 pendentes pré-existentes, só 3 compras passam', async () => {
    const event = await makeEvent({ capacity: CAPACITY });
    await insertTicket({ eventId: event.id, status: 'pending' });
    await insertTicket({ eventId: event.id, status: 'pending' });
    expect(tally(await burst(event.id))).toEqual({ ok: 3, soldOut: BURST - 3 });
    expect(await getEventStats(getPool(), event.id)).toMatchObject({ occupied: CAPACITY, available: 0 });
  });
});
