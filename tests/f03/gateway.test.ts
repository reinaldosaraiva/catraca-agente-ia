import { describe, expect, it } from 'vitest';
import { GATEWAY_RULES, GATEWAY_TICK_MARGIN_MS, decideGateway } from '../../src/tickets/gateway.js';

const ALMOST_ONE = () => 0.999999;
const ZERO = () => 0;

describe('GATEWAY_RULES', () => {
  it('reproduz a tabela do brief', () => {
    expect(GATEWAY_RULES).toEqual([
      { suffix: '0001', outcome: 'approved', minMs: 2000, maxMs: 5000 },
      { suffix: '0002', outcome: 'declined', minMs: 2000, maxMs: 5000 },
      { suffix: '0003', outcome: 'approved', minMs: 30000, maxMs: 40000 },
      { suffix: '0004', outcome: 'declined', minMs: 30000, maxMs: 40000 },
      { suffix: null, outcome: 'declined', minMs: 2000, maxMs: 5000 },
    ]);
    expect(GATEWAY_TICK_MARGIN_MS).toBe(500);
  });
});

describe('decideGateway', () => {
  it.each([
    ['4000000000000001', 'approved', 2000, 5000],
    ['4000000000000002', 'declined', 2000, 5000],
    ['4000000000000003', 'approved', 30000, 40000],
    ['4000000000000004', 'declined', 30000, 40000],
    ['4000000000000000', 'declined', 2000, 5000],
    ['4000000000000005', 'declined', 2000, 5000],
    ['4000000000009999', 'declined', 2000, 5000],
  ] as const)('%s -> %s em [%i, %i - margem] ms', (card, outcome, minMs, maxMs) => {
    for (const scale of [1, 0.02]) {
      const low = decideGateway(card, { scale, random: ZERO });
      const high = decideGateway(card, { scale, random: ALMOST_ONE });
      expect(low).toEqual({ outcome, delayMs: Math.round(minMs * scale) });
      expect(high.outcome).toBe(outcome);
      expect(high.delayMs).toBeLessThanOrEqual((maxMs - GATEWAY_TICK_MARGIN_MS) * scale);
      expect(high.delayMs).toBeGreaterThan(low.delayMs);
    }
  });

  it('0.02 reduz o atraso rápido para 40-90 ms', () => {
    expect(decideGateway('4000000000000001', { scale: 0.02, random: ZERO }).delayMs).toBe(40);
    expect(decideGateway('4000000000000001', { scale: 0.02, random: () => 1 }).delayMs).toBe(90);
  });
});
