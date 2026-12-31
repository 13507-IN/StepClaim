import webpush from 'web-push';
import { prisma } from '../config/database.js';
import { redis } from '../config/redis.js';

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
      const subject = process.env.VAPID_SUBJECT?.trim() || 'mailto:rishirajnatj@gmail.com';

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
    const { io } = await import('../socket/index.js');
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

  /**
   * Sends a 1-on-1 race challenge push + real-time Socket.IO notification to a rival.
   */
  async sendRaceChallenge(params: {
    challengerId: string;
    challengerUsername: string;
    targetUsernameOrId: string;
  }): Promise<{ deliveredPush: number; targetUsername: string }> {
    const { challengerId, challengerUsername, targetUsernameOrId } = params;
    const cleanTarget = targetUsernameOrId.trim();
    if (!cleanTarget) {
      throw new Error('Target username is required');
    }

    const target = await prisma.user.findFirst({
      where: {
        OR: [
          { id: cleanTarget },
          { username: { equals: cleanTarget, mode: 'insensitive' } },
        ],
      },
      select: { id: true, username: true },
    });

    if (!target) {
      throw new Error('Player not found');
    }
    if (target.id === challengerId) {
      throw new Error('You cannot challenge yourself');
    }

    const throttleKey = `race_challenge:${challengerId}:${target.id}`;
    let allowed = false;
    try {
      allowed = (await redis.set(throttleKey, '1', 'EX', 60 * 20, 'NX')) === 'OK';
    } catch {
      const now = Date.now();
      const prev = memoryStealThrottle.get(throttleKey) ?? 0;
      if (now - prev >= 20 * 60 * 1000) {
        memoryStealThrottle.set(throttleKey, now);
        allowed = true;
      }
    }

    if (!allowed) {
      throw new Error(`You already challenged ${target.username} recently. Try again in 20 minutes.`);
    }

    const message = `${challengerUsername} challenged you to a turf race! Start a Live Run now and claim the most hexes.`;

    const { io } = await import('../socket/index.js');
    io?.to(`user:${target.id}`).emit('RACE_CHALLENGE', {
      challengerId,
      challengerUsername,
      message,
      url: '/run',
      createdAt: new Date().toISOString(),
    });

    const pushRes = await this.sendToUser(target.id, {
      title: `Race Challenge from @${challengerUsername}!`,
      body: message,
      tag: `race-challenge-${challengerId}`,
      url: '/run',
      data: {
        type: 'RACE_CHALLENGE',
        challengerId,
        challengerUsername,
        url: '/run',
      },
    });

    return {
      deliveredPush: pushRes.sent,
      targetUsername: target.username,
    };
  }

  /**
   * Lists top active rivals/racers so users can challenge them to a turf race.
   */
  async listChallengeableRivals(excludeUserId: string, limit = 15) {
    const users = await prisma.user.findMany({
      where: { id: { not: excludeUserId } },
      orderBy: [{ territoryCount: 'desc' }, { xp: 'desc' }],
      take: Math.min(Math.max(limit, 1), 30),
      select: {
        id: true,
        username: true,
        level: true,
        xp: true,
        territoryCount: true,
        _count: { select: { pushSubscriptions: true } },
      },
    });

    return users.map((u) => ({
      id: u.id,
      username: u.username,
      level: u.level,
      xp: u.xp,
      territoryCount: u.territoryCount,
      canPush: u._count.pushSubscriptions > 0,
    }));
  }

  /**
   * Dispatches a targeted motivational/race Web Push campaign to a chosen audience segment.
   */
  async sendTargetedCampaign(params: {
    segment: 'all_subscribed' | 'streak_at_risk' | 'bounty_holders' | 'inactive_runners' | 'specific_user';
    title: string;
    body: string;
    url?: string;
    targetUsername?: string;
  }): Promise<{ targetedUsers: number; sent: number; failed: number }> {
    const { segment, title, body, url = '/run', targetUsername } = params;
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const inactiveCutoff = new Date(now.getTime() - 48 * 60 * 60 * 1000);

    let candidates: {
      id: string;
      username: string;
      streak: number;
      territoryCount: number;
      _count: { defendedBattles: number };
    }[] = [];

    if (segment === 'specific_user') {
      if (!targetUsername?.trim()) {
        throw new Error('targetUsername is required for specific_user segment');
      }
      candidates = await prisma.user.findMany({
        where: {
          username: { equals: targetUsername.trim(), mode: 'insensitive' },
          pushSubscriptions: { some: {} },
        },
        select: {
          id: true,
          username: true,
          streak: true,
          territoryCount: true,
          _count: { select: { defendedBattles: { where: { bountyActive: true } } } },
        },
      });
    } else if (segment === 'bounty_holders') {
      candidates = await prisma.user.findMany({
        where: {
          pushSubscriptions: { some: {} },
          defendedBattles: { some: { bountyActive: true } },
        },
        select: {
          id: true,
          username: true,
          streak: true,
          territoryCount: true,
          _count: { select: { defendedBattles: { where: { bountyActive: true } } } },
        },
      });
    } else if (segment === 'streak_at_risk') {
      candidates = await prisma.user.findMany({
        where: {
          pushSubscriptions: { some: {} },
          streak: { gte: 1 },
          runs: { none: { startTime: { gte: todayStart } } },
        },
        select: {
          id: true,
          username: true,
          streak: true,
          territoryCount: true,
          _count: { select: { defendedBattles: { where: { bountyActive: true } } } },
        },
      });
    } else if (segment === 'inactive_runners') {
      candidates = await prisma.user.findMany({
        where: {
          pushSubscriptions: { some: {} },
          runs: { none: { startTime: { gte: inactiveCutoff } } },
        },
        select: {
          id: true,
          username: true,
          streak: true,
          territoryCount: true,
          _count: { select: { defendedBattles: { where: { bountyActive: true } } } },
        },
      });
    } else {
      candidates = await prisma.user.findMany({
        where: { pushSubscriptions: { some: {} } },
        select: {
          id: true,
          username: true,
          streak: true,
          territoryCount: true,
          _count: { select: { defendedBattles: { where: { bountyActive: true } } } },
        },
      });
    }

    let sent = 0;
    let failed = 0;

    const interpolate = (tpl: string, u: (typeof candidates)[0]) =>
      tpl
        .replace(/\{\{username\}\}/g, u.username)
        .replace(/\{\{streak\}\}/g, String(u.streak))
        .replace(/\{\{territories\}\}/g, String(u.territoryCount))
        .replace(/\{\{bounties\}\}/g, String(u._count.defendedBattles));

    await Promise.all(
      candidates.map(async (u) => {
        const res = await this.sendToUser(u.id, {
          title: interpolate(title, u),
          body: interpolate(body, u),
          tag: `campaign-${segment}`,
          url,
          data: { type: 'RACE_MOTIVATION', segment, url },
        });
        sent += res.sent;
        failed += res.failed;
      }),
    );

    return {
      targetedUsers: candidates.length,
      sent,
      failed,
    };
  }

  /**
   * Periodic automated motivation pass (at most 1 nudge per 20h per user) for
   * streak-at-risk runners and players with active 2x reclaim bounties.
   */
  async runAutomatedMotivationPass(): Promise<void> {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const subscribedUsers = await prisma.user.findMany({
      where: { pushSubscriptions: { some: {} } },
      select: {
        id: true,
        username: true,
        streak: true,
        _count: {
          select: {
            defendedBattles: { where: { bountyActive: true } },
            runs: { where: { startTime: { gte: todayStart } } },
          },
        },
      },
      take: 200,
    });

    for (const u of subscribedUsers) {
      const bountyCount = u._count.defendedBattles;
      const ranToday = u._count.runs > 0;
      if (bountyCount === 0 && (u.streak < 1 || ranToday)) continue;

      const nudgeKey = `motivation_nudge:${u.id}`;
      let allowed = false;
      try {
        allowed = (await redis.set(nudgeKey, '1', 'EX', 60 * 60 * 20, 'NX')) === 'OK';
      } catch {
        const prev = memoryStealThrottle.get(nudgeKey) ?? 0;
        if (Date.now() - prev >= 20 * 60 * 60 * 1000) {
          memoryStealThrottle.set(nudgeKey, Date.now());
          allowed = true;
        }
      }
      if (!allowed) continue;

      if (bountyCount > 0) {
        await this.sendToUser(u.id, {
          title: '2x XP Reclaim Race Waiting!',
          body: `${u.username}, ${bountyCount} of your hexes are held by rivals. Step out now to reclaim them for 2x XP!`,
          tag: 'auto-bounty-nudge',
          url: '/battles',
          data: { type: 'RACE_MOTIVATION', url: '/battles' },
        });
      } else {
        await this.sendToUser(u.id, {
          title: `Protect Your ${u.streak}-Day Streak!`,
          body: `Quick race reminder: walk or run 1 km today to lock in your streak and claim fresh hexes.`,
          tag: 'auto-streak-nudge',
          url: '/run',
          data: { type: 'RACE_MOTIVATION', url: '/run' },
        });
      }
    }
  }

  startMotivationScheduler(): () => void {
    const initialTimer = setTimeout(() => {
      void this.runAutomatedMotivationPass().catch(() => {});
    }, 2 * 60 * 1000);
    const interval = setInterval(() => {
      void this.runAutomatedMotivationPass().catch(() => {});
    }, 2 * 60 * 60 * 1000);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }
}
