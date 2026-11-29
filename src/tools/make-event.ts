// D14: fixture de evento para o avaliador; grava direto no banco, sem as validações da F02 (spec F03 §8).
import { parseArgs } from 'node:util';
import { getPool } from '../db.js';
import type { EventStatus } from '../domain.js';
import { newId } from '../ids.js';
import { ToolArgumentError, findUserByEmail, isEntryPoint, parseIntArg } from './common.js';
import { runTool } from './run-tool.js';

const DEFAULT_PRICE_CENTS = 1000;
const DEFAULT_ORGANIZER = 'org.a@catraca.dev';
const STARTS_IN_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_NAME_LENGTH = 200;
const EVENT_STATUSES: readonly EventStatus[] = Object.freeze(['draft', 'published', 'cancelled']);

export interface ToolEventSpec {
  capacity: number;
  priceCents: number;
  status: EventStatus;
  organizerEmail: string;
  name?: string;
}

export interface ToolEvent {
  id: string;
  status: EventStatus;
  capacity: number;
  priceCents: number;
}

async function resolveOrganizerId(email: string): Promise<string> {
  const user = await findUserByEmail(email);
  if (user === null || user.role !== 'organizer') throw new ToolArgumentError(`organizador não encontrado: ${email}`);
  return user.id;
}

export async function insertToolEvent(spec: ToolEventSpec): Promise<ToolEvent> {
  const id = newId('evt');
  const name = spec.name ?? `tool-${id}`;
  if (name.trim().length === 0 || name.length > MAX_NAME_LENGTH) throw new ToolArgumentError('--name inválido');
  const organizerId = await resolveOrganizerId(spec.organizerEmail);
  await getPool().query(
    `INSERT INTO events (id, organizer_id, name, venue, starts_at, capacity, price_cents, status, published_at, cancelled_at)
     VALUES ($1, $2, $3, 'Local da ferramenta', $4, $5, $6, $7,
             CASE WHEN $7::text = 'draft' THEN NULL ELSE now() END,
             CASE WHEN $7::text = 'cancelled' THEN now() ELSE NULL END)`,
    [id, organizerId, name, new Date(Date.now() + STARTS_IN_MS), spec.capacity, spec.priceCents, spec.status],
  );
  return { id, status: spec.status, capacity: spec.capacity, priceCents: spec.priceCents };
}

function parseStatus(raw: string | undefined): EventStatus {
  const status = (raw ?? 'published') as EventStatus;
  if (!EVENT_STATUSES.includes(status)) throw new ToolArgumentError('--status precisa ser draft|published|cancelled');
  return status;
}

export async function main(args: string[]): Promise<ToolEvent> {
  const { values } = parseArgs({
    args,
    options: {
      capacity: { type: 'string' },
      'price-cents': { type: 'string' },
      status: { type: 'string' },
      organizer: { type: 'string' },
      name: { type: 'string' },
    },
  });
  return insertToolEvent({
    capacity: parseIntArg('capacity', values.capacity),
    priceCents: parseIntArg('price-cents', values['price-cents'], DEFAULT_PRICE_CENTS),
    status: parseStatus(values.status),
    organizerEmail: values.organizer ?? DEFAULT_ORGANIZER,
    name: values.name,
  });
}

if (isEntryPoint(import.meta.url)) void runTool(main);
