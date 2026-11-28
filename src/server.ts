import { setTimeout as sleep } from 'node:timers/promises';
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { closePool, getPool } from './db.js';
import { backgroundJobs, type RunningJob } from './jobs.js';
import { runMigrations } from './migrate.js';
import { runSeed } from './seed.js';

const DB_WAIT_ATTEMPTS = 60;
const DB_WAIT_INTERVAL_MS = 1000;

async function waitForDatabase(pool: pg.Pool): Promise<void> {
  for (let attempt = 1; attempt <= DB_WAIT_ATTEMPTS; attempt += 1) {
    try {
      await pool.query('SELECT 1');
      return;
    } catch (error) {
      if (attempt === DB_WAIT_ATTEMPTS) throw error;
      console.error(`banco indisponível (tentativa ${attempt}/${DB_WAIT_ATTEMPTS})`);
      await sleep(DB_WAIT_INTERVAL_MS);
    }
  }
}

async function main(): Promise<void> {
  const config = loadConfig();
  const pool = getPool();
  await waitForDatabase(pool);
  await runMigrations(pool);
  await runSeed(pool);
  const app = await buildApp();
  await app.listen({ host: '0.0.0.0', port: config.port });
  const running: RunningJob[] = backgroundJobs.map((job) => job.start());
  installShutdown(app, running);
}

function installShutdown(app: FastifyInstance, running: RunningJob[]): void {
  let stopping = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (stopping) return;
    stopping = true;
    app.log.info(`recebido ${signal}, encerrando`);
    await Promise.allSettled(running.map((job) => job.stop()));
    await app.close();
    await closePool();
    process.exit(0);
  };
  process.once('SIGTERM', () => void shutdown('SIGTERM'));
  process.once('SIGINT', () => void shutdown('SIGINT'));
}

main().catch(async (error: unknown) => {
  console.error('falha na partida:', error instanceof Error ? error.message : error);
  try {
    await closePool();
  } catch (closeError) {
    console.error('falha ao fechar o pool:', closeError instanceof Error ? closeError.message : closeError);
  }
  process.exit(1);
});
