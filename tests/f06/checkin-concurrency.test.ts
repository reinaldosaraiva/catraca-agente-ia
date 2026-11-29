import { afterAll, describe, expect, it } from 'vitest';
import { checkIn, CHECKIN_MESSAGES } from '../../src/checkin/checkin.js';
import { closePool } from '../../src/db.js';
import { HAS_DATABASE, makeEvent } from '../helpers/f03.js';
import { buyConfirmed } from './helpers.js';

afterAll(closePool);

const ROUNDS = 10;
const CALLS = 20;

describe.skipIf(!HAS_DATABASE)('check-in atômico (F06-RN03)', () => {
  it(`${CALLS} check-ins simultâneos do mesmo código liberam exatamente uma entrada, em ${ROUNDS} rodadas`, async () => {
    const event = await makeEvent({ capacity: ROUNDS });
    for (let round = 0; round < ROUNDS; round += 1) {
      const ticket = await buyConfirmed(event.id);
      const results = await Promise.all(
        Array.from({ length: CALLS }, () => checkIn({ eventId: event.id, code: ticket.code })),
      );
      expect(results.filter((m) => m === CHECKIN_MESSAGES.ok)).toHaveLength(1);
      expect(results.filter((m) => m === CHECKIN_MESSAGES.used)).toHaveLength(CALLS - 1);
    }
  });
});
