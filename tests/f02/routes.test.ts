import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closePool, getPool } from '../../src/db.js';
import { EVENT_INPUT_MESSAGES } from '../../src/events/validation.js';
import { loginAs } from '../helpers/app.js';
import { buildTestApp, countMatches, eventColumn, eventFields, get, newOrganizer, pastInput, post, type Organizer } from './helpers.js';

let app: FastifyInstance;
let org: Organizer;

beforeAll(async () => {
  app = await buildTestApp();
  org = await newOrganizer(app);
});

afterAll(async () => {
  await app.close();
  await closePool();
});

async function countByName(name: string): Promise<number> {
  const { rows } = await getPool().query('SELECT count(*)::int AS n FROM events WHERE name = $1', [name]);
  return rows[0].n;
}

async function createDraft(name: string): Promise<string> {
  const res = await post(app, '/org/events/new', org.sid, eventFields({ name }));
  expect(res.statusCode).toBe(303);
  const match = /^\/org\/events\/(evt_[a-z0-9]{8})$/.exec(String(res.headers.location));
  expect(match).not.toBeNull();
  return match![1]!;
}

describe('X01: sessão e papel', () => {
  it('visitante em GET e POST /org/events/new vai a /login sem criar', async () => {
    const name = `Anon ${Date.now()}`;
    for (const res of [await get(app, '/org/events/new'), await post(app, '/org/events/new', undefined, eventFields({ name }))]) {
      expect(res.statusCode).toBe(303);
      expect(res.headers.location).toBe('/login');
    }
    expect(await countByName(name)).toBe(0);
  });

  it('participante recebe 403', async () => {
    const sid = await loginAs(app, 'participante@catraca.dev', 'catraca123');
    expect((await get(app, '/org/events/new', sid)).statusCode).toBe(403);
  });

  it('organizador recebe formulário vazio', async () => {
    const res = await get(app, '/org/events/new', org.sid);
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('action="/org/events/new"');
  });
});

describe('criação', () => {
  it('cria rascunho do organizador logado e redireciona para a gestão', async () => {
    const id = await createDraft(`Novo ${Date.now()}`);
    const { rows } = await getPool().query('SELECT status, organizer_id, price_cents FROM events WHERE id = $1', [id]);
    expect(rows[0]).toEqual({ status: 'draft', organizer_id: org.user.id, price_cents: 10000 });
  });

  it('inválido: 422, um data-error por campo, valores digitados e nada inserido', async () => {
    const name = `Inv <b> ${Date.now()}`;
    const res = await post(app, '/org/events/new', org.sid, eventFields({ name, capacity: '0', price: 'abc' }));
    expect(res.statusCode).toBe(422);
    expect(countMatches(res.body, 'data-error')).toBe(2);
    expect(res.body).toContain(`value="${name.replace('<', '&lt;').replace('>', '&gt;')}"`);
    expect(await countByName(name)).toBe(0);
  });

  it('data passada: 422 com mensagem e nada inserido', async () => {
    const name = `Passado ${Date.now()}`;
    const res = await post(app, '/org/events/new', org.sid, eventFields({ name, startsAt: pastInput() }));
    expect(res.statusCode).toBe(422);
    expect(res.body).toContain(EVENT_INPUT_MESSAGES.startsAtPast);
    expect(await countByName(name)).toBe(0);
  });

  it('campo acima do limite é recusado com 422, sem ser descartado em silêncio', async () => {
    const name = `Grande ${Date.now()}`;
    const res = await post(app, '/org/events/new', org.sid, eventFields({ name, venue: 'x'.repeat(2000) }));
    expect(res.statusCode).toBe(422);
    expect(res.body).toContain('data-error');
    expect(await countByName(name)).toBe(0);
  });
});

describe('gestão, edição e publicação', () => {
  it('página de gestão traz os marcadores com valores escapados', async () => {
    const id = await createDraft(`<i>Gestão</i> ${Date.now()}`);
    const res = await get(app, `/org/events/${id}`, org.sid);
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('<h1 data-event-name>&lt;i&gt;Gestão&lt;/i&gt;');
    expect(res.body).toContain('data-event-status="draft"');
    expect(res.body).toContain(`action="/org/events/${id}/edit" data-form="edit"`);
    expect(res.body).toContain(`action="/org/events/${id}/publish" data-form="publish"`);
    expect(res.body).toContain('value="100,00"');
  });

  it('edição com data passada: 422 sem mudar starts_at', async () => {
    const id = await createDraft(`Edit ${Date.now()}`);
    const before = await eventColumn(id, 'starts_at');
    const res = await post(app, `/org/events/${id}/edit`, org.sid, eventFields({ startsAt: pastInput() }));
    expect(res.statusCode).toBe(422);
    expect(res.body).toContain(EVENT_INPUT_MESSAGES.startsAtPast);
    expect(await eventColumn(id, 'starts_at')).toEqual(before);
  });

  it('edição válida: 303 e campos atualizados', async () => {
    const id = await createDraft(`Edit ok ${Date.now()}`);
    const res = await post(app, `/org/events/${id}/edit`, org.sid, eventFields({ name: 'Editado', price: '150' }));
    expect(res.statusCode).toBe(303);
    expect(res.headers.location).toBe(`/org/events/${id}`);
    expect(await eventColumn(id, 'name')).toBe('Editado');
    expect(await eventColumn(id, 'price_cents')).toBe(15000);
  });

  it('publicar: 303 e published; publicar de novo: 409 com data-error', async () => {
    const id = await createDraft(`Pub ${Date.now()}`);
    const first = await post(app, `/org/events/${id}/publish`, org.sid);
    expect(first.statusCode).toBe(303);
    expect(await eventColumn(id, 'status')).toBe('published');
    const second = await post(app, `/org/events/${id}/publish`, org.sid);
    expect(second.statusCode).toBe(409);
    expect(second.body).toContain('Só rascunho pode ser publicado.');
    expect(second.body).not.toContain('data-form="publish"');
  });

  it('lista do organizador mostra o evento com link de gestão', async () => {
    const id = await createDraft(`Lista ${Date.now()}`);
    const res = await get(app, '/org/events', org.sid);
    expect(res.body).toContain(`<li data-event-id="${id}"><a href="/org/events/${id}">`);
    expect(res.body).toContain('href="/org/events/new"');
  });
});
