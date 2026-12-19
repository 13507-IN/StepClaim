import { FastifyRequest, FastifyReply } from 'fastify';
import { prisma } from '../config/database.js';
import { getOnlineUserCount } from '../socket/handlers.js';
import { successResponse, errorResponse } from '../utils/response.js';

interface CachedCommunityMetrics {
  signedUpUsers: number;
  activeToday: number;
  totalTerritoriesClaimed: number;
  totalRunsCompleted: number;
  cachedAt: number;
}

let cachedMetrics: CachedCommunityMetrics | null = null;
const CACHE_TTL_MS = 15_000;

export class StatsController {
  /**
   * Public community growth & live activity metrics for the landing page and dashboard.
   */
  community = async (_request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    try {
      const now = Date.now();
      if (!cachedMetrics || now - cachedMetrics.cachedAt >= CACHE_TTL_MS) {
        const dayAgo = new Date(now - 24 * 60 * 60 * 1000);

        const [
          signedUpUsers,
          totalTerritoriesClaimed,
          totalRunsCompleted,
          recentRunUsers,
          recentTerritoryUsers,
        ] = await Promise.all([
          prisma.user.count(),
          prisma.territory.count(),
          prisma.run.count(),
          prisma.run.findMany({
            where: { startTime: { gte: dayAgo } },
            distinct: ['userId'],
            select: { userId: true },
          }),
          prisma.territory.findMany({
            where: { lastActivity: { gte: dayAgo }, ownerId: { not: null } },
            distinct: ['ownerId'],
            select: { ownerId: true },
          }),
        ]);

        const active24hSet = new Set<string>();
        for (const r of recentRunUsers) active24hSet.add(r.userId);
        for (const t of recentTerritoryUsers) {
          if (t.ownerId) active24hSet.add(t.ownerId);
        }

        cachedMetrics = {
          signedUpUsers,
          activeToday: active24hSet.size,
          totalTerritoriesClaimed,
          totalRunsCompleted,
          cachedAt: now,
        };
      }

      const onlineNow = getOnlineUserCount();

      reply.status(200).send(
        successResponse(
          {
            signedUpUsers: cachedMetrics.signedUpUsers,
            onlineNow,
            activeToday: Math.max(cachedMetrics.activeToday, onlineNow),
            totalTerritoriesClaimed: cachedMetrics.totalTerritoriesClaimed,
            totalRunsCompleted: cachedMetrics.totalRunsCompleted,
            updatedAt: new Date(cachedMetrics.cachedAt).toISOString(),
          },
          'Community stats retrieved successfully',
        ),
      );
    } catch (error: any) {
      reply.status(500).send(errorResponse(error?.message || 'Failed to fetch community stats'));
    }
  };
}
