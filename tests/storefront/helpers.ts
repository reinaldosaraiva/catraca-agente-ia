import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import { getPool } from '../../src/db.js';
import type { SessionUser } from '../../src/domain.js';
import { processDueTickets } from '../../src/tickets/worker.js';
import { form, loginAs } from '../helpers/app.js';
import { createUser, DEFAULT_TEST_PASSWORD } from '../helpers/factories.js';
import { makeDue } from '../helpers/f03.js';

export const APPROVE_FAST = '4000000000000001';
export const DECLINE = '4000000000000002';

export interface Session {
  user: SessionUser;
  sid: string;
}

export async function newSession(app: FastifyInstance, role: 'participant' | 'organizer' = 'participant'): Promise<Session> {
  const user = await createUser({ role });
  return { user, sid: await loginAs(app, user.email, DEFAULT_TEST_PASSWORD) };
}

export function getPage(app: FastifyInstance, url: string, sid?: string): Promise<LightMyRequestResponse> {
  return app.inject({ method: 'GET', url, cookies: sid ? { sid } : {} });
}

export function buyWeb(app: FastifyInstance, eventId: string, sid: string | undefined, cardNumber = APPROVE_FAST): Promise<LightMyRequestResponse> {
  return app.inject({ method: 'POST', url: `/events/${eventId}/purchase`, cookies: sid ? { sid } : {}, ...form({ cardNumber }) });
}

export async function resolveAllDue(eventId: string): Promise<void> {
  const { rows } = await getPool().query("SELECT id FROM tickets WHERE event_id = $1 AND status = 'pending'", [eventId]);
  for (const row of rows) await makeDue(row.id as string);
  await processDueTickets();
}

export function count(html: string, needle: string): number {
  return html.split(needle).length - 1;
}
