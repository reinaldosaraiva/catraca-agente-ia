// D14: compra(s) via purchaseTicket, uma linha JSON por --card, em sequência (spec F03 §8).
import { parseArgs } from 'node:util';
import type { TicketChannel } from '../domain.js';
import { purchaseTicket } from '../tickets/service.js';
import type { PurchaseInput, PurchaseResult } from '../tickets/types.js';
import { ToolArgumentError, findUserByEmail, isEntryPoint, requireArg, runLinesTool, type ToolLines } from './common.js';

const DEFAULT_EMAIL = 'tool@example.com';
const CHANNELS: readonly TicketChannel[] = Object.freeze(['web', 'partner']);

type Buyer = Pick<PurchaseInput, 'channel' | 'buyerEmail' | 'userId'>;

type PurchaseLine =
  | { ok: true; elapsedMs: number; ticket: unknown }
  | { ok: false; elapsedMs: number; error: string };

async function resolveBuyer(values: { email?: string; channel?: string; 'user-email'?: string }): Promise<Buyer> {
  const userEmail = values['user-email'];
  if (userEmail !== undefined) {
    const user = await findUserByEmail(userEmail);
    if (user === null) throw new ToolArgumentError(`usuário não encontrado: ${userEmail}`);
    return { channel: 'web', buyerEmail: user.email, userId: user.id };
  }
  const channel = (values.channel ?? 'partner') as TicketChannel;
  if (!CHANNELS.includes(channel)) throw new ToolArgumentError('--channel precisa ser web|partner');
  return { channel, buyerEmail: values.email ?? DEFAULT_EMAIL, userId: null };
}

function toLine(result: PurchaseResult, elapsedMs: number): PurchaseLine {
  return result.ok ? { ok: true, elapsedMs, ticket: result.ticket } : { ok: false, elapsedMs, error: result.error };
}

async function timedPurchase(input: PurchaseInput): Promise<PurchaseLine> {
  const started = performance.now();
  const result = await purchaseTicket(input);
  return toLine(result, Math.round(performance.now() - started));
}

export async function main(args: string[]): Promise<ToolLines> {
  const { values } = parseArgs({
    args,
    options: {
      event: { type: 'string' },
      card: { type: 'string', multiple: true },
      email: { type: 'string' },
      channel: { type: 'string' },
      'user-email': { type: 'string' },
    },
  });
  const eventId = requireArg('event', values.event);
  const cards = values.card ?? [];
  if (cards.length === 0) throw new ToolArgumentError('--card é obrigatório');
  const buyer = await resolveBuyer(values);
  const lines: PurchaseLine[] = [];
  for (const cardNumber of cards) lines.push(await timedPurchase({ eventId, cardNumber, ...buyer }));
  return { lines, exitCode: 0 };
}

if (isEntryPoint(import.meta.url)) void runLinesTool(main);
