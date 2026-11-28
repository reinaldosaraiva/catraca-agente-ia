import { describe, expect, it } from 'vitest';
import { TICKET_CODE_ALPHABET, generateTicketCode } from '../../src/tickets/code.js';

describe('generateTicketCode', () => {
  it('gera 8 caracteres só do alfabeto D12', () => {
    const code = generateTicketCode();
    expect(code).toHaveLength(8);
    for (const ch of code) expect(TICKET_CODE_ALPHABET).toContain(ch);
  });

  it('usa o sorteio injetado', () => {
    expect(generateTicketCode(() => 0)).toBe('AAAAAAAA');
    expect(generateTicketCode((max) => max - 1)).toBe('99999999');
  });

  it('não repete em 10.000 códigos (espaço de 32^8)', () => {
    const codes = new Set(Array.from({ length: 10_000 }, () => generateTicketCode()));
    expect(codes.size).toBe(10_000);
  });

  it('o alfabeto exclui caracteres ambíguos', () => {
    expect(TICKET_CODE_ALPHABET).toHaveLength(32);
    for (const ch of 'IO01') expect(TICKET_CODE_ALPHABET).not.toContain(ch);
  });
});
