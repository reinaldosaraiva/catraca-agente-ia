import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { closePool, getPool } from '../../src/db.js';
import { MAX_EMAIL_LENGTH } from '../../src/format.js';
import { buildTestApp, form } from '../helpers/app.js';

const scryptSpy = vi.hoisted(() => ({ calls: 0 }));

vi.mock('node:crypto', async (importOriginal) => {
  const original = await importOriginal<typeof import('node:crypto')>();
  const scrypt = (...args: Parameters<typeof original.scrypt>) => {
    scryptSpy.calls += 1;
    return (original.scrypt as (...a: unknown[]) => void)(...args);
  };
  return { ...original, default: { ...original, scrypt }, scrypt };
});

// Sem Postgres: qualquer consulta ao pool é registrada e falha.
process.env.DATABASE_URL ??= 'postgres://catraca@127.0.0.1:1/catraca';

const MAX_PASSWORD_LENGTH = 1024;
let app: FastifyInstance;
let querySpy: ReturnType<typeof vi.spyOn>;

beforeAll(async () => {
  app = await buildTestApp();
  querySpy = vi.spyOn(getPool(), 'query').mockRejectedValue(new Error('não deveria consultar o banco'));
});

beforeEach(async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
  querySpy.mockClear();
  scryptSpy.calls = 0;
});

afterAll(async () => {
  vi.restoreAllMocks();
  await app.close();
  await closePool();
});

function login(email: string, password: string) {
  return app.inject({ method: 'POST', url: '/login', ...form({ email, password }) });
}

describe('POST /login com entrada acima do limite', () => {
  it.each([
    ['e-mail longo', `${'a'.repeat(MAX_EMAIL_LENGTH)}@example.com`, 'segredo123'],
    ['senha longa', 'pessoa@example.com', 'x'.repeat(MAX_PASSWORD_LENGTH + 1)],
  ])('rejeita %s com 401 sem consultar o banco nem chamar scrypt', async (_campo, email, password) => {
    const res = await login(email, password);
    expect(res.statusCode).toBe(401);
    expect(res.body).toContain('E-mail ou senha inválidos.');
    expect(querySpy).not.toHaveBeenCalled();
    expect(scryptSpy.calls).toBe(0);
  });
});
