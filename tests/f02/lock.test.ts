import { randomInt } from 'node:crypto';
import type pg from 'pg';
import { afterAll, describe, expect, it } from 'vitest';
import { closePool, lockEvent, withTx } from '../../src/db.js';
import { updateEvent, type EventMutationResult } from '../../src/events/service.js';
import { validateEventInput, type ValidEventInput } from '../../src/events/validation.js';
import { newId } from '../../src/ids.js';
import { createEvent, createUser } from '../helpers/factories.js';
import { eventFields } from './helpers.js';

afterAll(closePool);

const PENDING_WINDOW_MS = 300;
const TICKET_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function capacityInput(capacity: number): ValidEventInput {
  const result = validateEventInput(eventFields({ capacity: String(capacity) }));
  if (!result.ok) throw new Error(result.errors.join(' '));
  return result.value;
}

function ticketCode(): string {
  let code = '';
  for (let i = 0; i < 8; i += 1) code += TICKET_CODE_ALPHABET[randomInt(TICKET_CODE_ALPHABET.length)];
  return code;
}

async function insertConfirmedTicket(tx: pg.PoolClient, eventId: string): Promise<void> {
  await tx.query(
    `INSERT INTO tickets (id, code, event_id, buyer_email, channel, price_cents, status, card_last4,
                          gateway_outcome, gateway_respond_at, resolved_at)
     VALUES ($1, $2, $3, 'lock@example.com', 'web', 5000, 'confirmed', '4242', 'approved', now(), now())`,
    [newId('tkt'), ticketCode(), eventId],
  );
}

describe('D7: updateEvent sob lockEvent', () => {
  it('espera a transação que segura o lock e enxerga a ocupação nova', async () => {
    const organizer = await createUser({ role: 'organizer' });
    const event = await createEvent({ organizerId: organizer.id, capacity: 5 });
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    let locked!: () => void;
    const hasLock = new Promise<void>((resolve) => (locked = resolve));
    const holder = withTx(async (tx) => {
      await lockEvent(tx, event.id);
      locked();
      await held;
      await insertConfirmedTicket(tx, event.id);
      await insertConfirmedTicket(tx, event.id);
    });
    await hasLock;
    let settled: EventMutationResult | null = null;
    const update = updateEvent(organizer.id, event.id, capacityInput(1)).then((r) => (settled = r));
    await new Promise((resolve) => setTimeout(resolve, PENDING_WINDOW_MS));
    expect(settled).toBeNull();
    release();
    await holder;
    expect(await update).toMatchObject({ ok: false, reason: 'capacity_below_occupied', occupied: 2 });
  });
});
