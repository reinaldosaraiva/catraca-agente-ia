import { describe, expect, it } from 'vitest';
import { formatCentsBRL } from '../../src/panel/panel.js';

describe('formatCentsBRL (F06-RN06)', () => {
  it.each([
    [0, 'R$ 0,00'],
    [100, 'R$ 1,00'],
    [35000, 'R$ 350,00'],
    [123456, 'R$ 1.234,56'],
    [100000000, 'R$ 1.000.000,00'],
  ])('%i -> %s', (cents, expected) => {
    expect(formatCentsBRL(cents)).toBe(expected);
  });

  it('usa espaço ASCII, nunca U+00A0', () => {
    expect(formatCentsBRL(35000)).not.toContain('\u00a0');
    expect(formatCentsBRL(35000).charCodeAt(2)).toBe(0x20);
  });
});
