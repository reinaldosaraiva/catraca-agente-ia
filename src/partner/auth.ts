// Autenticação da API de parceiros por X-Api-Key (spec F05 §6.1).
import { timingSafeEqual } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';

export const PARTNER_PREFIX = '/api/partner';
export const MAX_PARTNER_KEY_LENGTH = 256;
const MAX_URL_LENGTH = 2048;

function decoded(path: string): string {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

function startsWithPrefix(path: string): boolean {
  return path === PARTNER_PREFIX || path.startsWith(`${PARTNER_PREFIX}/`);
}

// O roteador decodifica o caminho antes de casar a rota; a checagem olha o caminho bruto, o decodificado e o
// padrão da rota casada, para que nenhuma grafia alternativa chegue a uma rota de parceiro sem chave.
export function isPartnerPath(url: string, routeUrl?: string): boolean {
  if (routeUrl !== undefined && startsWithPrefix(routeUrl)) return true;
  const path = url.slice(0, MAX_URL_LENGTH).split('?', 1)[0] ?? '';
  return startsWithPrefix(path) || startsWithPrefix(decoded(path));
}

export function isValidPartnerKey(header: string | string[] | undefined, expected: string): boolean {
  if (typeof header !== 'string' || header.length === 0 || header.length > MAX_PARTNER_KEY_LENGTH) return false;
  const given = Buffer.from(header, 'utf8');
  const wanted = Buffer.from(expected, 'utf8');
  if (given.length !== wanted.length) return false;
  return timingSafeEqual(given, wanted);
}

export function partnerAuthHook(expectedKey: string) {
  return async function partnerAuth(request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply | undefined> {
    if (!isPartnerPath(request.url, request.routeOptions.url)) return undefined;
    if (isValidPartnerKey(request.headers['x-api-key'], expectedKey)) return undefined;
    return reply.code(401).send({ error: 'unauthorized' });
  };
}
