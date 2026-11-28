// ESQUELETO F01 - substituído por F02; manter o nome do export.
import type { FastifyInstance } from 'fastify';
import { requireRole } from '../auth.js';
import { sendPage } from '../html.js';

export async function registerOrgRoutes(app: FastifyInstance): Promise<void> {
  app.get('/org/events', { preHandler: requireRole('organizer') }, async (request, reply) =>
    sendPage(reply, 200, { title: 'Área do organizador', body: '<h1>Área do organizador</h1>', user: request.user }),
  );
}
