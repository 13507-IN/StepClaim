import { FastifyInstance } from 'fastify';
import { RunController } from '../controllers/run.controller';
import { authMiddleware } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import {
  endRunSchema,
  locationUpdateSchema,
  runHistoryQuerySchema,
} from '../validators/run.validator';
import { rateLimit } from '../middleware/rateLimit.middleware';

/**
 * Fastify plugin registering run / GPS activity tracking endpoints.
 * All routes in this block require authorization.
 */
export async function runRoutes(fastify: FastifyInstance): Promise<void> {
  const controller = new RunController();

  // Public unauthenticated route snapshot for sharing completed workouts
  fastify.get('/public/:id', { preHandler: [rateLimit(60, 60)] }, controller.publicDetails);

  // Enforce JWT Auth for all runner session endpoints
  fastify.register(async (protectedRoutes) => {
    protectedRoutes.addHook('preHandler', authMiddleware);

    // Start activity session
    protectedRoutes.post('/start', controller.start);

    // Send location trackpoint update via HTTP REST
    protectedRoutes.post('/location', {
      preHandler: [rateLimit(120, 60), validate(locationUpdateSchema, 'body')],
    }, controller.trackpoint);

    // Stop/Commit activity session
    protectedRoutes.post('/end', { preHandler: validate(endRunSchema, 'body') }, controller.end);

    // Retrieve paginated historical runs
    protectedRoutes.get('/history', {
      preHandler: validate(runHistoryQuerySchema, 'query'),
    }, controller.history);

    // Fetch specific run details (by run UUID)
    protectedRoutes.get('/:id', controller.details);
  });
}
export default runRoutes;
