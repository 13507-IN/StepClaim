import webpush from 'web-push';
import { prisma } from '../config/database.js';
import { redis } from '../config/redis.js';
import { io } from '../socket/index.js';

export interface PushNotificationPayload {
  title: string;
  body: string;
  tag?: string;
  url?: string;
  data?: Record<string, unknown>;
}

const memoryStealThrottle = new Map<string, number>();

export class PushService {
  private static vapidReadyPromise: Promise<{ publicKey: string; privateKey: string }> | null = null;

  /**
   * Resolves VAPID keys from environment variables or persists an auto-generated
   * keypair in Postgres so Web Push works seamlessly across restarts without manual config.
   */
  private async ensureVapidKeys(): Promise<{ publicKey: string; privateKey: string }> {
    if (PushService.vapidReadyPromise) {
      return PushService.vapidReadyPromise;
    }

    PushService.vapidReadyPromise = (async () => {
      const envPub = process.env.VAPID_PUBLIC_KEY?.trim();
      const envPriv = process.env.VAPID_PRIVATE_KEY?.trim();
      const subject = process.env.VAPID_SUBJECT?.trim() || 'mailto:support@stepclaim.app';

      if (envPub && envPriv) {
        webpush.setVapidDetails(subject, envPub, envPriv);
        return { publicKey: envPub, privateKey: envPriv };
      }

      const existing = await prisma.pushConfig.findUnique({ where: { id: 'vapid' } });
      if (existing) {
        webpush.setVapidDetails(subject, existing.publicKey, existing.privateKey);
        return { publicKey: existing.publicKey, privateKey: existing.privateKey };
      }

      const generated = webpush.generateVAPIDKeys();
      const saved = await prisma.pushConfig.upsert({
        where: { id: 'vapid' },
        update: {},
        create: {
          id: 'vapid',
          publicKey: generated.publicKey,
          privateKey: generated.privateKey,
        },
      });

      webpush.setVapidDetails(subject, saved.publicKey, saved.privateKey);
      return { publicKey: saved.publicKey, privateKey: saved.privateKey };
    })().catch((err) => {
      PushService.vapidReadyPromise = null;
      throw err;
    });

    return PushService.vapidReadyPromise;
  }

  async getPublicKey(): Promise<string> {
    const keys = await this.ensureVapidKeys();
    return keys.publicKey;
  }

  async subscribe(
    userId: string,
    subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
    userAgent?: string,
  ) {
    return prisma.pushSubscription.upsert({
      where: { endpoint: subscription.endpoint },
      update: {
        userId,
        p256dh: subscription.keys.p256dh,
        auth: subscription.keys.auth,
        userAgent: userAgent?.slice(0, 255) || null,
      },
      create: {
        userId,
        endpoint: subscription.endpoint,
        p256dh: subscription.keys.p256dh,
        auth: subscription.keys.auth,
        userAgent: userAgent?.slice(0, 255) || null,
      },
    });
  }

  async unsubscribe(userId: string, endpoint: string) {
    await prisma.pushSubscription.deleteMany({
      where: { userId, endpoint },
    });
  }

  async sendToUser(
    userId: string,
    payload: PushNotificationPayload,
  ): Promise<{ sent: number; failed: number }> {
    const subscriptions = await prisma.pushSubscription.findMany({
      where: { userId },
    });

    if (subscriptions.length === 0) {
      return { sent: 0, failed: 0 };
    }

    await this.ensureVapidKeys();
    const jsonPayload = JSON.stringify(payload);

    let sent = 0;
    let failed = 0;

    await Promise.all(
      subscriptions.map(async (sub) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: {
                p256dh: sub.p256dh,
                auth: sub.auth,
              },
            },
            jsonPayload,
            { TTL: 3600 },
          );
          sent += 1;
        } catch (err: any) {
          failed += 1;
          const statusCode = err?.statusCode;
          // Remove expired or revoked push subscriptions
          if (statusCode === 404 || statusCode === 410) {
            await prisma.pushSubscription
              .delete({ where: { id: sub.id } })
              .catch(() => {});
          }
        }
      }),
    );

    return { sent, failed };
  }

  /**
   * Sends a real-time Socket.IO toast + Web Push notification when a rival
   * steals one or more of a user's home hexes, inviting them to reclaim for 2x XP.
   */
  async notifyTerritoryStolen(params: {
    defenderId: string;
    attackerId: string;
    attackerUsername: string;
    gridId: string;
    sectorName: string;
    hexCount?: number;
  }): Promise<void> {
    const { defenderId, attackerId, attackerUsername, gridId, sectorName, hexCount = 1 } = params;
    if (!defenderId || defenderId === attackerId) return;

    const targetUrl = `/run?reclaim=${encodeURIComponent(gridId)}`;
    const body =
      hexCount > 1
        ? `${attackerUsername} just took ${hexCount} of your ${sectorName} hexes — reclaim them for 2x XP!`
        : `${attackerUsername} just took your ${sectorName} hex — reclaim it for 2x XP!`;

    // 1. Always emit live Socket.IO alert to the defender's personal room if online
    io?.to(`user:${defenderId}`).emit('TERRITORY_STOLEN', {
      gridId,
      sectorName,
      attackerId,
      attackerUsername,
      hexCount,
      message: body,
      url: targetUrl,
      createdAt: new Date().toISOString(),
    });

    // 2. Throttle Web Push per (attacker, defender) for 25s so crossing adjacent hexes doesn't spam
    const throttleKey = `push_stolen:${attackerId}:${defenderId}`;
    let allowed = false;
    try {
      allowed = (await redis.set(throttleKey, '1', 'EX', 25, 'NX')) === 'OK';
    } catch {
      const now = Date.now();
      const prev = memoryStealThrottle.get(throttleKey) ?? 0;
      if (now - prev >= 25_000) {
        memoryStealThrottle.set(throttleKey, now);
        allowed = true;
      }
    }

    if (!allowed) return;

    await this.sendToUser(defenderId, {
      title: 'Territory Stolen!',
      body,
      tag: `stolen-${attackerId}-${gridId}`,
      url: targetUrl,
      data: {
        type: 'TERRITORY_STOLEN',
        gridId,
        sectorName,
        attackerUsername,
        url: targetUrl,
      },
    });
  }
}
