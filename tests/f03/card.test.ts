import { describe, expect, it } from 'vitest';
import { cardLast4, isValidCardNumber } from '../../src/tickets/card.js';

describe('isValidCardNumber', () => {
  it('aceita exatamente 16 dígitos', () => {
    expect(isValidCardNumber('4000000000000001')).toBe(true);
  });

  it.each([
    ['15 dígitos', '400000000000000'],
    ['17 dígitos', '40000000000000011'],
    ['letras', '400000000000000a'],
    ['espaços', '4000 0000 0000 0001'],
    ['espaço nas pontas', ' 4000000000000001'],
    ['vazio', ''],
  ])('rejeita %s', (_label, value) => {
    expect(isValidCardNumber(value)).toBe(false);
  });

  it.each([[4000000000000001], [null], [undefined], [{}]])('rejeita não-string %s', (value) => {
    expect(isValidCardNumber(value)).toBe(false);
  });
});

describe('cardLast4', () => {
  it('devolve os 4 últimos dígitos', () => {
    expect(cardLast4('4000000000009999')).toBe('9999');
  });
});
