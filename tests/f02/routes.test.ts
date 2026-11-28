import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closePool } from '../../src/db.js';
import { buildTestApp, loginAs } from '../helpers/app.js';
import { createEvent } from '../helpers/factories.js';
import {
  countEventsNamed,
  eventColumns,
  eventFields,
  futureInput,
  getPage,
  newOrganizer,
  pastInput,
  postForm,
  type Organizer,
} from './helpers.js';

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

function idFromLocation(location: unknown): string {
  const match = /^\/org\/events\/(evt_[a-z0-9]{8})$/.exec(String(location));
  if (!match?.[1]) throw new Error(`Location inesperado: ${String(location)}`);
  return match[1];
}

describe('X01: acesso à criação', () => {
  it('visitante em GET /org/events/new recebe 303 /login', async () => {
    const res = await getPage(app, undefined, '/org/events/new');
    expect([res.statusCode, res.headers.location]).toEqual([303, '/login']);
  });

  it('visitante em POST /org/events/new recebe 303 /login e nada é criado', async () => {
    const name = `Anon ${Date.now()}`;
    const res = await postForm(app, undefined, '/org/events/new', eventFields({ name }));
    expect([res.statusCode, res.headers.location]).toEqual([303, '/login']);
    expect(await countEventsNamed(name)).toBe(0);
  });

  it('participante recebe 403', async () => {
    const sid = await loginAs(app, 'participante@catraca.dev', 'catraca123');
    expect((await getPage(app, sid, '/org/events/new')).statusCode).toBe(403);
  });

  it('organizador da seed vê o formulário vazio', async () => {
    const sid = await loginAs(app, 'org.a@catraca.dev', 'catraca123');
    const res = await getPage(app, sid, '/org/events/new');
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('action="/org/events/new"');
  });
});

describe('criação', () => {
  it('cria rascunho e redireciona para a gestão', async () => {
    const res = await postForm(app, org.sid, '/org/events/new', eventFields());
    expect(res.statusCode).toBe(303);
    const row = await eventColumns(idFromLocation(res.headers.location));
    expect(row).toMatchObject({ status: 'draft', capacity: 2, price_cents: 10000, organizer_id: org.user.id });
  });

  it('entrada inválida responde 422 com data-error e não insere linha', async () => {
    const name = `Inv ${Date.now()}`;
    const res = await postForm(app, org.sid, '/org/events/new', eventFields({ name, capacity: '0' }));
    expect(res.statusCode).toBe(422);
    expect(res.body).toContain('<p class="error" data-error>A lotação precisa ser um número inteiro');
    expect(res.body).toContain(`value="${name}"`);
    expect(await countEventsNamed(name)).toBe(0);
  });
});

describe('edição e publicação', () => {
  it('edição com data passada responde 422 sem mudar starts_at', async () => {
    const event = await createEvent({ organizerId: org.user.id });
    const res = await postForm(app, org.sid, `/org/events/${event.id}/edit`, eventFields({ startsAt: pastInput() }));
    expect(res.statusCode).toBe(422);
    expect(res.body).toContain('A data de início precisa estar no futuro.');
    expect((await eventColumns(event.id))?.starts_at).toEqual(event.startsAt);
  });

  it('edição válida redireciona e grava', async () => {
    const event = await createEvent({ organizerId: org.user.id });
    const fields = eventFields({ name: 'Editado', startsAt: futureInput(10) });
    const res = await postForm(app, org.sid, `/org/events/${event.id}/edit`, fields);
    expect([res.statusCode, res.headers.location]).toEqual([303, `/org/events/${event.id}`]);
    expect((await eventColumns(event.id))?.name).toBe('Editado');
  });

  it('publicar responde 303 e publicar de novo 409', async () => {
    const event = await createEvent({ organizerId: org.user.id });
    const first = await postForm(app, org.sid, `/org/events/${event.id}/publish`);
    expect(first.statusCode).toBe(303);
    expect((await eventColumns(event.id))?.status).toBe('published');
    const second = await postForm(app, org.sid, `/org/events/${event.id}/publish`);
    expect(second.statusCode).toBe(409);
    expect(second.body).toContain('<p class="error" data-error>Só rascunho pode ser publicado.</p>');
  });
});

describe('páginas', () => {
  it('lista do organizador mostra o evento com marcador', async () => {
    const event = await createEvent({ organizerId: org.user.id, name: 'Na lista' });
    const res = await getPage(app, org.sid, '/org/events');
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain(`<li data-event-id="${event.id}">`);
  });

  it('gestão de rascunho tem marcadores e nome escapado', async () => {
    const event = await createEvent({ organizerId: org.user.id, name: '<b>Show</b>' });
    const res = await getPage(app, org.sid, `/org/events/${event.id}`);
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('<h1 data-event-name>&lt;b&gt;Show&lt;/b&gt;</h1>');
    expect(res.body).toContain('data-event-status="draft"');
    expect(res.body).toContain(`action="/org/events/${event.id}/edit" data-form="edit"`);
    expect(res.body).toContain(`action="/org/events/${event.id}/publish" data-form="publish"`);
  });

  it('evento inexistente responde 404', async () => {
    const res = await getPage(app, org.sid, '/org/events/evt_zzzzzzzz');
    expect(res.statusCode).toBe(404);
    expect(res.body).toContain('Evento não encontrado.');
  });
});
