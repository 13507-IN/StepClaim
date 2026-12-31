import { UserRepository } from '../repositories/user.repository.js';
import { ActivityRepository } from '../repositories/activity.repository.js';
import { BadgeRepository } from '../repositories/badge.repository.js';
import { LEVEL_THRESHOLDS, STREAK } from '../config/constants.js';
import { ActivityType } from '@prisma/client';
import { prisma } from '../config/database.js';

export class GamificationService {
  private userRepo = new UserRepository();
  private activityRepo = new ActivityRepository();
  private badgeRepo = new BadgeRepository();

  /**
   * Award experience points to a user, checking for level-up triggers.
   */
  async awardXP(
    userId: string,
    xpGained: number,
    activityType: ActivityType,
    distance?: number,
  ): Promise<{ user: any; leveledUp: boolean; previousLevel: number; newLevel: number }> {
    const award = await prisma.$transaction(async (tx) => {
      // Serialize XP calculations so concurrent run/capture awards cannot overwrite each other.
      await tx.$queryRaw`
        SELECT "id" FROM "users" WHERE "id" = ${userId} FOR UPDATE
      `;
      const user = await tx.user.findUnique({ where: { id: userId } });
      if (!user) throw new Error('User not found');

      const previousLevel = user.level;
      const newXP = user.xp + xpGained;
      let newLevel = user.level;
      for (const threshold of LEVEL_THRESHOLDS) {
        if (newXP >= threshold.xpRequired) {
          newLevel = threshold.level;
        }
      }

      const updatedUser = await tx.user.update({
        where: { id: userId },
        data: { xp: newXP, level: newLevel },
      });

      return {
        user: updatedUser,
        leveledUp: newLevel > previousLevel,
        previousLevel,
        newLevel,
      };
    });
    const { user: updatedUser, leveledUp, previousLevel, newLevel } = award;

    // Log the action to activities table
    await this.activityRepo.create(userId, activityType, xpGained, distance);

    if (leveledUp) {
      // Log the level up activity
      await this.activityRepo.create(userId, 'LEVEL_UP', 0);
      // Re-trigger badge eligibility check for explorer or other level rewards
      await this.checkBadgeEligibility(userId);
    }

    return {
      user: updatedUser,
      leveledUp,
      previousLevel,
      newLevel,
    };
  }

