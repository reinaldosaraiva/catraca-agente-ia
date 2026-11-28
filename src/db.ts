import pg from 'pg';
import { loadConfig } from './config.js';
import type { EventRow, EventStats, EventStatus, TicketRow } from './domain.js';

export type Queryable = pg.Pool | pg.PoolClient;

const DEFAULT_POOL_MAX = 10;

let sharedPool: pg.Pool | null = null;

export function createPool(opts: { connectionString?: string; max?: number } = {}): pg.Pool {
  const connectionString = opts.connectionString ?? loadConfig().databaseUrl;
  return new pg.Pool({ connectionString, max: opts.max ?? DEFAULT_POOL_MAX });
}

export function getPool(): pg.Pool {
  sharedPool ??= createPool();
  return sharedPool;
}

export async function closePool(): Promise<void> {
  const pool = sharedPool;
  sharedPool = null;
  if (pool) await pool.end();
}

export async function withTx<T>(fn: (tx: pg.PoolClient) => Promise<T>, pool: pg.Pool = getPool()): Promise<T> {
  const client = await pool.connect();
  let discardClient = false;
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Falha no ROLLBACK: a conexão está em estado incerto, então é descartada; o erro original prevalece.
      discardClient = true;
    }
    throw error;
  } finally {
    client.release(discardClient);
  }
}

export async function lockEvent(tx: pg.PoolClient, eventId: string): Promise<EventRow | null> {
  const { rows } = await tx.query('SELECT * FROM events WHERE id = $1 FOR UPDATE', [eventId]);
  return rows[0] ? mapEventRow(rows[0]) : null;
}

export async function getEventStats(q: Queryable, eventId: string): Promise<EventStats | null> {
  const { rows } = await q.query('SELECT * FROM event_stats WHERE event_id = $1', [eventId]);
  return rows[0] ? mapEventStatsRow(rows[0]) : null;
}

function nullableDate(value: unknown): Date | null {
  return value === null || value === undefined ? null : (value as Date);
}

export function mapEventRow(row: Record<string, unknown>): EventRow {
  return {
    id: row.id as string,
    organizerId: row.organizer_id as string,
    name: row.name as string,
    venue: row.venue as string,
    startsAt: row.starts_at as Date,
    capacity: Number(row.capacity),
    priceCents: Number(row.price_cents),
    status: row.status as EventStatus,
    createdAt: row.created_at as Date,
    updatedAt: row.updated_at as Date,
    publishedAt: nullableDate(row.published_at),
    cancelledAt: nullableDate(row.cancelled_at),
  };
}

export function mapTicketRow(row: Record<string, unknown>): TicketRow {
  return {
    id: row.id as string,
    code: row.code as string,
    eventId: row.event_id as string,
    userId: (row.user_id as string | null) ?? null,
    buyerEmail: row.buyer_email as string,
    channel: row.channel as TicketRow['channel'],
    priceCents: Number(row.price_cents),
    status: row.status as TicketRow['status'],
    checkedInAt: nullableDate(row.checked_in_at),
    cardLast4: row.card_last4 as string,
    gatewayOutcome: row.gateway_outcome as TicketRow['gatewayOutcome'],
    gatewayRespondAt: row.gateway_respond_at as Date,
    resolvedAt: nullableDate(row.resolved_at),
    createdAt: row.created_at as Date,
  };
}

function mapEventStatsRow(row: Record<string, unknown>): EventStats {
  return {
    eventId: row.event_id as string,
    capacity: Number(row.capacity),
    eventStatus: row.event_status as EventStatus,
    pending: Number(row.pending),
    confirmed: Number(row.confirmed),
    declined: Number(row.declined),
    cancelled: Number(row.cancelled),
    refunded: Number(row.refunded),
    checkins: Number(row.checkins),
    occupied: Number(row.occupied),
    available: Number(row.available),
    revenueCents: Number(row.revenue_cents),
  };
}
