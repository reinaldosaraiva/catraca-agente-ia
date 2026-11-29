// D14: rajada concorrente de purchaseTicket com pool próprio, para provar R07/D7 sem HTTP (spec F03 §8).
import { randomInt } from 'node:crypto';
import { parseArgs } from 'node:util';
import type pg from 'pg';
import { createPool, getEventStats, getPool } from '../db.js';
import { purchaseTicket } from '../tickets/service.js';
import type { PurchaseResult } from '../tickets/types.js';
import { ToolArgumentError, isEntryPoint, parseIntArg, runLinesTool, type ToolLines } from './common.js';
import { insertToolEvent } from './make-event.js';

const RUN_ID_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
const RUN_ID_LENGTH = 6;
const MAX_COUNT = 90; // cada compra usa uma conexão própria; corte abaixo do max_connections padrão (100)
const DEFAULT_CARD = '4000000000000001';

interface BurstOptions {
  rounds: number;
  count: number;
  capacity: number;
  card: string;
  eventId?: string;
}

// Ordem das chaves é parte do contrato (o avaliador usa grep sobre a linha).
interface RoundLine {
  round: number;
  eventId: string;
  ok: number;
  sold_out: number;
  other: number;
  tickets: number;
  occupied: number;
  distinctBackends: number;
  exact: boolean;
}

interface EventSnapshot {
  available: number;
  occupied: number;
  capacity: number;
  tickets: number;
}

function newRunId(): string {
  let id = '';
  for (let i = 0; i < RUN_ID_LENGTH; i += 1) id += RUN_ID_ALPHABET[randomInt(RUN_ID_ALPHABET.length)];
  return id;
}

// Adquire `count` conexões ao mesmo tempo para abrir todas antes da rajada; devolve os backends distintos.
async function prewarm(pool: pg.Pool, count: number): Promise<number> {
  const clients = await Promise.all(Array.from({ length: count }, () => pool.connect()));
  try {
    const pids = await Promise.all(clients.map(async (c) => (await c.query('SELECT pg_backend_pid() AS pid')).rows[0].pid));
    return new Set(pids).size;
  } finally {
    for (const client of clients) client.release();
  }
}

async function snapshot(eventId: string): Promise<EventSnapshot> {
  const stats = await getEventStats(getPool(), eventId);
  if (stats === null) throw new ToolArgumentError(`evento não encontrado: ${eventId}`);
  const { rows } = await getPool().query('SELECT count(*)::int AS n FROM tickets WHERE event_id = $1', [eventId]);
  return { available: stats.available, occupied: stats.occupied, capacity: stats.capacity, tickets: Number(rows[0].n) };
}

// Todas as chamadas são criadas antes de qualquer uma começar: a barreira as libera juntas.
async function fire(pool: pg.Pool, eventId: string, count: number, cardNumber: string): Promise<PurchaseResult[]> {
  let release!: () => void;
  const barrier = new Promise<void>((resolve) => (release = resolve));
  const calls = Array.from({ length: count }, async (_, i) => {
    await barrier;
    return purchaseTicket(
      { eventId, channel: 'partner', buyerEmail: `burst${i}@example.com`, userId: null, cardNumber },
      { pool },
    );
  });
  release();
  return Promise.all(calls);
}

async function roundEventId(opts: BurstOptions, runId: string, round: number): Promise<string> {
  if (opts.eventId !== undefined) return opts.eventId;
  const event = await insertToolEvent({
    capacity: opts.capacity,
    priceCents: 1000,
    status: 'published',
    organizerEmail: 'org.a@catraca.dev',
    name: `burst-${runId}-${round}`,
  });
  return event.id;
}

async function runRound(pool: pg.Pool, opts: BurstOptions, runId: string, round: number): Promise<RoundLine> {
  const eventId = await roundEventId(opts, runId, round);
  const before = await snapshot(eventId);
  const distinctBackends = await prewarm(pool, opts.count);
  const results = await fire(pool, eventId, opts.count, opts.card);
  const after = await snapshot(eventId);
  const ok = results.filter((r) => r.ok).length;
  const soldOut = results.filter((r) => !r.ok && r.error === 'sold_out').length;
  const created = after.tickets - before.tickets; // igual a `tickets` em evento novo; desconta os pré-existentes
  const exact = ok === before.available && soldOut === opts.count - ok && created === ok && after.occupied <= after.capacity;
  return {
    round, eventId, ok, sold_out: soldOut, other: opts.count - ok - soldOut,
    tickets: after.tickets, occupied: after.occupied, distinctBackends, exact,
  };
}

function parseOptions(args: string[]): BurstOptions {
  const { values } = parseArgs({
    args,
    options: {
      rounds: { type: 'string' },
      count: { type: 'string' },
      capacity: { type: 'string' },
      card: { type: 'string' },
      event: { type: 'string' },
    },
  });
  const rounds = parseIntArg('rounds', values.rounds, 1);
  const count = parseIntArg('count', values.count, 30);
  if (count > MAX_COUNT) throw new ToolArgumentError(`--count precisa ser <= ${MAX_COUNT}`);
  if (values.event !== undefined && rounds !== 1) throw new ToolArgumentError('--event só vale com --rounds 1');
  return { rounds, count, capacity: parseIntArg('capacity', values.capacity, 5), card: values.card ?? DEFAULT_CARD, eventId: values.event };
}

export async function main(args: string[]): Promise<ToolLines> {
  const opts = parseOptions(args);
  const runId = newRunId();
  const pool = createPool({ max: opts.count });
  const lines: RoundLine[] = [];
  try {
    for (let round = 1; round <= opts.rounds; round += 1) lines.push(await runRound(pool, opts, runId, round));
  } finally {
    await pool.end();
  }
  const exact = lines.filter((line) => line.exact).length;
  const allExact = exact === opts.rounds;
  return { lines: [...lines, { runId, rounds: opts.rounds, exact, allExact }], exitCode: allExact ? 0 : 1 };
}

if (isEntryPoint(import.meta.url)) void runLinesTool(main);
