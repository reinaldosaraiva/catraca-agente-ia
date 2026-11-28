// ESQUELETO F01 - substituído por F04; manter o nome do export.
import type { FastifyInstance } from 'fastify';
import { sendPage } from '../html.js';

export async function registerVitrineRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', async (request, reply) =>
    sendPage(reply, 200, { title: 'Catraca', body: '<h1>Catraca</h1>\n<p>Vitrine em construção.</p>', user: request.user }),
  );
}
