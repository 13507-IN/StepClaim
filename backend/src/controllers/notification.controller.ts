import { FastifyRequest, FastifyReply } from 'fastify';
import { PushService } from '../services/push.service.js';
import { successResponse, errorResponse } from '../utils/response.js';

export class NotificationController {
  private pushService = new PushService();

  vapidPublicKey = async (_request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    try {
      const publicKey = await this.pushService.getPublicKey();
      reply.status(200).send(successResponse({ publicKey }, 'VAPID public key retrieved'));
    } catch (error: any) {
      reply.status(500).send(errorResponse(error.message || 'Failed to retrieve VAPID key'));
    }
  };

  subscribe = async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    try {
      const userId = request.user?.userId;
      if (!userId) {
        reply.status(401).send(errorResponse('Unauthorized'));
        return;
      }

      const body = request.body as {
        endpoint?: string;
        keys?: { p256dh?: string; auth?: string };
      };

      if (!body?.endpoint || !body?.keys?.p256dh || !body?.keys?.auth) {
        reply.status(400).send(errorResponse('Invalid push subscription payload'));
        return;
      }

      await this.pushService.subscribe(
        userId,
        {
          endpoint: body.endpoint,
          keys: {
            p256dh: body.keys.p256dh,
            auth: body.keys.auth,
          },
        },
        request.headers['user-agent'],
      );

      reply.status(200).send(successResponse({ subscribed: true }, 'Push notifications enabled'));
    } catch (error: any) {
      reply.status(500).send(errorResponse(error.message || 'Failed to subscribe'));
    }
  };

  unsubscribe = async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    try {
      const userId = request.user?.userId;
      if (!userId) {
        reply.status(401).send(errorResponse('Unauthorized'));
        return;
      }

      const body = request.body as { endpoint?: string };
      if (!body?.endpoint) {
        reply.status(400).send(errorResponse('Missing subscription endpoint'));
        return;
      }

      await this.pushService.unsubscribe(userId, body.endpoint);
      reply.status(200).send(successResponse({ subscribed: false }, 'Push notifications disabled'));
    } catch (error: any) {
      reply.status(500).send(errorResponse(error.message || 'Failed to unsubscribe'));
    }
  };

  testPush = async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    try {
      const userId = request.user?.userId;
      if (!userId) {
        reply.status(401).send(errorResponse('Unauthorized'));
        return;
      }

      const result = await this.pushService.sendToUser(userId, {
        title: 'Territory Alert Test',
        body: 'Rival alerts are active! You will be notified instantly if someone steals your hex.',
        tag: 'stepclaim-test',
        url: '/battles',
        data: { type: 'TEST', url: '/battles' },
      });

      reply.status(200).send(successResponse(result, 'Test notification dispatched'));
    } catch (error: any) {
      reply.status(500).send(errorResponse(error.message || 'Failed to dispatch test push'));
    }
  };
}
