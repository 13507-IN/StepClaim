import { postgisService } from './postgis.service.js';
import { GamificationService } from './gamification.service.js';
import { TerritoryService } from './territory.service.js';
import { XP_RATES } from '../config/constants.js';
import { Run } from '@prisma/client';
import { haversineDistance } from '../utils/haversine.js';
import { prisma } from '../config/database.js';

export class RunService {
  private gamificationService = new GamificationService();
  private territoryService = new TerritoryService();

  /**
   * Start a tracking run.
   */
  async startRun(userId: string): Promise<Run> {
    return prisma.$transaction(async (tx) => {
      // Ensure concurrent start requests cannot create multiple active runs.
      // Cast pg_advisory_xact_lock (which returns void) to text so Prisma does not fail with 'column of type void'.
      await tx.$executeRaw`
        SELECT pg_advisory_xact_lock(7241, hashtext(${userId}))::text
      `;
      const activeRun = await tx.run.findFirst({
        where: { userId, endTime: null },
      });

      if (activeRun) return activeRun;

      return tx.run.create({
        data: {
          userId,
          startTime: new Date(),
          distance: 0,
          duration: 0,
          averageSpeed: 0,
          xpGained: 0,
        },
      });
    });
  }

  /**
   * Complete/End a tracking run, computing final metrics and awarding XP.
   */
  async endRun(
    runId: string,
    userId: string,
    activityType: 'WALKING' | 'RUNNING' | 'CYCLING',
  ): Promise<{
    run: Run;
    xpGained: number;
    distanceXpGained: number;
    captureXpGained: number;
    reclaimedCount: number;
    leveledUp: boolean;
    previousLevel: number;
    newLevel: number;
    streakMilestone: boolean;
    capturedTerritories: string[];
    unlockedBadges: Array<{ id: string; name: string; description: string; icon: string }>;
  }> {
    const preRunUser =
      typeof prisma.user?.findUnique === 'function'
        ? await prisma.user.findUnique({
            where: { id: userId },
            select: { level: true },
          })
        : null;
    const preRunOwnedBadges =
      typeof prisma.userBadge?.findMany === 'function'
        ? await prisma.userBadge.findMany({
            where: { userId },
            select: { badgeId: true },
          })
        : [];
    const ownedBeforeIds = new Set(preRunOwnedBadges.map((b) => b.badgeId));

    // The row lock serializes completion with trackpoint inserts. A GPS update
    // that acquired the lock first is included; one arriving later sees endTime.
    const finalization = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT "id" FROM "runs" WHERE "id" = ${runId} FOR UPDATE
      `;

      const run = await tx.run.findUnique({
        where: { id: runId },
        include: { locations: { orderBy: { timestamp: 'asc' } } },
      });
      if (!run) throw new Error('Run not found');
      if (run.userId !== userId) throw new Error('Unauthorized');
      if (run.endTime) throw new Error('Run already ended');

      const endTime = new Date();
      const duration = Math.max(
        Math.round((endTime.getTime() - run.startTime.getTime()) / 1000),
        1,
      );
      let distanceMeters = 0;

      // Calculate from the locked, final set of points. Haversine works even
      // when PostGIS is unavailable and uses the same server-validated route.
      if (run.locations.length >= 2) {
        for (let i = 1; i < run.locations.length; i++) {
          distanceMeters += haversineDistance(
            run.locations[i - 1].latitude,
            run.locations[i - 1].longitude,
            run.locations[i].latitude,
            run.locations[i].longitude,
          );
        }
      } else {
        distanceMeters = run.distance * 1000;
      }

      const distanceKm = Number((distanceMeters / 1000).toFixed(3));
      const averageSpeed = duration > 0 ? distanceMeters / duration : 0;
      const distanceXpGained = Math.round((distanceMeters / 100) * XP_RATES[activityType]);
      const completedRun = await tx.run.update({
        where: { id: runId },
        data: { endTime, distance: distanceKm, duration, averageSpeed, xpGained: distanceXpGained },
      });

      return { run: completedRun, distanceKm, distanceXpGained, locations: run.locations };
    });
    let { run: completedRun } = finalization;
    const { distanceKm, distanceXpGained, locations } = finalization;

    // Capture full route path cells + enclosed loop interior cells upon completion
    let capturedTerritories: string[] = [];
    let captureXpGained = 0;
    let reclaimedCount = 0;
    let allRunHexes: string[] = [];

    if (locations.length >= 1) {
      const cellsToClaim = new Set<string>();
      cellsToClaim.add(
        this.territoryService.getGridIdFromLatLng(locations[0].latitude, locations[0].longitude),
      );
      for (let i = 1; i < locations.length; i++) {
        const segmentCells = this.territoryService.getPathCellsBetweenPoints(
          locations[i - 1].latitude,
          locations[i - 1].longitude,
          locations[i].latitude,
          locations[i].longitude,
        );
        for (const c of segmentCells) cellsToClaim.add(c);
      }

      const enclosedCells = this.territoryService.getEnclosedLoopCells(locations);
      for (const c of enclosedCells) cellsToClaim.add(c);

      const batchCapture = await this.territoryService.captureTerritoryBatch(
        userId,
        Array.from(cellsToClaim),
      );
      capturedTerritories = batchCapture.capturedGridIds;
      captureXpGained = batchCapture.xpGained;
      reclaimedCount = batchCapture.reclaimedCount;
      allRunHexes = Array.from(cellsToClaim).slice(0, 600);
    }

    const totalXpGained = distanceXpGained + captureXpGained;
    if (allRunHexes.length > 0 || captureXpGained > 0) {
      // Persist path/enclosed H3 cells and total run+capture XP for summaries & Capture Replay
      completedRun = await prisma.run.update({
        where: { id: runId },
        data: {
          ...(allRunHexes.length > 0 ? { capturedHexes: allRunHexes } : {}),
          xpGained: totalXpGained,
        },
      });
    }

    // Update user cumulative statistics in KM
    await prisma.user.update({
      where: { id: userId },
      data: { totalDistance: { increment: distanceKm } },
    });

    // Award distance XP to user and log activity
    const awardResult = await this.gamificationService.awardXP(
      userId,
      distanceXpGained,
      'RUN_COMPLETED',
      distanceKm,
    );

    // Trigger daily streak check (requires 1km daily movement)
    const streakMilestone = await this.gamificationService.checkDailyStreak(userId);

    // Check general badge awards (100km, Marathoner, Speed Runner, Night Runner, Early Bird, etc.)
    await this.gamificationService.checkBadgeEligibility(userId);

    const previousLevel = preRunUser?.level ?? awardResult.previousLevel;
    const newLevel = awardResult.newLevel;

    let unlockedBadges: Array<{ id: string; name: string; description: string; icon: string }> = [];
    if (typeof prisma.userBadge?.findMany === 'function') {
      const currentOwned = await prisma.userBadge.findMany({
        where: { userId },
        include: { badge: true },
      });
      unlockedBadges = currentOwned
        .filter((ub) => !ownedBeforeIds.has(ub.badgeId) && Boolean(ub.badge))
        .map((ub) => ({
          id: ub.badge.id,
          name: ub.badge.name,
          description: ub.badge.description,
          icon: ub.badge.icon,
        }));
    }

    return {
      run: completedRun,
      xpGained: totalXpGained,
      distanceXpGained,
      captureXpGained,
      reclaimedCount,
      leveledUp: newLevel > previousLevel,
      previousLevel,
      newLevel,
      streakMilestone,
      capturedTerritories,
      unlockedBadges,
    };
  }

  /**
   * Serialize validation, insertion and live totals with other pings and endRun.
   * Use the same previous point for distance, speed and territory capture.
   */
  async logTrackpoint(
    userId: string,
    runId: string,
    latitude: number,
    longitude: number,
    speedKmh: number,
    activityType: 'WALKING' | 'RUNNING' | 'CYCLING',
    accuracy: number,
  ) {
    const result = await prisma.$transaction(async (tx) => {
      const [run] = await tx.$queryRaw<{ startTime: Date; distance: number }[]>`
        SELECT "start_time" AS "startTime", "distance" FROM "runs"
        WHERE "id" = ${runId} AND "user_id" = ${userId} AND "end_time" IS NULL
        FOR UPDATE
      `;
      if (!run) return { processed: false, reason: 'active_run_required' } as const;

      const previous = await tx.userLocation.findFirst({
        where: { runId, userId },
        orderBy: { timestamp: 'desc' },
        select: { latitude: true, longitude: true, timestamp: true },
      });
      // Preserve lock order even if two requests arrive in the same millisecond.
      const timestamp = new Date(Math.max(Date.now(), (previous?.timestamp.getTime() ?? 0) + 1));
      let distanceGained = 0;
      let speed = speedKmh / 3.6;
      if (previous) {
        distanceGained = haversineDistance(previous.latitude, previous.longitude, latitude, longitude);
        if (distanceGained < 1) return { processed: false, reason: 'jitter' } as const;
        if (accuracy > 120) return { processed: false, reason: 'low_accuracy' } as const;

        const elapsed = (timestamp.getTime() - previous.timestamp.getTime()) / 1000;
        const maxSpeed = activityType === 'CYCLING' ? 32 : activityType === 'RUNNING' ? 14 : 9;
        if (elapsed >= 1 && distanceGained > 80 && distanceGained / Math.max(elapsed, 1.5) > maxSpeed) {
          return { processed: false, reason: 'outlier_jump' } as const;
        }
        if (speed === 0) speed = distanceGained / elapsed;
      }

      const location = await tx.userLocation.create({
        data: { userId, runId, latitude, longitude, speed, timestamp },
      });
      if (previous) {
        // Round only when finalizing the run, to avoid accumulating rounding errors.
        const distance = run.distance + distanceGained / 1000;
        const duration = Math.max(Math.round((timestamp.getTime() - run.startTime.getTime()) / 1000), 1);
        await tx.run.update({
          where: { id: runId },
          data: { distance, duration, averageSpeed: distance * 1000 / duration },
        });
      }
      return { processed: true, location, previous, distanceGained } as const;
    });

    if (result.processed) {
      // Optional geography enrichment must not hold the run lock or abort a valid ping.
      try {
        await postgisService.setLocationGeog(result.location.id, latitude, longitude);
      } catch {
        // Coordinates are available even without PostGIS.
      }
    }
    return result;
  }
}
