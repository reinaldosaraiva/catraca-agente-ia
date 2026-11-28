import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { SESSION_COOKIE } from '../../src/auth.js';
import { closePool, getPool } from '../../src/db.js';
import { buildTestApp } from '../helpers/app.js';

// Simula o banco fora do ar sem depender de Postgres: toda consulta do pool falha.
process.env.DATABASE_URL ??= 'postgres://catraca@127.0.0.1:1/catraca';

let app: FastifyInstance;

beforeAll(async () => {
  app = await buildTestApp();
  vi.spyOn(getPool(), 'query').mockRejectedValue(new Error('banco fora do ar'));
});

afterAll(async () => {
  vi.restoreAllMocks();
  await app.close();
  await closePool();
});

describe('GET /healthz com o banco fora do ar', () => {
  it('responde 503 mesmo com cookie de sessão', async () => {
    const res = await app.inject({ method: 'GET', url: '/healthz', cookies: { [SESSION_COOKIE]: 'sessao-qualquer' } });
    expect(res.statusCode).toBe(503);
    expect(res.json()).toEqual({ ok: false });
  });
});
