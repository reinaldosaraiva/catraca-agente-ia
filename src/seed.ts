import type pg from 'pg';
import { hashPassword } from './auth.js';
import type { UserRole } from './domain.js';

interface SeedUser {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly role: UserRole;
}

// Credenciais de demonstração locais (D4), documentadas em README.md e AGENTS.md.
const SEED_PASSWORD = 'catraca123';

const SEED_USERS: readonly SeedUser[] = Object.freeze([
  { id: 'usr_seedorga', name: 'Organizador A', email: 'org.a@catraca.dev', role: 'organizer' },
  { id: 'usr_seedorgb', name: 'Organizador B', email: 'org.b@catraca.dev', role: 'organizer' },
  { id: 'usr_seedpart', name: 'Participante Seed', email: 'participante@catraca.dev', role: 'participant' },
]);

export async function runSeed(pool: pg.Pool): Promise<void> {
  for (const user of SEED_USERS) {
    const passwordHash = await hashPassword(SEED_PASSWORD);
    await pool.query(
      `INSERT INTO users (id, name, email, password_hash, role)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT DO NOTHING`,
      [user.id, user.name, user.email, passwordHash, user.role],
    );
  }
}
