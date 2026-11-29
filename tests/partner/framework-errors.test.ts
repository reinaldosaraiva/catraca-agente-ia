import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { needsSession } from '../../src/auth.js';
import { closePool } from '../../src/db.js';
import { buildTestApp } from '../helpers/app.js';
import { HAS_DATABASE } from '../helpers/f03.js';
import { KEY } from './helpers.js';

describe('needsSession', () => {
  it('pula healthz e a API de parceiros; carrega no resto', () => {
    expect(needsSession('/healthz', '/healthz')).toBe(false);
    expect(needsSession('/api/partner/events', '/api/partner/events')).toBe(false);
    expect(needsSession('/api/partner/nada', undefined)).toBe(false);
    expect(needsSession('/org/events', '/org/events')).toBe(true);
    expect(needsSession('/', '/')).toBe(true);
    expect(needsSession('/api/partnerx', undefined)).toBe(true);
    expect(needsSession('/api/%70artner/events', '/api/partner/events')).toBe(false);
  });
});

describe.skipIf(!HAS_DATABASE)('URL com %XX inválido', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildTestApp();
  });

  afterAll(async () => {
    await app.close();
    await closePool();
  });

  it('sob /api/partner: 401 sem chave e 404 not_found com chave', async () => {
    const noKey = await app.inject({ method: 'GET', url: '/api/partner/events%E0' });
    expect([noKey.statusCode, noKey.json()]).toEqual([401, { error: 'unauthorized' }]);
    const withKey = await app.inject({ method: 'GET', url: '/api/partner/events%E0', headers: { 'x-api-key': KEY } });
    expect([withKey.statusCode, withKey.json()]).toEqual([404, { error: 'not_found' }]);
  });

  it('fora da API: 400 em HTML com data-error', async () => {
    const res = await app.inject({ method: 'GET', url: '/events/%E0' });
    expect(res.statusCode).toBe(400);
    expect(res.body).toContain('<p class="error" data-error>Requisição inválida.</p>');
  });
});
