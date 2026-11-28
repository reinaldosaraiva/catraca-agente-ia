import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hashPassword, loadSessionUser, verifyPassword } from '../../src/auth.js';
import { closePool, getPool } from '../../src/db.js';
import { buildTestApp, cookieFrom, form, loginAs } from '../helpers/app.js';
import { uniqueEmail } from '../helpers/factories.js';

let app: FastifyInstance;

beforeAll(async () => {
  app = await buildTestApp();
});

afterAll(async () => {
  await app.close();
  await closePool();
});

function signup(fields: Record<string, string>) {
  return app.inject({ method: 'POST', url: '/signup', ...form(fields) });
}

describe('hashPassword / verifyPassword', () => {
  it('aceita a senha certa e rejeita a errada', async () => {
    const stored = await hashPassword('segredo123');
    expect(stored).toMatch(/^scrypt\$[^$]+\$[^$]+$/);
    expect(await verifyPassword('segredo123', stored)).toBe(true);
    expect(await verifyPassword('outra', stored)).toBe(false);
  });

  it.each(['', 'plain', 'scrypt$', 'scrypt$abc', 'bcrypt$a$b', 'scrypt$c2FsdA==$Y3VydG8='])(
    'rejeita hash malformado %j',
    async (stored) => {
      expect(await verifyPassword('x', stored)).toBe(false);
    },
  );
});

describe('signup', () => {
  it('cria participante, abre sessão e redireciona para /', async () => {
    const email = uniqueEmail('signup');
    const res = await signup({ name: 'Pessoa', email, password: 'segredo123' });
    expect(res.statusCode).toBe(303);
    expect(res.headers.location).toBe('/');
    const user = await loadSessionUser(cookieFrom(res));
    expect(user).toMatchObject({ email, role: 'participant' });
  });

  it('rejeita e-mail duplicado com 422, inclusive com outra caixa', async () => {
    const email = uniqueEmail('dup');
    expect((await signup({ name: 'A', email, password: 'segredo123' })).statusCode).toBe(303);
    for (const variant of [email, email.toUpperCase()]) {
      const res = await signup({ name: 'B', email: variant, password: 'segredo123' });
      expect(res.statusCode).toBe(422);
      expect(res.body).toContain('Este e-mail já está cadastrado.');
    }
    const { rows } = await getPool().query('SELECT count(*)::int AS n FROM users WHERE lower(email) = $1', [email]);
    expect(rows[0].n).toBe(1);
  });

  it.each([
    [{ name: '', email: 'x@example.com', password: 'segredo123' }, 'Informe o nome.'],
    [{ name: 'X', email: 'invalido', password: 'segredo123' }, 'E-mail inválido.'],
    [{ name: 'X', email: 'curta@example.com', password: '12345' }, 'A senha precisa ter pelo menos 6 caracteres.'],
  ])('valida campos com 422 (%j)', async (fields, message) => {
    const res = await signup(fields);
    expect(res.statusCode).toBe(422);
    expect(res.body).toContain(`<p class="error" data-error>${message}</p>`);
  });
});

describe('login e logout', () => {
  it('organizador vai para /org/events com cookie HttpOnly e SameSite=Lax', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/login',
      ...form({ email: 'org.a@catraca.dev', password: 'catraca123' }),
    });
    expect(res.statusCode).toBe(303);
    expect(res.headers.location).toBe('/org/events');
    const header = String(res.headers['set-cookie']);
    expect(header).toMatch(/^sid=/);
    expect(header).toMatch(/HttpOnly/i);
    expect(header).toMatch(/SameSite=Lax/i);
    expect(header).toMatch(/Max-Age=604800/);
  });

  it('participante vai para /', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/login',
      ...form({ email: 'participante@catraca.dev', password: 'catraca123' }),
    });
    expect(res.headers.location).toBe('/');
  });

  it('senha errada responde 401 com data-error', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/login',
      ...form({ email: 'org.a@catraca.dev', password: 'errada999' }),
    });
    expect(res.statusCode).toBe(401);
    expect(res.body).toContain('<p class="error" data-error>E-mail ou senha inválidos.</p>');
    expect(cookieFrom(res)).toBeUndefined();
  });

  it('logout apaga a sessão e o sid antigo deixa de autenticar', async () => {
    const sid = await loginAs(app, 'participante@catraca.dev', 'catraca123');
    const before = await app.inject({ method: 'GET', url: '/', cookies: { sid } });
    expect(before.body).toContain('data-session-user="participante@catraca.dev"');
    const res = await app.inject({ method: 'POST', url: '/logout', cookies: { sid } });
    expect(res.statusCode).toBe(303);
    expect(res.headers.location).toBe('/');
    const { rowCount } = await getPool().query('SELECT 1 FROM sessions WHERE id = $1', [sid]);
    expect(rowCount).toBe(0);
    const after = await app.inject({ method: 'GET', url: '/', cookies: { sid } });
    expect(after.body).not.toContain('data-session-user=');
  });

  it('logout sem sessão redireciona para /', async () => {
    const res = await app.inject({ method: 'POST', url: '/logout' });
    expect(res.statusCode).toBe(303);
    expect(res.headers.location).toBe('/');
  });
});
