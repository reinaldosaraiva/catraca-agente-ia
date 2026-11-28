import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import { getPool } from '../../src/db.js';
import type { SessionUser } from '../../src/domain.js';
import { toLocalInputValue } from '../../src/format.js';
import { form, loginAs } from '../helpers/app.js';
import { createUser, DEFAULT_TEST_PASSWORD } from '../helpers/factories.js';

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export interface Organizer {
  user: SessionUser;
  sid: string;
}

export function futureInput(days = 30): string {
  return toLocalInputValue(new Date(Date.now() + days * ONE_DAY_MS));
}

export function pastInput(): string {
  return toLocalInputValue(new Date(Date.now() - ONE_DAY_MS));
}

export function eventFields(overrides: Record<string, string> = {}): Record<string, string> {
  return { name: 'Show F02', startsAt: futureInput(), venue: 'Bar', capacity: '2', price: '100,00', ...overrides };
}

export async function newOrganizer(app: FastifyInstance): Promise<Organizer> {
  const user = await createUser({ role: 'organizer' });
  return { user, sid: await loginAs(app, user.email, DEFAULT_TEST_PASSWORD) };
}

export async function postForm(
  app: FastifyInstance,
  sid: string | undefined,
  url: string,
  fields: Record<string, string> = {},
): Promise<LightMyRequestResponse> {
  return app.inject({ method: 'POST', url, cookies: sid ? { sid } : {}, ...form(fields) });
}

export async function getPage(app: FastifyInstance, sid: string | undefined, url: string): Promise<LightMyRequestResponse> {
  return app.inject({ method: 'GET', url, cookies: sid ? { sid } : {} });
}

export async function eventColumns(eventId: string): Promise<Record<string, unknown> | undefined> {
  const { rows } = await getPool().query('SELECT * FROM events WHERE id = $1', [eventId]);
  return rows[0];
}

export async function countEventsNamed(name: string): Promise<number> {
  const { rows } = await getPool().query('SELECT count(*)::int AS n FROM events WHERE name = $1', [name]);
  return rows[0].n as number;
}
