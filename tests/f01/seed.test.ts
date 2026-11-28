import { afterAll, describe, expect, it } from 'vitest';
import { verifyPassword } from '../../src/auth.js';
import { closePool, getPool } from '../../src/db.js';
import { runSeed } from '../../src/seed.js';

afterAll(closePool);

describe('runSeed', () => {
  it('roda duas vezes sem erro e mantém exatamente 3 usuários da seed', async () => {
    await runSeed(getPool());
    await runSeed(getPool());
    const { rows } = await getPool().query(
      "SELECT email, role, password_hash FROM users WHERE email LIKE '%@catraca.dev' ORDER BY email",
    );
    expect(rows.map((r) => `${r.email}:${r.role}`)).toEqual([
      'org.a@catraca.dev:organizer',
      'org.b@catraca.dev:organizer',
      'participante@catraca.dev:participant',
    ]);
    for (const row of rows) {
      expect(row.password_hash.startsWith('scrypt$')).toBe(true);
      expect(row.password_hash).not.toContain('catraca123');
      expect(await verifyPassword('catraca123', row.password_hash)).toBe(true);
    }
  });
});
