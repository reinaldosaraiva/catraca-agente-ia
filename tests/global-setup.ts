import { createPool } from '../src/db.js';
import { runMigrations } from '../src/migrate.js';
import { runSeed } from '../src/seed.js';

export default async function setup(): Promise<void> {
  const pool = createPool({ max: 2 });
  try {
    await runMigrations(pool);
    await runSeed(pool);
  } finally {
    await pool.end();
  }
}
