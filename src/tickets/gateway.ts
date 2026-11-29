import { loadConfig } from '../config.js';
import type { GatewayOutcome } from '../domain.js';

export interface GatewayRule {
  readonly suffix: string | null;
  readonly outcome: GatewayOutcome;
  readonly minMs: number;
  readonly maxMs: number;
}

// Tabela literal do brief; `suffix: null` é a regra para qualquer outro final.
export const GATEWAY_RULES: readonly GatewayRule[] = Object.freeze([
  Object.freeze({ suffix: '0001', outcome: 'approved', minMs: 2000, maxMs: 5000 }),
  Object.freeze({ suffix: '0002', outcome: 'declined', minMs: 2000, maxMs: 5000 }),
  Object.freeze({ suffix: '0003', outcome: 'approved', minMs: 30000, maxMs: 40000 }),
  Object.freeze({ suffix: '0004', outcome: 'declined', minMs: 30000, maxMs: 40000 }),
  Object.freeze({ suffix: null, outcome: 'declined', minMs: 2000, maxMs: 5000 }),
] satisfies GatewayRule[]);

// Reserva para o ciclo de 250 ms do worker: o status observado muda dentro da janela do brief.
export const GATEWAY_TICK_MARGIN_MS = 500;

export interface GatewayDecision {
  readonly outcome: GatewayOutcome;
  readonly delayMs: number;
}

function ruleFor(cardNumber: string): GatewayRule {
  const suffix = cardNumber.slice(-4);
  const fallback = GATEWAY_RULES[GATEWAY_RULES.length - 1] as GatewayRule;
  return GATEWAY_RULES.find((rule) => rule.suffix === suffix) ?? fallback;
}

export function decideGateway(
  cardNumber: string,
  opts: { scale?: number; random?: () => number } = {},
): GatewayDecision {
  const scale = opts.scale ?? loadConfig().gatewayDelayScale;
  const random = opts.random ?? Math.random;
  const rule = ruleFor(cardNumber);
  const spanMs = rule.maxMs - rule.minMs - GATEWAY_TICK_MARGIN_MS;
  return { outcome: rule.outcome, delayMs: Math.round((rule.minMs + random() * spanMs) * scale) };
}
