import { describe, expect, it } from 'vitest';
import { validateEventInput } from '../../src/events/validation.js';

const NOW = new Date('2026-11-01T12:00:00-03:00');
const VALID = Object.freeze({
  name: 'Show',
  startsAt: '2026-12-05T21:00',
  venue: 'Bar',
  capacity: '2',
  price: '100,00',
});

function errorsFor(overrides: Record<string, unknown>): string[] {
  const result = validateEventInput({ ...VALID, ...overrides }, NOW);
  return result.ok ? [] : result.errors;
}

describe('validateEventInput', () => {
  it('aceita entrada válida e normaliza os campos', () => {
    expect(validateEventInput({ ...VALID, name: '  Show  ', venue: ' Bar ' }, NOW)).toEqual({
      ok: true,
      value: {
        name: 'Show',
        venue: 'Bar',
        startsAt: new Date('2026-12-05T21:00:00-03:00'),
        capacity: 2,
        priceCents: 10000,
      },
    });
  });

  it.each([
    ['nome vazio', { name: '   ' }, 'Informe o nome do evento.'],
    ['nome com mais de 120', { name: 'x'.repeat(121) }, 'Informe o nome do evento.'],
    ['nome ausente', { name: undefined }, 'Informe o nome do evento.'],
    ['data ausente', { startsAt: undefined }, 'Data e hora inválidas.'],
    ['data fora do formato', { startsAt: 'amanha' }, 'Data e hora inválidas.'],
    ['data no passado', { startsAt: '2026-10-31T12:00' }, 'A data de início precisa estar no futuro.'],
    ['local vazio', { venue: '' }, 'Informe o local.'],
    ['local com mais de 120', { venue: 'y'.repeat(121) }, 'Informe o local.'],
    ['lotação zero', { capacity: '0' }, 'A lotação precisa ser um número inteiro maior ou igual a 1.'],
    ['lotação decimal', { capacity: '1.5' }, 'A lotação precisa ser um número inteiro maior ou igual a 1.'],
    ['lotação texto', { capacity: 'abc' }, 'A lotação precisa ser um número inteiro maior ou igual a 1.'],
    ['lotação com 7 dígitos', { capacity: '1000000' }, 'A lotação precisa ser um número inteiro maior ou igual a 1.'],
    ['preço zero', { price: '0' }, 'O preço precisa ser maior que zero.'],
    ['preço negativo', { price: '-5' }, 'O preço precisa ser maior que zero.'],
    ['preço texto', { price: 'abc' }, 'O preço precisa ser maior que zero.'],
    ['preço não string', { price: ['1'] }, 'O preço precisa ser maior que zero.'],
  ])('%s gera a mensagem esperada', (_label, overrides, message) => {
    expect(errorsFor(overrides)).toEqual([message]);
  });

  it('rejeita data igual a agora', () => {
    expect(errorsFor({ startsAt: '2026-11-01T12:00' })).toEqual(['A data de início precisa estar no futuro.']);
  });

  it.each(['150', '150,00', '150.00'])('aceita preço %s como 15000 centavos', (price) => {
    const result = validateEventInput({ ...VALID, price }, NOW);
    expect(result.ok && result.value.priceCents).toBe(15000);
  });

  it('lista os erros na ordem name, startsAt, venue, capacity, price', () => {
    expect(errorsFor({ name: '', startsAt: 'x', venue: '', capacity: '0', price: '0' })).toEqual([
      'Informe o nome do evento.',
      'Data e hora inválidas.',
      'Informe o local.',
      'A lotação precisa ser um número inteiro maior ou igual a 1.',
      'O preço precisa ser maior que zero.',
    ]);
  });

  it('rejeita lotação enorme antes de aplicar regex', () => {
    expect(errorsFor({ capacity: '1'.repeat(100_000) })).toEqual([
      'A lotação precisa ser um número inteiro maior ou igual a 1.',
    ]);
  });
});
