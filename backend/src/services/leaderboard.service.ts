import { FriendRepository } from '../repositories/friend.repository.js';
import { redis } from '../config/redis.js';
import { prisma } from '../config/database.js';
import { PAGINATION } from '../config/constants.js';
import type { GetLeaderboardInput } from '../validators/leaderboard.validator.js';

type Metric = GetLeaderboardInput['type'];
type Period = GetLeaderboardInput['period'];

const profile = { id: true, username: true, avatarUrl: true, level: true } as const;
const sortField = { XP: 'xp', DISTANCE: 'totalDistance', TERRITORIES: 'territoryCount' } as const;

export class LeaderboardService {
  private friendRepo = new FriendRepository();

  async getLeaderboard(
    userId: string,
    type: Metric,
    period: Period,
    limit: number = PAGINATION.DEFAULT_PAGE_SIZE,
    page = 1,
  ) {
    limit = Math.min(Math.max(Math.trunc(limit) || PAGINATION.DEFAULT_PAGE_SIZE, 1), PAGINATION.MAX_PAGE_SIZE);
    page = Math.min(Math.max(Math.trunc(page) || 1, 1), PAGINATION.MAX_PAGE);
    const skip = (page - 1) * limit;

    // Never share friend lists between users. Only the first public page is cached.
    const cacheKey = page === 1 && period !== 'FRIENDS'
      ? `leaderboard:v2:${period.toLowerCase()}:${type}:${limit}:${page}`
      : null;
    if (cacheKey) {
      try {
        const cached = await redis.get(cacheKey);
        if (cached) {
          const rows = JSON.parse(cached);
          if (Array.isArray(rows)) return rows;
        }
      } catch {
        // An unavailable cache or invalid JSON is a cache miss.
      }
    }

    const rankings = period === 'WEEKLY' || period === 'MONTHLY'
      ? await this.periodRankings(type, period === 'WEEKLY' ? 7 : 30, limit, skip)
      : await this.lifetimeRankings(type, period === 'FRIENDS' ? userId : undefined, limit, skip);

    if (cacheKey) {
      try {
        await redis.set(cacheKey, JSON.stringify(rankings), 'EX', period === 'GLOBAL' ? 300 : 60);
      } catch {
        // The database result is still valid when Redis is offline.
      }
    }
    return rankings;
  }

  private async lifetimeRankings(type: Metric, friendOf: string | undefined, take: number, skip: number) {
    const ids = friendOf
      ? [friendOf, ...(await this.friendRepo.findFriends(friendOf)).map((friend) => friend.id)]
      : undefined;
    const users = await prisma.user.findMany({
      where: ids ? { id: { in: ids } } : undefined,
      orderBy: [{ [sortField[type]]: 'desc' }, { id: 'asc' }],
      take,
      skip,
      select: { ...profile, xp: true, totalDistance: true, territoryCount: true },
    });
    return users.map((user, i) => ({ ...user, rank: skip + i + 1 }));
  }

  private async periodRankings(type: Metric, days: number, take: number, skip: number) {
    const since = new Date(Date.now() - days * 86_400_000);
    let scores: { id: string; score: number }[];
    if (type === 'DISTANCE') {
      const totals = await prisma.run.groupBy({
        by: ['userId'],
        where: { endTime: { gte: since } },
        _sum: { distance: true },
        orderBy: [{ _sum: { distance: 'desc' } }, { userId: 'asc' }],
        take, skip,
      });
      scores = totals.map((row) => ({ id: row.userId, score: row._sum.distance ?? 0 }));
    } else if (type === 'TERRITORIES') {
      // Count held cells acquired in this window. The battle feed samples neutral claims.
      const totals = await prisma.territory.groupBy({
        by: ['ownerId'],
        where: { ownerId: { not: null }, capturedAt: { gte: since } },
        _count: { id: true },
        orderBy: [{ _count: { id: 'desc' } }, { ownerId: 'asc' }],
        take, skip,
      });
      scores = totals.flatMap((row) => row.ownerId ? [{ id: row.ownerId, score: row._count.id }] : []);
    } else {
      const totals = await prisma.activity.groupBy({
        by: ['userId'],
        where: { createdAt: { gte: since } },
        _sum: { xpGained: true },
        orderBy: [{ _sum: { xpGained: 'desc' } }, { userId: 'asc' }],
        take, skip,
      });
      scores = totals.map((row) => ({ id: row.userId, score: row._sum.xpGained ?? 0 }));
    }

    const users = await prisma.user.findMany({
      where: { id: { in: scores.map((row) => row.id) } },
      select: profile,
    });
    const profiles = new Map(users.map((user) => [user.id, user]));
    return scores.flatMap(({ id, score }, i) => {
      const user = profiles.get(id);
      return user ? [{ ...user, score, rank: skip + i + 1 }] : [];
    });
  }

  /**
   * Push user updates directly to Redis sorted sets for sub-millisecond ranking queries.
   */
  async updateLeaderboardCache(userId: string, username: string, xp: number): Promise<void> {
    try {
      await redis.zadd('leaderboard:xp', xp, JSON.stringify({ userId, username }));
    } catch {
      // Best-effort secondary index. Rankings are sourced from the database.
    }
  }
}
