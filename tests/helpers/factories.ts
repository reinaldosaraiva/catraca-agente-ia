import { randomBytes, randomInt } from 'node:crypto';
import { hashPassword } from '../../src/auth.js';
import { getPool, mapEventRow, mapTicketRow } from '../../src/db.js';
import type {
  EventRow,
  EventStatus,
  SessionUser,
  TicketChannel,
  TicketRow,
  TicketStatus,
  UserRole,
} from '../../src/domain.js';
import { newId } from '../../src/ids.js';

export const DEFAULT_TEST_PASSWORD = 'senha-teste-123';
const TICKET_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ONE_WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export function uniqueEmail(tag = 'user'): string {
  return `${tag}.${randomBytes(6).toString('hex')}@example.com`;
}

function ticketCode(): string {
  let code = '';
  for (let i = 0; i < 8; i += 1) code += TICKET_CODE_ALPHABET[randomInt(TICKET_CODE_ALPHABET.length)];
  return code;
}

export async function createUser(
  opts: { role?: UserRole; email?: string; password?: string } = {},
): Promise<SessionUser> {
  const user: SessionUser = {
    id: newId('usr'),
    name: 'Pessoa Teste',
    email: opts.email ?? uniqueEmail(opts.role ?? 'participant'),
    role: opts.role ?? 'participant',
  };
  const hash = await hashPassword(opts.password ?? DEFAULT_TEST_PASSWORD);
  await getPool().query(
    'INSERT INTO users (id, name, email, password_hash, role) VALUES ($1, $2, $3, $4, $5)',
    [user.id, user.name, user.email, hash, user.role],
  );
  return user;
}

export async function createEvent(opts: {
  organizerId: string;
  status?: EventStatus;
  capacity?: number;
  priceCents?: number;
  startsAt?: Date;
  name?: string;
  venue?: string;
}): Promise<EventRow> {
  const status = opts.status ?? 'draft';
  const { rows } = await getPool().query(
    `INSERT INTO events (id, organizer_id, name, venue, starts_at, capacity, price_cents, status, published_at, cancelled_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8,
             CASE WHEN $8::text = 'draft' THEN NULL ELSE now() END,
             CASE WHEN $8::text = 'cancelled' THEN now() ELSE NULL END)
     RETURNING *`,
    [
      newId('evt'),
      opts.organizerId,
      opts.name ?? 'Evento Teste',
      opts.venue ?? 'Local Teste',
      opts.startsAt ?? new Date(Date.now() + ONE_WEEK_MS),
      opts.capacity ?? 10,
      opts.priceCents ?? 5000,
      status,
    ],
  );
  return mapEventRow(rows[0]);
}

export async function insertTicket(opts: {
  eventId: string;
  status: TicketStatus;
  priceCents?: number;
  checkedIn?: boolean;
  userId?: string | null;
  channel?: TicketChannel;
}): Promise<TicketRow> {
  const outcome = opts.status === 'declined' ? 'declined' : 'approved';
  const resolved = opts.status !== 'pending';
  const { rows } = await getPool().query(
    `INSERT INTO tickets (id, code, event_id, user_id, buyer_email, channel, price_cents, status,
                          checked_in_at, card_last4, gateway_outcome, gateway_respond_at, resolved_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, '4242', $10, now(), $11)
     RETURNING *`,
    [
      newId('tkt'),
      ticketCode(),
      opts.eventId,
      opts.userId ?? null,
      uniqueEmail('buyer'),
      opts.channel ?? 'web',
      opts.priceCents ?? 5000,
      opts.status,
      opts.checkedIn ? new Date() : null,
      outcome,
      resolved ? new Date() : null,
    ],
  );
  return mapTicketRow(rows[0]);
}
