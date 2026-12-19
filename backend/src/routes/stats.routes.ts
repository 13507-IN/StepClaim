import { FastifyInstance } from 'fastify';
import { StatsController } from '../controllers/stats.controller.js';
import { rateLimit } from '../middleware/rateLimit.middleware.js';

export async function statsRoutes(fastify: FastifyInstance): Promise<void> {
  const controller = new StatsController();

  fastify.get('/community', { preHandler: [rateLimit(60, 60)] }, controller.community);
}

export default statsRoutes;
