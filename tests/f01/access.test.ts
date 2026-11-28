import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closePool } from '../../src/db.js';
import { buildTestApp, loginAs } from '../helpers/app.js';

let app: FastifyInstance;

beforeAll(async () => {
  app = await buildTestApp();
});

afterAll(async () => {
  await app.close();
  await closePool();
});

describe('/org/events (R13)', () => {
  it('visitante recebe 303 para /login', async () => {
    const res = await app.inject({ method: 'GET', url: '/org/events' });
    expect(res.statusCode).toBe(303);
    expect(res.headers.location).toBe('/login');
  });

  it('participante recebe 403 com Acesso restrito', async () => {
    const sid = await loginAs(app, 'participante@catraca.dev', 'catraca123');
    const res = await app.inject({ method: 'GET', url: '/org/events', cookies: { sid } });
    expect(res.statusCode).toBe(403);
    expect(res.body).toContain('<p class="error" data-error>Acesso restrito.</p>');
  });

  it('organizador recebe 200', async () => {
    const sid = await loginAs(app, 'org.a@catraca.dev', 'catraca123');
    const res = await app.inject({ method: 'GET', url: '/org/events', cookies: { sid } });
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('Área do organizador');
  });
});

describe('rotas base', () => {
  it('GET / responde 200', async () => {
    expect((await app.inject({ method: 'GET', url: '/' })).statusCode).toBe(200);
  });

  it('GET /healthz responde {"ok":true}', async () => {
    const res = await app.inject({ method: 'GET', url: '/healthz' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ ok: true });
  });

  it('rota desconhecida responde 404', async () => {
    const res = await app.inject({ method: 'GET', url: '/nao-existe' });
    expect(res.statusCode).toBe(404);
    expect(res.body).toContain('Página não encontrada.');
  });
});
