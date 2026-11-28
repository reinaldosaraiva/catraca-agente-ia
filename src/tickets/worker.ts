import type pg from 'pg';
import { getPool } from '../db.js';
import type { GatewayOutcome, TicketStatus } from '../domain.js';
import type { RunningJob } from '../jobs.js';

export const GATEWAY_WORKER_INTERVAL_MS = 250;
const DEFAULT_BATCH_LIMIT = 500;

const SELECT_DUE_SQL = `SELECT id, gateway_outcome FROM tickets
  WHERE status = 'pending' AND gateway_respond_at <= clock_timestamp()
  ORDER BY gateway_respond_at LIMIT $1`;

// D8: o WHERE condicional impede que uma resposta tardia sobrescreva cancelled/refunded (R11).
const RESOLVE_SQL = `UPDATE tickets SET status = $2, resolved_at = clock_timestamp()
  WHERE id = $1 AND status = 'pending'`;

function resolvedStatus(outcome: GatewayOutcome): TicketStatus {
  return outcome === 'approved' ? 'confirmed' : 'declined';
}

export async function processDueTickets(opts: { pool?: pg.Pool; limit?: number } = {}): Promise<number> {
  const pool = opts.pool ?? getPool();
  const { rows } = await pool.query(SELECT_DUE_SQL, [opts.limit ?? DEFAULT_BATCH_LIMIT]);
  let resolved = 0;
  for (const row of rows) {
    const result = await pool.query(RESOLVE_SQL, [row.id, resolvedStatus(row.gateway_outcome as GatewayOutcome)]);
    resolved += result.rowCount ?? 0;
  }
  return resolved;
}

// setTimeout encadeado: o próximo ciclo só é agendado depois que o anterior termina (sem sobreposição).
export function startGatewayWorker(
  opts: { intervalMs?: number; pool?: pg.Pool; onError?: (err: unknown) => void } = {},
): RunningJob {
  const intervalMs = opts.intervalMs ?? GATEWAY_WORKER_INTERVAL_MS;
  const onError = opts.onError ?? ((err: unknown) => console.error('gateway-worker: ciclo falhou', err));
  let stopped = false;
  let timer: NodeJS.Timeout | undefined;
  let inFlight: Promise<void> = Promise.resolve();

  const tick = async (): Promise<void> => {
    try {
      await processDueTickets({ pool: opts.pool });
    } catch (err) {
      onError(err);
    }
    if (!stopped) timer = setTimeout(run, intervalMs);
  };
  const run = (): void => {
    inFlight = tick();
  };

  timer = setTimeout(run, 0);
  return {
    async stop(): Promise<void> {
      stopped = true;
      clearTimeout(timer);
      await inFlight;
    },
  };
}
