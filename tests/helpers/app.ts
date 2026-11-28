import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import { buildApp } from '../../src/app.js';
import { SESSION_COOKIE } from '../../src/auth.js';

export async function buildTestApp(): Promise<FastifyInstance> {
  const app = await buildApp();
  await app.ready();
  return app;
}

export function cookieFrom(res: LightMyRequestResponse, name = SESSION_COOKIE): string | undefined {
  return res.cookies.find((c) => c.name === name)?.value;
}

export function form(fields: Record<string, string>): { payload: string; headers: Record<string, string> } {
  return {
    payload: new URLSearchParams(fields).toString(),
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
  };
}

// Faz login por HTTP e devolve o valor do cookie sid.
export async function loginAs(app: FastifyInstance, email: string, password: string): Promise<string> {
  const res = await app.inject({ method: 'POST', url: '/login', ...form({ email, password }) });
  const sid = cookieFrom(res);
  if (res.statusCode !== 303 || !sid) throw new Error(`login falhou para ${email}: ${res.statusCode}`);
  return sid;
}
