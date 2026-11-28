// Ferramenta D14: imprime listPublicEvents()/getPublicEvent() como JSON, sem abrir porta HTTP.
// Uso: node dist/events/public-events-tool.js [--id <eventId>]
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { toIsoSaoPaulo } from '../format.js';
import { runTool } from '../tools/run-tool.js';
import { getPublicEvent, listPublicEvents, type PublicEvent } from './service.js';

const MAX_EVENT_ID_LENGTH = 64;

export interface PublicEventJson extends Omit<PublicEvent, 'startsAt'> {
  startsAt: string;
}

export function toPublicEventJson(event: PublicEvent): PublicEventJson {
  return { ...event, startsAt: toIsoSaoPaulo(event.startsAt) };
}

export function parseIdArg(args: readonly string[]): string | undefined {
  if (args.length === 0) return undefined;
  const [flag, id, ...rest] = args;
  if (flag !== '--id' || !id || rest.length > 0 || id.length > MAX_EVENT_ID_LENGTH) {
    throw new Error('uso: public-events [--id <eventId>]');
  }
  return id;
}

export async function publicEventsMain(args: string[]): Promise<PublicEventJson[] | PublicEventJson | null> {
  const id = parseIdArg(args);
  if (id === undefined) return (await listPublicEvents()).map(toPublicEventJson);
  const event = await getPublicEvent(id);
  return event ? toPublicEventJson(event) : null;
}

function canonicalPath(path: string): string | null {
  try {
    return realpathSync(path);
  } catch {
    return null; // caminho inexistente: não é este módulo
  }
}

function isEntrypoint(): boolean {
  const script = process.argv[1];
  if (!script) return false;
  const self = canonicalPath(fileURLToPath(import.meta.url));
  return self !== null && canonicalPath(script) === self;
}

if (isEntrypoint()) await runTool(publicEventsMain);
