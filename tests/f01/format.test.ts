import { describe, expect, it } from 'vitest';
import {
  formatBRL,
  formatDateTimeBR,
  isValidEmail,
  normalizeEmail,
  parseLocalDateTime,
  parseReaisToCents,
  toIsoSaoPaulo,
  toLocalInputValue,
} from '../../src/format.js';

const REDOS_BUDGET_MS = 50;

function elapsedMs(fn: () => unknown): number {
  const start = performance.now();
  fn();
  return performance.now() - start;
}

describe('formatBRL', () => {
  it.each([
    [35000, 'R$ 350,00'],
    [123400, 'R$ 1.234,00'],
    [5, 'R$ 0,05'],
    [123456789, 'R$ 1.234.567,89'],
  ])('%i -> %s', (cents, expected) => {
    expect(formatBRL(cents)).toBe(expected);
  });
});

describe('parseReaisToCents', () => {
  it.each([
    ['150', 15000],
    ['150,00', 15000],
    ['150.00', 15000],
    ['150,5', 15050],
    [' 9999999,99 ', 999999999],
  ])('aceita %j', (raw, cents) => {
    expect(parseReaisToCents(raw)).toBe(cents);
  });

  it.each(['', 'abc', '1,234', '150,', ',50', '12345678', '1.000,00', '-1', '1e3'])('rejeita %j', (raw) => {
    expect(parseReaisToCents(raw)).toBeNull();
  });

  it('corta entrada longa antes da regex', () => {
    expect(elapsedMs(() => parseReaisToCents('1'.repeat(200000) + 'x'))).toBeLessThan(REDOS_BUDGET_MS);
  });
});

describe('parseLocalDateTime e saídas em -03:00', () => {
  it('interpreta YYYY-MM-DDTHH:MM como -03:00', () => {
    const d = parseLocalDateTime('2026-12-05T21:00');
    expect(d?.toISOString()).toBe('2026-12-06T00:00:00.000Z');
    expect(toIsoSaoPaulo(d!)).toBe('2026-12-05T21:00:00-03:00');
    expect(toLocalInputValue(d!)).toBe('2026-12-05T21:00');
    expect(formatDateTimeBR(d!)).toBe('05/12/2026 21:00');
  });

  it.each(['', '2026-12-05', '2026-13-01T10:00', '2026-02-30T10:00', '2026-12-05T24:00', '2026-12-05T21:00:00'])(
    'rejeita %j',
    (raw) => {
      expect(parseLocalDateTime(raw)).toBeNull();
    },
  );

  it('corta entrada longa antes da regex', () => {
    expect(elapsedMs(() => parseLocalDateTime('2'.repeat(200000)))).toBeLessThan(REDOS_BUDGET_MS);
  });
});

describe('e-mail', () => {
  it('normaliza com trim e caixa baixa', () => {
    expect(normalizeEmail('  Fulano@Example.COM ')).toBe('fulano@example.com');
  });

  it.each(['a@b.co', 'fulano.tal@example.com.br', 'x+tag@sub.example.org', 'ana@example.com', 'x@a.b.c'])('aceita %j', (email) => {
    expect(isValidEmail(email)).toBe(true);
  });

  it.each(['', 'sem-arroba', '@example.com', 'a@', 'a@b', 'a@.com', 'a@com.', 'a@@b.com', 'a@b@c.com', 'a b@c.com', 'a@b .com'])(
    'rejeita %j',
    (email) => {
      expect(isValidEmail(email)).toBe(false);
    },
  );

  it.each(['a@.b.c', 'a@b.c.', 'a@b..c', 'a@...', 'a@' + '.'.repeat(100)])('rejeita domínio com rótulo vazio %j', (email) => {
    expect(isValidEmail(email)).toBe(false);
  });

  it('rejeita e-mail acima de 254 caracteres', () => {
    expect(isValidEmail(`${'a'.repeat(245)}@example.com`)).toBe(false);
  });

  it("valida 'a@' + '.'.repeat(200000) em menos de 50 ms", () => {
    const hostile = 'a@' + '.'.repeat(200000);
    let result = true;
    expect(elapsedMs(() => (result = isValidEmail(hostile)))).toBeLessThan(REDOS_BUDGET_MS);
    expect(result).toBe(false);
  });
});
