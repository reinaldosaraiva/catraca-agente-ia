import { afterAll, describe, expect, it } from 'vitest';
import { closePool, getPool, lockEvent, withTx } from '../../src/db.js';
import { newId } from '../../src/ids.js';
import { createEvent, createUser } from '../helpers/factories.js';

afterAll(closePool);

describe('withTx', () => {
  it('faz rollback quando a função lança', async () => {
    const id = newId('usr');
    const failing = withTx(async (tx) => {
      await tx.query(
        "INSERT INTO users (id, name, email, password_hash, role) VALUES ($1, 'X', $2, 'scrypt$x$y', 'participant')",
        [id, `${id}@example.com`],
      );
      throw new Error('boom');
    });
    await expect(failing).rejects.toThrow('boom');
    const { rowCount } = await getPool().query('SELECT 1 FROM users WHERE id = $1', [id]);
    expect(rowCount).toBe(0);
  });

  it('faz commit e devolve o resultado', async () => {
    expect(await withTx(async (tx) => (await tx.query('SELECT 41 + 1 AS n')).rows[0].n)).toBe(42);
  });
});

describe('lockEvent', () => {
  it('retorna null para id inexistente', async () => {
    expect(await withTx((tx) => lockEvent(tx, 'evt_naoexist'))).toBeNull();
  });

  it('bloqueia a segunda transação até o commit da primeira', async () => {
    const organizer = await createUser({ role: 'organizer' });
    const event = await createEvent({ organizerId: organizer.id });
    const order: string[] = [];
    let releaseFirst!: () => void;
    const firstHolds = new Promise<void>((resolve) => (releaseFirst = resolve));
    let firstLocked!: () => void;
    const firstHasLock = new Promise<void>((resolve) => (firstLocked = resolve));

    const first = withTx(async (tx) => {
      expect((await lockEvent(tx, event.id))?.id).toBe(event.id);
      firstLocked();
      await firstHolds;
      order.push('first-commit');
    });
    await firstHasLock;
    const second = withTx(async (tx) => {
      await lockEvent(tx, event.id);
      order.push('second-locked');
    });
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(order).toEqual([]);
    releaseFirst();
    await Promise.all([first, second]);
    expect(order).toEqual(['first-commit', 'second-locked']);
  });
});
