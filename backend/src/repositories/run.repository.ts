import { prisma } from '../config/database';
import { Run, UserLocation, Prisma } from '@prisma/client';

/**
 * Repository handling user run/activity tracking database operations.
 */
export class RunRepository {
  /**
   * Create a new tracking run.
   */
  async create(userId: string, startTime: Date): Promise<Run> {
    return prisma.run.create({
      data: {
        userId,
        startTime,
        distance: 0,
        duration: 0,
        averageSpeed: 0,
        xpGained: 0,
      },
    });
  }

  /**
   * Find a run by its ID.
   */
  async findById(id: string): Promise<(Run & { locations: UserLocation[] }) | null> {
    return prisma.run.findUnique({
      where: { id },
      include: {
        locations: {
          orderBy: { timestamp: 'asc' },
        },
      },
    });
  }

  /**
   * Find a run by its ID for public sharing (excludes sensitive account fields).
   */
  async findPublicById(id: string) {
    return prisma.run.findUnique({
      where: { id },
      select: {
        id: true,
        startTime: true,
        endTime: true,
        distance: true,
        duration: true,
        averageSpeed: true,
        xpGained: true,
        capturedHexes: true,
        user: {
          select: {
            username: true,
            level: true,
          },
        },
        locations: {
          orderBy: { timestamp: 'asc' },
          select: {
            id: true,
            latitude: true,
            longitude: true,
            speed: true,
            timestamp: true,
          },
        },
      },
    });
  }

  /**
   * Check that a run belongs to a user and is still accepting trackpoints.
   */
  async isActiveRunOwnedByUser(id: string, userId: string): Promise<boolean> {
    const run = await prisma.run.findFirst({
      where: { id, userId, endTime: null },
      select: { id: true },
    });
    return run !== null;
  }

  /**
   * Find all runs belonging to a specific user.
   */
  async findByUserId(userId: string, limit = 10, skip = 0): Promise<Run[]> {
    return prisma.run.findMany({
      where: { userId },
      orderBy: { startTime: 'desc' },
      take: limit,
      skip,
    });
  }

  /**
   * Add a geolocation trackpoint connected to a running activity.
   */
  async addLocation(
    userId: string,
    runId: string,
    latitude: number,
    longitude: number,
    speed: number,
    timestamp: Date,
  ): Promise<UserLocation> {
    const location = await prisma.$transaction(async (tx) => {
      // Lock the run row so completion cannot race a final trackpoint insert.
      const activeRun = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id"
        FROM "runs"
        WHERE "id" = ${runId}
          AND "user_id" = ${userId}
          AND "end_time" IS NULL
        FOR UPDATE
      `;
      if (activeRun.length === 0) {
        throw new Error('Run is not active or does not belong to user');
      }

      return tx.userLocation.create({
        data: {
          userId,
          runId,
          latitude,
          longitude,
          speed,
          timestamp,
        },
      });
    });

    // Populate PostGIS geography column (fail-safe: don't crash if PostGIS is unavailable)
    try {
      const { PostgisService } = await import('../services/postgis.service.js');
      const postgis = new PostgisService();
      await postgis.setLocationGeog(location.id, latitude, longitude);
    } catch (err) {
      // PostGIS not available — geog stays NULL, app still works with lat/lng
    }

    return location;
  }

  /**
   * Complete a run by updating overall stats and setting end time.
   */
  async complete(
    id: string,
    data: {
      endTime: Date;
      distance: number;
      duration: number;
      averageSpeed: number;
      xpGained: number;
    },
  ): Promise<Run> {
    const result = await prisma.run.updateMany({
      where: { id, endTime: null },
      data,
    });
    if (result.count !== 1) {
      throw new Error('Run already ended');
    }
    const completedRun = await prisma.run.findUnique({ where: { id } });
    if (!completedRun) {
      throw new Error('Run not found after completion');
    }
    return completedRun;
  }

  /**
   * Delete a run by its ID.
   */
  async delete(id: string): Promise<Run> {
    return prisma.run.delete({
      where: { id },
    });
  }
}
