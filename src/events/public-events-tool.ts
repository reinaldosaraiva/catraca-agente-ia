// Ferramenta D14: imprime listPublicEvents() como JSON, sem abrir porta.
// Uso: node dist/events/public-events-tool.js [--id <eventId>]
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { toIsoSaoPaulo } from '../format.js';
import { runTool } from '../tools/run-tool.js';
import { listPublicEvents, type PublicEvent } from './service.js';

export interface PublicEventJson extends Omit<PublicEvent, 'startsAt'> {
  startsAt: string;
}

const USAGE = 'uso: public-events [--id <eventId>]';

export function parseToolArgs(args: readonly string[]): { id: string | null } {
  if (args.length === 0) return { id: null };
  const [flag, id, ...rest] = args;
  if (flag !== '--id' || !id || rest.length > 0) throw new Error(USAGE);
  return { id };
}

export function toPublicEventJson(event: PublicEvent): PublicEventJson {
  return { ...event, startsAt: toIsoSaoPaulo(event.startsAt) };
}

export async function publicEventsMain(args: readonly string[]): Promise<PublicEventJson[] | PublicEventJson | null> {
  const { id } = parseToolArgs(args);
  const events = (await listPublicEvents()).map(toPublicEventJson);
  if (id === null) return events;
  return events.find((event) => event.id === id) ?? null;
}

function isEntrypoint(): boolean {
  const script = process.argv[1];
  return script !== undefined && realpathSync(script) === fileURLToPath(import.meta.url);
}

if (isEntrypoint()) await runTool(publicEventsMain);
