import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closePool, getPool } from '../../src/db.js';
import { buildTestApp } from '../helpers/app.js';
import { HAS_DATABASE, makeEvent } from '../helpers/f03.js';
import { buyWeb, DECLINE, getPage, newSession, resolveAllDue } from './helpers.js';

function rowFor(html: string, eventName: string): string | undefined {
  return html.split('\n').find((line) => line.includes(`<td data-event>${eventName}</td>`));
}

describe.skipIf(!HAS_DATABASE)('GET /me/tickets (R09, F04-C04, X03)', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildTestApp();
  });

  afterAll(async () => {
    await app.close();
    await closePool();
  });

  it('participante vê evento, rótulo e código só dos próprios ingressos', async () => {
    const name = `Meus ${Date.now()}`;
    const event = await makeEvent({ capacity: 5, name });
    const a = await newSession(app);
    const b = await newSession(app);
    await buyWeb(app, event.id, a.sid);
    const { rows } = await getPool().query('SELECT code FROM tickets WHERE user_id = $1', [a.user.id]);
    const code = rows[0].code as string;
    const pageA = (await getPage(app, '/me/tickets', a.sid)).body;
    expect(rowFor(pageA, name)).toBe(
      `    <tr data-ticket="${code}"><td data-event>${name}</td><td data-status>pendente</td><td data-code>${code}</td></tr>`,
    );
    const pageB = await getPage(app, '/me/tickets', b.sid);
    expect(pageB.statusCode).toBe(200);
    expect(pageB.body).not.toContain(code);
    expect(pageB.body).toContain('<p data-empty>Você ainda não tem ingressos.</p>');
  });

  it('rótulos confirmado e recusado depois do gateway; mais recente primeiro', async () => {
    const name = `Rotulos ${Date.now()}`;
    const event = await makeEvent({ capacity: 5, name });
    const a = await newSession(app);
    await buyWeb(app, event.id, a.sid);
    await new Promise((r) => setTimeout(r, 5));
    await buyWeb(app, event.id, a.sid, DECLINE);
    await resolveAllDue(event.id);
    const lines = (await getPage(app, '/me/tickets', a.sid)).body.split('\n').filter((l) => l.includes('data-ticket='));
    expect(lines.map((l) => /data-status>([^<]*)</.exec(l)?.[1])).toEqual(['recusado', 'confirmado']);
  });

  it('visitante vai ao login e organizador recebe 403', async () => {
    const organizer = await newSession(app, 'organizer');
    const visitor = await getPage(app, '/me/tickets');
    expect([visitor.statusCode, visitor.headers.location]).toEqual([303, '/login']);
    expect((await getPage(app, '/me/tickets', organizer.sid)).statusCode).toBe(403);
  });
});
