// D14: findTicketByCode(eventId, code) (spec F03 §8).
import { parseArgs } from 'node:util';
import { findTicketByCode } from '../tickets/service.js';
import type { TicketView } from '../tickets/types.js';
import { isEntryPoint, requireArg } from './common.js';
import { runTool } from './run-tool.js';

export async function main(args: string[]): Promise<TicketView | null> {
  const { values } = parseArgs({ args, options: { event: { type: 'string' }, code: { type: 'string' } } });
  return findTicketByCode(requireArg('event', values.event), requireArg('code', values.code));
}

if (isEntryPoint(import.meta.url)) void runTool(main);
