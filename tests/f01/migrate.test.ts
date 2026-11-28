import { afterAll, describe, expect, it } from 'vitest';
import { closePool, getPool } from '../../src/db.js';
import { runMigrations } from '../../src/migrate.js';

afterAll(closePool);

describe('runMigrations', () => {
  it('é idempotente: depois do globalSetup não aplica nada', async () => {
    expect(await runMigrations(getPool())).toEqual([]);
    expect(await runMigrations(getPool())).toEqual([]);
  });

  it('registra 001_schema.sql em schema_migrations', async () => {
    const { rows } = await getPool().query('SELECT version FROM schema_migrations ORDER BY version');
    expect(rows.map((r) => r.version)).toContain('001_schema.sql');
  });

  it('cria as 4 tabelas do produto e a view event_stats', async () => {
    const tables = await getPool().query(
      `SELECT table_name FROM information_schema.tables
        WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name`,
    );
    expect(tables.rows.map((r) => r.table_name)).toEqual([
      'events',
      'schema_migrations',
      'sessions',
      'tickets',
      'users',
    ]);
    const views = await getPool().query(
      "SELECT table_name FROM information_schema.views WHERE table_schema = 'public'",
    );
    expect(views.rows.map((r) => r.table_name)).toEqual(['event_stats']);
  });
});
