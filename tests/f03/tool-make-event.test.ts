import { afterAll, describe, expect, it } from 'vitest';
import { closePool, getPool } from '../../src/db.js';
import { main } from '../../src/tools/make-event.js';
import { HAS_DATABASE } from '../helpers/f03.js';

afterAll(closePool);

describe.skipIf(!HAS_DATABASE)('tool make-event', () => {
  it('cria evento publicado com os padrões da spec §8', async () => {
    const out = await main(['--capacity', '5']);
    expect(Object.keys(out)).toEqual(['id', 'status', 'capacity', 'priceCents']);
    expect(out).toMatchObject({ status: 'published', capacity: 5, priceCents: 1000 });
    const { rows } = await getPool().query(
      `SELECT e.name, u.email, e.starts_at > now() + interval '29 days' AS future
       FROM events e JOIN users u ON u.id = e.organizer_id WHERE e.id = $1`,
      [out.id],
    );
    expect(rows[0]).toEqual({ name: `tool-${out.id}`, email: 'org.a@catraca.dev', future: true });
  });

  it('aceita status, preço, organizador e nome', async () => {
    const out = await main([
      '--capacity', '2', '--price-cents', '2500', '--status', 'draft', '--organizer', 'org.b@catraca.dev', '--name', 'Fixture X',
    ]);
    expect(out).toMatchObject({ status: 'draft', capacity: 2, priceCents: 2500 });
    const { rows } = await getPool().query('SELECT name FROM events WHERE id = $1', [out.id]);
    expect(rows[0].name).toBe('Fixture X');
  });

  it('rejeita lotação ausente e status desconhecido', async () => {
    await expect(main([])).rejects.toThrow('--capacity');
    await expect(main(['--capacity', '1', '--status', 'open'])).rejects.toThrow('--status');
  });
});
