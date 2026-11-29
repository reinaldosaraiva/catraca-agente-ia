// D14: getTicket pelo id posicional (spec F03 §8).
import { parseArgs } from 'node:util';
import { getTicket } from '../tickets/service.js';
import type { TicketView } from '../tickets/types.js';
import { isEntryPoint, requireArg } from './common.js';
import { runTool } from './run-tool.js';

export async function main(args: string[]): Promise<TicketView | { error: 'ticket_not_found' }> {
  const { positionals } = parseArgs({ args, options: {}, allowPositionals: true });
  const ticket = await getTicket(requireArg('ticketId', positionals[0]));
  return ticket ?? { error: 'ticket_not_found' };
}

if (isEntryPoint(import.meta.url)) void runTool(main);
