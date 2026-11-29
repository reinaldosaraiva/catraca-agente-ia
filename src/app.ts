import cookie from '@fastify/cookie';
import formbody from '@fastify/formbody';
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import { registerAccountRoutes } from './account/routes.js';
import { HEALTHZ_PATH, registerSessionHook } from './auth.js';
import { loadConfig } from './config.js';
import { getPool } from './db.js';
import { registerOrgRoutes } from './events/routes.js';
import { errorMessage, page, sendPage } from './html.js';
import { isPartnerPath, isValidPartnerKey } from './partner/auth.js';
import { registerPartnerRoutes } from './partner/routes.js';
import { registerVitrineRoutes } from './vitrine/routes.js';

const BODY_LIMIT_BYTES = 64 * 1024;

function registerHealthz(app: FastifyInstance): void {
  app.get(HEALTHZ_PATH, async (request, reply) => {
    try {
      await getPool().query('SELECT 1');
      return reply.code(200).send({ ok: true });
    } catch (error) {
      request.log.error({ err: error }, 'healthz: banco indisponível');
      return reply.code(503).send({ ok: false });
    }
  });
}

function registerFallbackHandlers(app: FastifyInstance): void {
  app.setNotFoundHandler((request, reply) =>
    sendPage(reply, 404, { title: 'Não encontrado', body: errorMessage('Página não encontrada.'), user: request.user }),
  );
  app.setErrorHandler((error: { statusCode?: number }, request, reply) => {
    const status = error.statusCode && error.statusCode >= 400 && error.statusCode < 500 ? error.statusCode : 500;
    if (status === 500) request.log.error({ err: error }, 'erro não tratado');
    const message = status === 500 ? 'Erro interno.' : 'Requisição inválida.';
    return sendPage(reply, status, { title: 'Erro', body: errorMessage(message), user: request.user ?? null });
  });
}

// Erros do roteador (URL com %XX inválido) acontecem antes de qualquer hook: a API de parceiros mantém 401/404 JSON.
function frameworkError(partnerKey: string) {
  return (_error: Error, request: FastifyRequest, reply: FastifyReply): void => {
    if (isPartnerPath(request.url)) {
      const authorized = isValidPartnerKey(request.headers['x-api-key'], partnerKey);
      void reply.code(authorized ? 404 : 401).send({ error: authorized ? 'not_found' : 'unauthorized' });
      return;
    }
    void reply.code(400).type('text/html; charset=utf-8').send(page({ title: 'Erro', body: errorMessage('Requisição inválida.') }));
  };
}

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: process.env.NODE_ENV === 'production',
    bodyLimit: BODY_LIMIT_BYTES,
    frameworkErrors: frameworkError(loadConfig().partnerApiKey),
  });
  await app.register(formbody);
  await app.register(cookie);
  registerSessionHook(app);
  registerHealthz(app);
  await registerAccountRoutes(app);
  await registerOrgRoutes(app);
  await registerVitrineRoutes(app);
  await registerPartnerRoutes(app);
  registerFallbackHandlers(app);
  return app;
}
