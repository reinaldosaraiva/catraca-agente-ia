import type pg from 'pg';
import { describe, expect, it, vi } from 'vitest';
import { withTx } from '../../src/db.js';

// Testes de withTx sem Postgres: pool e client falsos.
function fakePool(opts: { failRollback: boolean }) {
  const release = vi.fn();
  const query = vi.fn(async (sql: string) => {
    if (sql === 'ROLLBACK' && opts.failRollback) throw new Error('conexão perdida');
    return { rows: [], rowCount: 0 };
  });
  const client = { query, release };
  const pool = { connect: vi.fn(async () => client) } as unknown as pg.Pool;
  return { pool, query, release };
}

describe('withTx com client falso', () => {
  it('faz rollback e devolve o client ao pool quando a função lança', async () => {
    const { pool, query, release } = fakePool({ failRollback: false });
    await expect(withTx(async () => Promise.reject(new Error('boom')), pool)).rejects.toThrow('boom');
    expect(query.mock.calls.map((c) => c[0])).toEqual(['BEGIN', 'ROLLBACK']);
    expect(release).toHaveBeenCalledTimes(1);
    expect(release.mock.calls[0]?.[0]).toBeFalsy();
  });

  it('preserva o erro original e descarta o client quando o ROLLBACK falha', async () => {
    const { pool, release } = fakePool({ failRollback: true });
    await expect(withTx(async () => Promise.reject(new Error('boom')), pool)).rejects.toThrow('boom');
    expect(release).toHaveBeenCalledTimes(1);
    expect(release).toHaveBeenCalledWith(true);
  });
});
