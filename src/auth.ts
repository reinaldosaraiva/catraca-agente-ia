import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';
import type {} from '@fastify/cookie';
import type { FastifyInstance, FastifyReply, FastifyRequest, preHandlerAsyncHookHandler } from 'fastify';
import { getPool, type Queryable } from './db.js';
import type { SessionUser, UserRole } from './domain.js';
import { errorMessage, sendPage } from './html.js';
import { isPartnerPath } from './partner/auth.js';

declare module 'fastify' {
  interface FastifyRequest {
    user: SessionUser | null;
  }
}

export const SESSION_COOKIE = 'sid';
export const SESSION_TTL_SECONDS = 604800;

const SCRYPT_PARAMS: Readonly<ScryptOptions> = Object.freeze({ N: 16384, r: 8, p: 1 });
const SCRYPT_KEYLEN = 64;
const SALT_BYTES = 16;
const SESSION_ID_BYTES = 32;
const MAX_SESSION_ID_LENGTH = 64;
// O healthcheck não depende de sessão: com o banco fora, ele precisa responder 503, não 500 vindo deste hook.
export const HEALTHZ_PATH = '/healthz';

function scryptAsync(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, SCRYPT_KEYLEN, SCRYPT_PARAMS, (error, key) => (error ? reject(error) : resolve(key)));
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const key = await scryptAsync(password, salt);
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt' || !parts[1] || !parts[2]) return false;
  const salt = Buffer.from(parts[1], 'base64');
  const expected = Buffer.from(parts[2], 'base64');
  if (expected.length !== SCRYPT_KEYLEN) return false;
  const actual = await scryptAsync(password, salt);
  return timingSafeEqual(actual, expected);
}

export async function createSession(userId: string, q: Queryable = getPool()): Promise<string> {
  const id = randomBytes(SESSION_ID_BYTES).toString('base64url');
  await q.query(
    "INSERT INTO sessions (id, user_id, expires_at) VALUES ($1, $2, now() + make_interval(secs => $3))",
    [id, userId, SESSION_TTL_SECONDS],
  );
  return id;
}

export async function destroySession(sessionId: string, q: Queryable = getPool()): Promise<void> {
  await q.query('DELETE FROM sessions WHERE id = $1', [sessionId]);
}

export async function loadSessionUser(
  sessionId: string | undefined,
  q: Queryable = getPool(),
): Promise<SessionUser | null> {
  if (!sessionId || sessionId.length > MAX_SESSION_ID_LENGTH) return null;
  const { rows } = await q.query<SessionUser>(
    `SELECT u.id, u.name, u.email, u.role
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.id = $1 AND s.expires_at > now()`,
    [sessionId],
  );
  return rows[0] ?? null;
}

// A API de parceiros autentica só por X-Api-Key: sem sessão ali, nenhuma consulta ao banco precede o 401.
export function needsSession(url: string, routeUrl: string | undefined): boolean {
  return routeUrl !== HEALTHZ_PATH && !isPartnerPath(url, routeUrl);
}

export function registerSessionHook(app: FastifyInstance): void {
  app.decorateRequest('user', null);
  app.addHook('onRequest', async (request) => {
    if (!needsSession(request.url, request.routeOptions.url)) return;
    request.user = await loadSessionUser(request.cookies[SESSION_COOKIE]);
  });
}

function denyAccess(request: FastifyRequest, reply: FastifyReply): FastifyReply {
  return sendPage(reply, 403, {
    title: 'Acesso restrito',
    body: errorMessage('Acesso restrito.'),
    user: request.user,
  });
}

export function requireRole(role: UserRole | UserRole[]): preHandlerAsyncHookHandler {
  const allowed: readonly UserRole[] = Array.isArray(role) ? [...role] : [role];
  return async function roleGuard(request, reply) {
    if (!request.user) return reply.redirect('/login', 303);
    if (!allowed.includes(request.user.role)) return denyAccess(request, reply);
    return undefined;
  };
}