  /**
   * Evaluate if a user is eligible for achievement badges and unlock them.
   */
  async checkBadgeEligibility(userId: string): Promise<any[]> {
    const user = await this.userRepo.findById(userId);
    if (!user) return [];

    const unlockedBadges: any[] = [];
    const [allBadges, ownedBadges] = await Promise.all([
      this.badgeRepo.findAll(),
      this.badgeRepo.findByUserId(userId),
    ]);
    const ownedNames = new Set(ownedBadges.map((b) => b.badge.name));

    // Helper to award a badge if they qualify and don't already have it
    const tryAwardBadge = async (badgeName: string) => {
      if (ownedNames.has(badgeName)) return;
      const badge = allBadges.find((b) => b.name === badgeName);
      if (badge) {
        ownedNames.add(badgeName);
        const awarded = await this.badgeRepo.awardBadge(userId, badge.id);
        if (!awarded) return;
        unlockedBadges.push(awarded);
        console.log(`🎖️ User ${userId} unlocked badge: ${badgeName}`);
      }
    };

    // 1. First Capture
    if (user.territoryCount >= 1) {
      await tryAwardBadge('First Capture');
    }

    // 2. Explorer (captured >= 10 cells or Level >= 10)
    if (user.territoryCount >= 10 || user.level >= 10) {
      await tryAwardBadge('Explorer');
    }

    // 3. Territory King (captured >= 50 cells or Level >= 50)
    if (user.territoryCount >= 50 || user.level >= 50) {
      await tryAwardBadge('Territory King');
    }

    // Distances are persisted in kilometres throughout user and run statistics.
    if (user.totalDistance >= 100) {
      await tryAwardBadge('100km Club');
    }

    // 5. 7 Day Streak
    if (user.streak >= 7) {
      await tryAwardBadge('7 Day Streak');
    }

    // Check run-specific conditions in a single aggregate query
    const runStats = await prisma.run.aggregate({
      where: { userId, endTime: { not: null } },
      _max: { distance: true, averageSpeed: true },
    });

    // 6. Marathoner (single run >= 42.195 km)
    if ((runStats._max.distance ?? 0) >= 42.195) {
      await tryAwardBadge('Marathoner');
    }

    // 7. Speed Runner (averageSpeed >= 5.5 m/s in run [~20 km/h])
    if ((runStats._max.averageSpeed ?? 0) >= 5.5) {
      await tryAwardBadge('Speed Runner');
    }

    // 8 & 9. Time-of-day badges (Night Runner: 22:00-04:59, Early Bird: 00:00-05:59)
    if (
      (!ownedNames.has('Night Runner') || !ownedNames.has('Early Bird')) &&
      typeof prisma.run?.findMany === 'function'
    ) {
      const completedRuns = await prisma.run.findMany({
        where: { userId, endTime: { not: null } },
        select: { startTime: true },
        orderBy: { startTime: 'desc' },
        take: 250,
      });

      let hasNightRun = false;
      let hasEarlyBirdRun = false;
      for (const completed of completedRuns) {
        const startHour = new Date(completed.startTime).getHours();
        if (startHour >= 22 || startHour < 5) {
          hasNightRun = true;
        }
        if (startHour < 6) {
          hasEarlyBirdRun = true;
        }
        if (hasNightRun && hasEarlyBirdRun) break;
      }

      if (hasNightRun) {
        await tryAwardBadge('Night Runner');
      }
      if (hasEarlyBirdRun) {
        await tryAwardBadge('Early Bird');
      }
    }

    return unlockedBadges;
  }

  /**
   * Assess and update user daily streaks based on daily movement thresholds (1km).
   * Typically evaluated when completing a run.
   */
  async checkDailyStreak(userId: string): Promise<boolean> {
    const user = await this.userRepo.findById(userId);
    if (!user) return false;

    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const yesterdayStart = new Date(todayStart.getTime() - 24 * 60 * 60 * 1000);

    // Check if user completed >= 1km today
    const todayStats = await prisma.run.aggregate({
      where: {
        userId,
        endTime: { not: null },
        startTime: { gte: todayStart },
      },
      _sum: { distance: true },
    });

    const distanceTodayMeters = (todayStats._sum.distance ?? 0) * 1000;

    if (distanceTodayMeters >= STREAK.MIN_DAILY_DISTANCE) {
      // Already completed today's streak requirements
      // Check if streak was already increased today
      const streakIncrementedToday = await prisma.activity.findFirst({
        where: {
          userId,
          activityType: 'STREAK_MILESTONE',
          createdAt: { gte: todayStart },
        },
      });

      if (!streakIncrementedToday) {
        // Did user complete streak yesterday? If not, reset and build up from 1
        const yesterdayStats = await prisma.run.aggregate({
          where: {
            userId,
            endTime: { not: null },
            startTime: { gte: yesterdayStart, lt: todayStart },
          },
          _sum: { distance: true },
        });
        const distanceYesterdayMeters = (yesterdayStats._sum.distance ?? 0) * 1000;

        let nextStreak = user.streak;
        if (distanceYesterdayMeters >= STREAK.MIN_DAILY_DISTANCE) {
          nextStreak += 1;
        } else {
          nextStreak = 1;
        }

        await this.userRepo.updateStats(userId, { streak: nextStreak });
        await this.activityRepo.create(userId, 'STREAK_MILESTONE', 0);
        await this.checkBadgeEligibility(userId);
        return true;
      }
    }

    return false;
  }
}
