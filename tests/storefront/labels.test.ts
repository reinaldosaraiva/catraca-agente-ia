import { describe, expect, it } from 'vitest';
import type { TicketStatus } from '../../src/domain.js';
import { statusLabel } from '../../src/storefront/labels.js';

describe('statusLabel (D13)', () => {
  it.each<[TicketStatus, string]>([
    ['pending', 'pendente'],
    ['confirmed', 'confirmado'],
    ['declined', 'recusado'],
    ['cancelled', 'cancelado'],
    ['refunded', 'estornado'],
  ])('%s -> %s', (status, label) => {
    expect(statusLabel(status)).toBe(label);
  });
});
