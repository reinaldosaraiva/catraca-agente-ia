// Base das ferramentas de inspeção (D14): saída JSON em stdout, nunca abre porta HTTP.
import { closePool } from '../db.js';

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export async function runTool(main: (args: string[]) => Promise<unknown>): Promise<void> {
  let exitCode = 0;
  try {
    const result = await main(process.argv.slice(2));
    process.stdout.write(`${JSON.stringify(result)}\n`);
  } catch (error) {
    process.stdout.write(`${JSON.stringify({ error: describeError(error) })}\n`);
    exitCode = 1;
  } finally {
    await closePool();
  }
  process.exit(exitCode);
}
