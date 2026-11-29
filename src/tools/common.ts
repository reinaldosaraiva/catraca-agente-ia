// Apoio às ferramentas D14 da F03: entrada pela linha de comando, saída JSON por linha em stdout.
import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { closePool, getPool } from '../db.js';
import type { UserRole } from '../domain.js';
import { normalizeEmail } from '../format.js';

const MAX_EMAIL_LENGTH = 254;

export class ToolArgumentError extends Error {
  override name = 'ToolArgumentError';
}

export interface ToolLines {
  lines: readonly unknown[];
  exitCode: 0 | 1;
}

export interface ToolUser {
  id: string;
  email: string;
  role: UserRole;
}

// Executa a ferramenta só quando o arquivo é o ponto de entrada (os testes importam `main` sem efeitos).
export function isEntryPoint(moduleUrl: string): boolean {
  const entry = process.argv[1];
  return entry !== undefined && pathToFileURL(realpathSync(entry)).href === moduleUrl;
}

export function parseIntArg(name: string, raw: string | undefined, fallback?: number): number {
  if (raw === undefined) {
    if (fallback === undefined) throw new ToolArgumentError(`--${name} é obrigatório`);
    return fallback;
  }
  const value = Number(raw);
  if (raw.length > 10 || !Number.isSafeInteger(value) || value < 1) {
    throw new ToolArgumentError(`--${name} precisa ser inteiro >= 1`);
  }
  return value;
}

export function requireArg(name: string, raw: string | undefined): string {
  if (raw === undefined || raw.length === 0) throw new ToolArgumentError(`--${name} é obrigatório`);
  return raw;
}

export async function findUserByEmail(rawEmail: string): Promise<ToolUser | null> {
  if (rawEmail.length > MAX_EMAIL_LENGTH) return null;
  const { rows } = await getPool().query('SELECT id, email, role FROM users WHERE email = $1', [
    normalizeEmail(rawEmail),
  ]);
  const row = rows[0];
  return row ? { id: row.id as string, email: row.email as string, role: row.role as UserRole } : null;
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// Variante de `runTool` (F01) para ferramentas que emitem várias linhas e escolhem o código de saída.
export async function runLinesTool(main: (args: string[]) => Promise<ToolLines>): Promise<void> {
  let exitCode = 0;
  try {
    const output = await main(process.argv.slice(2));
    for (const line of output.lines) process.stdout.write(`${JSON.stringify(line)}\n`);
    exitCode = output.exitCode;
  } catch (error) {
    process.stdout.write(`${JSON.stringify({ error: describeError(error) })}\n`);
    exitCode = 1;
  } finally {
    await closePool();
  }
  process.exit(exitCode);
}
