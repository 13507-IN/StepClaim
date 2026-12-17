import { FastifyInstance } from 'fastify';
import { NotificationController } from '../controllers/notification.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';

export async function notificationRoutes(fastify: FastifyInstance): Promise<void> {
  const controller = new NotificationController();

  fastify.get('/vapid-public-key', controller.vapidPublicKey);
  fastify.post('/send-targeted', controller.sendTargeted);

  fastify.register(async (protectedRoutes) => {
    protectedRoutes.addHook('preHandler', authMiddleware);
    protectedRoutes.post('/subscribe', controller.subscribe);
    protectedRoutes.delete('/subscribe', controller.unsubscribe);
    protectedRoutes.post('/test', controller.testPush);
    protectedRoutes.get('/rivals', controller.rivals);
    protectedRoutes.post('/challenge', controller.challenge);
  });
}

export default notificationRoutes;
