import type { FastifyInstance, FastifyReply } from 'fastify';
import { SESSION_COOKIE, SESSION_TTL_SECONDS, createSession, destroySession, hashPassword, verifyPassword } from '../auth.js';
import { getPool } from '../db.js';
import type { SessionUser, UserRole } from '../domain.js';
import { MAX_EMAIL_LENGTH, isValidEmail, normalizeEmail } from '../format.js';
import { errorMessage, esc, sendPage } from '../html.js';
import { newId } from '../ids.js';

const MIN_PASSWORD_LENGTH = 6;
const MAX_NAME_LENGTH = 200;
const MAX_PASSWORD_LENGTH = 1024;
const UNIQUE_VIOLATION = '23505';
const EMAIL_UNIQUE_INDEX = 'users_email_lower_uq';
const LOGIN_FAILED = 'E-mail ou senha inválidos.';
// Hash descartável: e-mail inexistente também paga o custo do scrypt (não revela contas pelo tempo).
const DUMMY_HASH_PROMISE = hashPassword('conta-inexistente');

type FormBody = Record<string, unknown> | undefined;

interface SignupInput {
  name: string;
  email: string;
  password: string;
}

const COOKIE_OPTIONS = Object.freeze({
  path: '/',
  httpOnly: true,
  sameSite: 'lax' as const,
  maxAge: SESSION_TTL_SECONDS,
});

function field(body: FormBody, name: string): string {
  const value = body?.[name];
  return typeof value === 'string' ? value : '';
}

function signupForm(values: Partial<SignupInput>, error?: string): string {
  return `<h1>Criar conta</h1>
${error ? errorMessage(error) : ''}
<form method="post" action="/signup">
<label>Nome <input name="name" value="${esc(values.name)}" required></label>
<label>E-mail <input name="email" type="email" value="${esc(values.email)}" required></label>
<label>Senha <input name="password" type="password" required minlength="${MIN_PASSWORD_LENGTH}"></label>
<button type="submit">Criar conta</button>
</form>`;
}

function loginForm(email: string, error?: string): string {
  return `<h1>Entrar</h1>
${error ? errorMessage(error) : ''}
<form method="post" action="/login">
<label>E-mail <input name="email" type="email" value="${esc(email)}" required></label>
<label>Senha <input name="password" type="password" required></label>
<button type="submit">Entrar</button>
</form>`;
}

function validateSignup(input: SignupInput): string | null {
  if (!input.name || input.name.length > MAX_NAME_LENGTH) return 'Informe o nome.';
  if (!isValidEmail(input.email)) return 'E-mail inválido.';
  if (input.password.length < MIN_PASSWORD_LENGTH || input.password.length > MAX_PASSWORD_LENGTH) {
    return 'A senha precisa ter pelo menos 6 caracteres.';
  }
  return null;
}

async function insertParticipant(input: SignupInput): Promise<SessionUser | null> {
  const user: SessionUser = { id: newId('usr'), name: input.name, email: input.email, role: 'participant' };
  const passwordHash = await hashPassword(input.password);
  try {
    await getPool().query(
      'INSERT INTO users (id, name, email, password_hash, role) VALUES ($1, $2, $3, $4, $5)',
      [user.id, user.name, user.email, passwordHash, user.role],
    );
    return user;
  } catch (error) {
    const pgError = error as { code?: string; constraint?: string };
    if (pgError.code === UNIQUE_VIOLATION && pgError.constraint === EMAIL_UNIQUE_INDEX) return null;
    throw error;
  }
}

async function startSession(reply: FastifyReply, userId: string, location: string): Promise<FastifyReply> {
  const sessionId = await createSession(userId);
  return reply.setCookie(SESSION_COOKIE, sessionId, COOKIE_OPTIONS).redirect(location, 303);
}

async function handleSignup(body: FormBody, reply: FastifyReply): Promise<FastifyReply> {
  const input: SignupInput = {
    name: field(body, 'name').trim(),
    email: normalizeEmail(field(body, 'email')),
    password: field(body, 'password'),
  };
  const invalid = validateSignup(input);
  if (invalid) return sendPage(reply, 422, { title: 'Criar conta', body: signupForm(input, invalid) });
  const user = await insertParticipant(input); // índice único em lower(email) decide o duplicado
  if (!user) {
    return sendPage(reply, 422, { title: 'Criar conta', body: signupForm(input, 'Este e-mail já está cadastrado.') });
  }
  return startSession(reply, user.id, '/');
}

async function findCredentials(email: string): Promise<{ id: string; role: UserRole; password_hash: string } | null> {
  const { rows } = await getPool().query<{ id: string; role: UserRole; password_hash: string }>(
    'SELECT id, role, password_hash FROM users WHERE lower(email) = lower($1)',
    [email],
  );
  return rows[0] ?? null;
}

function loginFailed(reply: FastifyReply, email: string): FastifyReply {
  return sendPage(reply, 401, { title: 'Entrar', body: loginForm(email, LOGIN_FAILED) });
}

async function handleLogin(body: FormBody, reply: FastifyReply): Promise<FastifyReply> {
  const email = normalizeEmail(field(body, 'email'));
  const password = field(body, 'password');
  // Entrada acima do limite nunca é credencial válida: recusa antes de consultar o banco ou pagar o scrypt.
  if (email.length > MAX_EMAIL_LENGTH || password.length > MAX_PASSWORD_LENGTH) return loginFailed(reply, email);
  const found = email ? await findCredentials(email) : null;
  const passwordOk = await verifyPassword(password, found?.password_hash ?? (await DUMMY_HASH_PROMISE));
  if (!found || !passwordOk) return loginFailed(reply, email);
  return startSession(reply, found.id, found.role === 'organizer' ? '/org/events' : '/');
}

export async function registerAccountRoutes(app: FastifyInstance): Promise<void> {
  app.get('/signup', async (request, reply) =>
    sendPage(reply, 200, { title: 'Criar conta', body: signupForm({}), user: request.user }),
  );
  app.post('/signup', async (request, reply) => handleSignup(request.body as FormBody, reply));
  app.get('/login', async (request, reply) =>
    sendPage(reply, 200, { title: 'Entrar', body: loginForm(''), user: request.user }),
  );
  app.post('/login', async (request, reply) => handleLogin(request.body as FormBody, reply));
  app.post('/logout', async (request, reply) => {
    const sessionId = request.cookies[SESSION_COOKIE];
    if (sessionId) await destroySession(sessionId);
    return reply.clearCookie(SESSION_COOKIE, { path: '/' }).redirect('/', 303);
  });
}
