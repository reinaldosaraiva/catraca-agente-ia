import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import { getPool } from '../../src/db.js';
import type { SessionUser } from '../../src/domain.js';
import { toLocalInputValue } from '../../src/format.js';
import { buildTestApp, form, loginAs } from '../helpers/app.js';
import { createUser, DEFAULT_TEST_PASSWORD } from '../helpers/factories.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export function futureInput(days = 30): string {
  return toLocalInputValue(new Date(Date.now() + days * DAY_MS));
}

export function pastInput(): string {
  return toLocalInputValue(new Date(Date.now() - DAY_MS));
}

export function eventFields(patch: Record<string, string> = {}): Record<string, string> {
  return { name: 'Show F02', startsAt: futureInput(), venue: 'Bar', capacity: '2', price: '100,00', ...patch };
}

export interface Organizer {
  user: SessionUser;
  sid: string;
}

export async function newOrganizer(app: FastifyInstance): Promise<Organizer> {
  const user = await createUser({ role: 'organizer' });
  return { user, sid: await loginAs(app, user.email, DEFAULT_TEST_PASSWORD) };
}

export function post(
  app: FastifyInstance,
  url: string,
  sid: string | undefined,
  fields: Record<string, string> = {},
): Promise<LightMyRequestResponse> {
  return app.inject({ method: 'POST', url, cookies: sid ? { sid } : {}, ...form(fields) });
}

export function get(app: FastifyInstance, url: string, sid?: string): Promise<LightMyRequestResponse> {
  return app.inject({ method: 'GET', url, cookies: sid ? { sid } : {} });
}

export async function eventColumn(eventId: string, column: 'status' | 'name' | 'capacity' | 'price_cents' | 'starts_at'): Promise<unknown> {
  const { rows } = await getPool().query(`SELECT ${column} AS value FROM events WHERE id = $1`, [eventId]);
  return rows[0]?.value;
}

export function countMatches(html: string, needle: string): number {
  return html.split(needle).length - 1;
}

export { buildTestApp };
