import { afterAll, describe, expect, it } from 'vitest';
import { closePool } from '../../src/db.js';
import { main } from '../../src/tools/purchase.js';
import { HAS_DATABASE, makeEvent } from '../helpers/f03.js';

afterAll(closePool);

describe.skipIf(!HAS_DATABASE)('tool purchase', () => {
  it('emite uma linha por --card, em sequência, com elapsedMs', async () => {
    const event = await makeEvent({ capacity: 1 });
    const { lines, exitCode } = await main(['--event', event.id, '--card', '4000000000000003', '--card', '4000000000000001']);
    expect(exitCode).toBe(0);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({ ok: true, ticket: { status: 'pending', channel: 'partner', eventId: event.id } });
    expect(lines[1]).toMatchObject({ ok: false, error: 'sold_out' });
    expect(Object.keys(lines[1] as object)).toEqual(['ok', 'elapsedMs', 'error']);
    expect(typeof (lines[0] as { elapsedMs: unknown }).elapsedMs).toBe('number');
  });

  it('--user-email implica canal web e usa o e-mail do usuário', async () => {
    const event = await makeEvent({ capacity: 2 });
    const { lines } = await main(['--event', event.id, '--user-email', 'participante@catraca.dev', '--card', '4000000000000001']);
    expect(lines[0]).toMatchObject({
      ok: true,
      ticket: { channel: 'web', userId: 'usr_seedpart', buyerEmail: 'participante@catraca.dev' },
    });
  });

  it('cartão inválido vira invalid_request e não vaza o número', async () => {
    const event = await makeEvent({ capacity: 2 });
    const { lines } = await main(['--event', event.id, '--card', '123']);
    expect(lines).toEqual([{ ok: false, elapsedMs: expect.any(Number), error: 'invalid_request' }]);
  });

  it('exige --event e --card', async () => {
    await expect(main(['--card', '4000000000000001'])).rejects.toThrow('--event');
    await expect(main(['--event', 'evt_zzzzzzzz'])).rejects.toThrow('--card');
  });
});
