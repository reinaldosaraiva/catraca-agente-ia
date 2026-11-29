import { afterAll, describe, expect, it } from 'vitest';
import { closePool } from '../../src/db.js';
import { main } from '../../src/tools/burst.js';
import { insertTicket } from '../helpers/factories.js';
import { HAS_DATABASE, makeEvent } from '../helpers/f03.js';

afterAll(closePool);

const ROUND_KEYS = ['round', 'eventId', 'ok', 'sold_out', 'other', 'tickets', 'occupied', 'distinctBackends', 'exact'];

describe.skipIf(!HAS_DATABASE)('tool burst', () => {
  it('--rounds 2 --count 30 --capacity 5 termina com allExact e exit 0', async () => {
    const { lines, exitCode } = await main(['--rounds', '2', '--count', '30', '--capacity', '5']);
    expect(exitCode).toBe(0);
    expect(lines).toHaveLength(3);
    for (const line of lines.slice(0, 2)) {
      expect(Object.keys(line as object)).toEqual(ROUND_KEYS);
      expect(line).toMatchObject({ ok: 5, sold_out: 25, other: 0, tickets: 5, occupied: 5, distinctBackends: 30, exact: true });
    }
    const summary = lines[2] as Record<string, unknown>;
    expect(Object.keys(summary)).toEqual(['runId', 'rounds', 'exact', 'allExact']);
    expect(summary).toMatchObject({ rounds: 2, exact: 2, allExact: true });
    expect(summary.runId).toMatch(/^[a-z0-9]{6}$/);
  });

  it('--event reaproveita evento com pendentes: só as vagas restantes passam', async () => {
    const event = await makeEvent({ capacity: 5 });
    await insertTicket({ eventId: event.id, status: 'pending' });
    const { lines, exitCode } = await main(['--event', event.id, '--count', '10']);
    expect(exitCode).toBe(0);
    expect(lines[0]).toMatchObject({ eventId: event.id, ok: 4, sold_out: 6, tickets: 5, occupied: 5, exact: true });
  });

  it('--event com mais de uma rodada é recusado', async () => {
    await expect(main(['--rounds', '2', '--event', 'evt_zzzzzzzz'])).rejects.toThrow('--event');
  });
});
