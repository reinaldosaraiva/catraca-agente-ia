import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closePool } from '../../src/db.js';
import { isPartnerPath, isValidPartnerKey } from '../../src/partner/auth.js';
import { buildTestApp } from '../helpers/app.js';
import { HAS_DATABASE, countTickets, makeEvent } from '../helpers/f03.js';
import { api, KEY, purchaseBody } from './helpers.js';

describe('funções puras de autenticação', () => {
  it('reconhece o prefixo, inclusive codificado ou pela rota casada', () => {
    expect(isPartnerPath('/api/partner')).toBe(true);
    expect(isPartnerPath('/api/partner/events?x=1')).toBe(true);
    expect(isPartnerPath('/api/%70artner/events')).toBe(true);
    expect(isPartnerPath('/x', '/api/partner/events')).toBe(true);
    expect(isPartnerPath('/api/partnerx')).toBe(false);
    expect(isPartnerPath('/events/evt_1')).toBe(false);
  });

  it('compara a chave só quando o comprimento bate', () => {
    expect(isValidPartnerKey(KEY, KEY)).toBe(true);
    expect(isValidPartnerKey(`${KEY}x`, KEY)).toBe(false);
    expect(isValidPartnerKey('', KEY)).toBe(false);
    expect(isValidPartnerKey(undefined, KEY)).toBe(false);
    expect(isValidPartnerKey([KEY, KEY], KEY)).toBe(false);
  });
});

describe.skipIf(!HAS_DATABASE)('401 antes de tudo (spec F05 §6.1)', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildTestApp();
  });

  afterAll(async () => {
    await app.close();
    await closePool();
  });

  it('sem cabeçalho, chave errada e chave vazia nas três rotas', async () => {
    const event = await makeEvent({ capacity: 3 });
    const calls = [
      ['GET', '/api/partner/events'],
      ['POST', `/api/partner/events/${event.id}/purchases`],
      ['GET', '/api/partner/tickets/tkt_inexist'],
    ] as const;
    for (const [method, url] of calls) {
      for (const key of [null, 'chave-errada', '']) {
        const res = await api(app, method, url, { key, body: method === 'POST' ? purchaseBody() : undefined });
        expect([res.statusCode, res.json()]).toEqual([401, { error: 'unauthorized' }]);
      }
    }
    expect(await countTickets(event.id)).toBe(0);
  });

  it('rota inexistente sem chave dá 401; com chave dá 404 not_found', async () => {
    expect((await api(app, 'GET', '/api/partner/nada', { key: null })).statusCode).toBe(401);
    expect((await api(app, 'DELETE', '/api/partner/events', { key: null })).statusCode).toBe(401);
    expect((await api(app, 'GET', '/api/%70artner/events', { key: null })).statusCode).toBe(401);
    const res = await api(app, 'GET', '/api/partner/nada');
    expect([res.statusCode, res.json()]).toEqual([404, { error: 'not_found' }]);
  });

  it('JSON malformado sem chave dá 401, não 422', async () => {
    const res = await api(app, 'POST', '/api/partner/events/evt_x/purchases', { key: null, body: '{malformado' });
    expect(res.statusCode).toBe(401);
  });

  it('nome do cabeçalho sem distinção de maiúsculas', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/partner/events', headers: { 'X-API-KEY': KEY } });
    expect(res.statusCode).toBe(200);
  });
});

describe.skipIf(!HAS_DATABASE)('X04: chave vem da configuração', () => {
  it('com PARTNER_API_KEY trocada, recusa a padrão e aceita a nova', async () => {
    const original = process.env.PARTNER_API_KEY;
    process.env.PARTNER_API_KEY = 'chave-trocada-x04';
    try {
      const app = await buildTestApp();
      try {
        expect((await api(app, 'GET', '/api/partner/events')).statusCode).toBe(401);
        expect((await api(app, 'GET', '/api/partner/events', { key: 'chave-trocada-x04' })).statusCode).toBe(200);
      } finally {
        await app.close();
      }
    } finally {
      if (original === undefined) delete process.env.PARTNER_API_KEY;
      else process.env.PARTNER_API_KEY = original;
      await closePool();
    }
  });
});
