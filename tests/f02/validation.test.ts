import { describe, expect, it } from 'vitest';
import { EVENT_INPUT_MESSAGES as M, validateEventInput } from '../../src/events/validation.js';

const NOW = new Date('2026-06-01T12:00:00-03:00');
const VALID = { name: ' Show ', startsAt: '2026-07-01T20:00', venue: ' Bar ', capacity: '2', price: '100,00' };

function errorsFor(patch: Record<string, unknown>): string[] {
  const result = validateEventInput({ ...VALID, ...patch }, NOW);
  return result.ok ? [] : result.errors;
}

describe('validateEventInput', () => {
  it('aceita entrada válida, com trim e preço em centavos', () => {
    expect(validateEventInput(VALID, NOW)).toEqual({
      ok: true,
      value: { name: 'Show', venue: 'Bar', startsAt: new Date('2026-07-01T23:00:00Z'), capacity: 2, priceCents: 10000 },
    });
  });

  it.each(['150', '150,00', '150.00'])('aceita preço %s', (price) => {
    const result = validateEventInput({ ...VALID, price }, NOW);
    expect(result.ok && result.value.priceCents).toBe(15000);
  });

  it.each([
    [{ name: '' }, M.name],
    [{ name: '   ' }, M.name],
    [{ name: 'x'.repeat(121) }, M.name],
    [{ startsAt: undefined }, M.startsAtFormat],
    [{ startsAt: 'amanha' }, M.startsAtFormat],
    [{ startsAt: '2026-13-01T20:00' }, M.startsAtFormat],
    [{ startsAt: '2026-05-01T20:00' }, M.startsAtPast],
    [{ venue: '' }, M.venue],
    [{ venue: 'x'.repeat(121) }, M.venue],
    [{ capacity: '0' }, M.capacity],
    [{ capacity: '1.5' }, M.capacity],
    [{ capacity: 'abc' }, M.capacity],
    [{ capacity: '1234567' }, M.capacity],
    [{ price: '0' }, M.price],
    [{ price: '-5' }, M.price],
    [{ price: 'abc' }, M.price],
    [{ price: 42 }, M.price],
  ])('%j -> mensagem', (patch, message) => {
    expect(errorsFor(patch)).toEqual([message]);
  });

  it('data igual a agora é rejeitada', () => {
    const now = new Date('2026-07-01T23:00:00Z');
    expect(validateEventInput(VALID, now)).toEqual({ ok: false, errors: [M.startsAtPast] });
  });

  it('uma mensagem por campo, na ordem name, startsAt, venue, capacity, price', () => {
    expect(validateEventInput({}, NOW)).toEqual({
      ok: false,
      errors: [M.name, M.startsAtFormat, M.venue, M.capacity, M.price],
    });
  });
});
