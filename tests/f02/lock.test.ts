import { randomInt } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { closePool, lockEvent, withTx } from '../../src/db.js';
import { updateEvent } from '../../src/events/service.js';
import { validateEventInput } from '../../src/events/validation.js';
import { createEvent, createUser, insertTicket } from '../helpers/factories.js';
import { newId } from '../../src/ids.js';
import { eventFields } from './helpers.js';

afterAll(closePool);

const BLOCK_WINDOW_MS = 300;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function ticketCode(): string {
  return Array.from({ length: 8 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
}

function settleWithin<T>(promise: Promise<T>, ms: number): Promise<'settled' | null> {
  return Promise.race([promise.then(() => 'settled' as const), new Promise<null>((resolve) => setTimeout(() => resolve(null), ms))]);
}

describe('updateEvent sob lockEvent (D7)', () => {
  it('espera o lock externo e decide com a ocupação nova', async () => {
    const organizer = await createUser({ role: 'organizer' });
    const event = await createEvent({ organizerId: organizer.id, status: 'published', capacity: 2 });
    await insertTicket({ eventId: event.id, status: 'confirmed' });
    const parsed = validateEventInput(eventFields({ capacity: '1' }));
    if (!parsed.ok) throw new Error(parsed.errors.join(' '));

    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    let locked!: () => void;
    const lockTaken = new Promise<void>((resolve) => (locked = resolve));
    const holder = withTx(async (tx) => {
      await lockEvent(tx, event.id);
      locked();
      await gate;
      await tx.query(
        `INSERT INTO tickets (id, code, event_id, buyer_email, channel, price_cents, status, card_last4, gateway_outcome, gateway_respond_at)
         VALUES ($1, $2, $3, 'l@example.com', 'web', 5000, 'pending', '4242', 'approved', now())`,
        [newId('tkt'), ticketCode(), event.id],
      );
    });

    try {
      await Promise.race([lockTaken, holder]);
      const update = updateEvent(organizer.id, event.id, parsed.value);
      expect(await settleWithin(update, BLOCK_WINDOW_MS)).toBeNull();
      release();
      await holder;
      expect(await update).toMatchObject({ ok: false, reason: 'capacity_below_occupied', occupied: 2 });
    } finally {
      release();
      await holder.catch(() => undefined);
    }
  });
});
