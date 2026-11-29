// Ferramenta D14 (spec F02 §8): imprime listPublicEvents()/getPublicEvent() como JSON, sem abrir porta HTTP.
// Uso: node dist/tools/public-events.js [--id <eventId>]
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { getPublicEvent, listPublicEvents, type PublicEvent } from '../events/service.js';
import { toIsoSaoPaulo } from '../format.js';
import { runTool } from './run-tool.js';

const MAX_EVENT_ID_LENGTH = 64;
const USAGE = 'uso: public-events [--id <eventId>]';

export interface PublicEventJson extends Omit<PublicEvent, 'startsAt'> {
  startsAt: string;
}

export function toPublicEventJson(event: PublicEvent): PublicEventJson {
  return { ...event, startsAt: toIsoSaoPaulo(event.startsAt) };
}

/** Valida os argumentos antes de tocar o banco; lança com a mensagem de uso. */
export function parseIdArg(args: readonly string[]): string | undefined {
  if (args.length === 0) return undefined;
  const [flag, id, ...rest] = args;
  if (flag !== '--id' || !id || rest.length > 0 || id.length > MAX_EVENT_ID_LENGTH) throw new Error(USAGE);
  return id;
}

export async function publicEventsMain(args: string[]): Promise<PublicEventJson[] | PublicEventJson | null> {
  const id = parseIdArg(args);
  if (id === undefined) return (await listPublicEvents()).map(toPublicEventJson);
  const event = await getPublicEvent(id);
  return event ? toPublicEventJson(event) : null;
}

function isMissingPath(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException | null)?.code;
  return code === 'ENOENT' || code === 'ENOTDIR';
}

/** realpath do caminho, ou null se ele não existe; outros erros de I/O propagam. */
function canonicalPath(path: string): string | null {
  try {
    return realpathSync(path);
  } catch (error) {
    if (isMissingPath(error)) return null;
    throw error;
  }
}

/** Verdadeiro se `script` (argv[1]) é o mesmo arquivo que `moduleUrl`, resolvendo symlinks nos dois lados. */
export function isEntrypoint(moduleUrl: string, script: string | undefined): boolean {
  if (!script) return false;
  const self = canonicalPath(fileURLToPath(moduleUrl));
  return self !== null && canonicalPath(script) === self;
}

if (isEntrypoint(import.meta.url, process.argv[1])) await runTool(publicEventsMain);
