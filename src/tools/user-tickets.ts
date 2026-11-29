// D14: listTicketsByUser do usuário dono do --email (spec F03 §8).
import { parseArgs } from 'node:util';
import { listTicketsByUser } from '../tickets/service.js';
import type { UserTicketView } from '../tickets/types.js';
import { findUserByEmail, isEntryPoint, requireArg } from './common.js';
import { runTool } from './run-tool.js';

export async function main(args: string[]): Promise<UserTicketView[]> {
  const { values } = parseArgs({ args, options: { email: { type: 'string' } } });
  const user = await findUserByEmail(requireArg('email', values.email));
  return user === null ? [] : listTicketsByUser(user.id);
}

if (isEntryPoint(import.meta.url)) void runTool(main);
