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

  /**
   * Lists top active rivals so users can send 1-on-1 race challenges.
   */
  rivals = async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    try {
      const userId = request.user?.userId;
      if (!userId) {
        reply.status(401).send(errorResponse('Unauthorized'));
        return;
      }
      const rivals = await this.pushService.listChallengeableRivals(userId, 15);
      reply.status(200).send(successResponse(rivals, 'Rivals retrieved'));
    } catch (error: any) {
      reply.status(500).send(errorResponse(error.message || 'Failed to load rivals'));
    }
  };

  /**
   * Send a 1-on-1 race challenge push + live socket alert to another runner.
   */
  challenge = async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    try {
      const userId = request.user?.userId;
      const username = request.user?.username || 'A racer';
      if (!userId) {
        reply.status(401).send(errorResponse('Unauthorized'));
        return;
      }

      const { targetUsername, targetUserId } = (request.body || {}) as {
        targetUsername?: string;
        targetUserId?: string;
      };
      const target = targetUsername || targetUserId;
      if (!target) {
        reply.status(400).send(errorResponse('targetUsername or targetUserId is required'));
        return;
      }

      const result = await this.pushService.sendRaceChallenge({
        challengerId: userId,
        challengerUsername: username,
        targetUsernameOrId: target,
      });

      reply.status(200).send(successResponse(result, `Race challenge sent to ${result.targetUsername}`));
    } catch (error: any) {
      reply.status(400).send(errorResponse(error.message || 'Failed to send race challenge'));
    }
  };

  /**
   * Targeted campaign dispatch (for admins/organizers via ADMIN_API_KEY or ADMIN_EMAILS).
   */
  sendTargeted = async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    try {
      const adminKey = process.env.ADMIN_API_KEY?.trim();
      const providedKey = request.headers['x-admin-key'];
      const adminEmails = (process.env.ADMIN_EMAILS || '')
        .split(',')
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean);

      const isAdminKeyValid = Boolean(adminKey && providedKey === adminKey);
      let isAdminUser = false;

      if (!isAdminKeyValid && adminEmails.length > 0) {
        const authHeader = request.headers.authorization;
        const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
        if (token) {
          const { verifyAccessToken } = await import('../utils/jwt.js');
          const { prisma } = await import('../config/database.js');
          const decoded = verifyAccessToken(token);
          if (decoded?.userId) {
            const u = await prisma.user.findUnique({
              where: { id: decoded.userId },
              select: { email: true },
            });
            isAdminUser = Boolean(u?.email && adminEmails.includes(u.email.toLowerCase()));
          }
        }
      }

      const isDev = process.env.NODE_ENV === 'development';

      if (!isAdminKeyValid && !isAdminUser && !isDev) {
        reply.status(403).send(errorResponse('Admin authorization required for targeted broadcasts'));
        return;
      }

      const body = (request.body || {}) as {
        segment?: 'all_subscribed' | 'streak_at_risk' | 'bounty_holders' | 'inactive_runners' | 'specific_user';
        title?: string;
        message?: string;
        body?: string;
        url?: string;
        targetUsername?: string;
      };

      const notifBody = body.body || body.message;
      if (!body.title || !notifBody) {
        reply.status(400).send(errorResponse('title and body are required'));
        return;
      }

      const segment = body.segment || 'all_subscribed';
      const result = await this.pushService.sendTargetedCampaign({
        segment,
        title: body.title,
        body: notifBody,
        url: body.url || '/run',
        targetUsername: body.targetUsername,
      });

      reply.status(200).send(successResponse(result, 'Targeted campaign dispatched'));
    } catch (error: any) {
      reply.status(400).send(errorResponse(error.message || 'Failed to dispatch campaign'));
    }
  };
}
