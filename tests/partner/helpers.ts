import type { FastifyInstance, LightMyRequestResponse } from 'fastify';

export const KEY = 'catraca-partner-key-2026';
export const APPROVE_FAST = '4000000000000001';
export const DECLINE_SLOW = '4000000000000004';

export function purchaseBody(cardNumber = APPROVE_FAST, buyerEmail = 'buyer@example.com'): string {
  return JSON.stringify({ buyerEmail, cardNumber });
}

export function api(
  app: FastifyInstance,
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  url: string,
  opts: { key?: string | null; body?: string; contentType?: string } = {},
): Promise<LightMyRequestResponse> {
  const headers: Record<string, string> = {};
  const key = opts.key === undefined ? KEY : opts.key;
  if (key !== null) headers['x-api-key'] = key;
  if (opts.body !== undefined) headers['content-type'] = opts.contentType ?? 'application/json';
  return app.inject({ method, url, headers, payload: opts.body });
}

export function buy(app: FastifyInstance, eventId: string, cardNumber = APPROVE_FAST): Promise<LightMyRequestResponse> {
  return api(app, 'POST', `/api/partner/events/${eventId}/purchases`, { body: purchaseBody(cardNumber) });
}
