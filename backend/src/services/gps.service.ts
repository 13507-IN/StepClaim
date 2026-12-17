import { RunService } from './run.service.js';
import { TerritoryService } from './territory.service.js';
import { redis } from '../config/redis.js';
import { RunRepository } from '../repositories/run.repository.js';
import { haversineDistance } from '../utils/haversine.js';

export class GpsService {
  private runService = new RunService();
  private territoryService = new TerritoryService();
  private runRepo = new RunRepository();

  /**
   * Process a live coordinate ping from a user's device.
   * Logs position, updates online map coordinates, and runs H3 capture checks.
   */
  async processLocationUpdate(
    userId: string,
    runId: string | null,
    latitude: number,
    longitude: number,
    speed: number,
    _activityType: 'WALKING' | 'RUNNING' | 'CYCLING',
    accuracy: number,
  ): Promise<{
    processed: boolean;
    reason?: string;
    speed?: number;
    distanceGained?: number;
    captureResult?: any;
  }> {
    // Never accept trackpoints (or territory captures) outside the caller's active run.
    if (!runId || !(await this.runRepo.isActiveRunOwnedByUser(runId, userId))) {
      return { processed: false, reason: 'active_run_required' };
    }

    if (
      !Number.isFinite(latitude) ||
      latitude < -90 ||
      latitude > 90 ||
      !Number.isFinite(longitude) ||
      longitude < -180 ||
      longitude > 180 ||
      !Number.isFinite(speed) ||
      speed < 0 ||
      !Number.isFinite(accuracy) ||
      accuracy < 0
    ) {
      return { processed: false, reason: 'invalid_coordinates' };
    }

    // Enforce Precise GPS accuracy (blocks browser "Approximate" mode ~500m-5000m)
    if (accuracy > 80) {
      return { processed: false, reason: 'approximate_location_blocked' };
    }

    const redisKey = `active_location:${userId}:${runId}`;
    let lastPoint: { latitude: number; longitude: number; timestamp: Date } | null = null;
    let acceptedPointCount = 0;

    try {
      const lastPointRaw = await redis.get(redisKey);
      if (lastPointRaw) {
        const parsed = JSON.parse(lastPointRaw);
        lastPoint = {
          latitude: parsed.latitude,
          longitude: parsed.longitude,
          timestamp: new Date(parsed.timestamp),
        };
        acceptedPointCount = Number.isInteger(parsed.acceptedPointCount)
          ? parsed.acceptedPointCount
          : 1;
      }
    } catch {
      // Fail-safe: fallback to checking latest UserLocation in DB
    }

    if (!lastPoint) {
      try {
        const prisma = (await import('../config/database.js')).prisma;
        const latestLoc = await prisma.userLocation.findFirst({
          where: { userId, runId },
          orderBy: { timestamp: 'desc' },
        });
        acceptedPointCount = await prisma.userLocation.count({
          where: { userId, runId },
        });
        if (latestLoc) {
          lastPoint = {
            latitude: latestLoc.latitude,
            longitude: latestLoc.longitude,
            timestamp: latestLoc.timestamp,
          };
        }
      } catch (dbErr) {
        console.error('Failed to fetch last location fallback from DB:', dbErr);
      }
    }

    const pointTimestamp = new Date();
    let distanceGained = 0;
    let computedSpeed = speed > 0 ? speed / 3.6 : 0; // convert km/h input to m/s if provided

    if (lastPoint) {
      distanceGained = haversineDistance(
        lastPoint.latitude,
        lastPoint.longitude,
        latitude,
        longitude,
      );

      // Ignore exact identical / < 1m stationary pings without blocking anything
      if (distanceGained < 1) {
        return { processed: false, reason: 'jitter' };
      }

      if (acceptedPointCount >= 1 && accuracy > 120) {
        return { processed: false, reason: 'low_accuracy' };
      }

      const timeDiffSec = (pointTimestamp.getTime() - lastPoint.timestamp.getTime()) / 1000;
      const maxSpeedMps =
        _activityType === 'CYCLING' ? 32 : _activityType === 'RUNNING' ? 14 : 9;
      if (
        timeDiffSec >= 1 &&
        distanceGained > 80 &&
        distanceGained / Math.max(timeDiffSec, 1.5) > maxSpeedMps
      ) {
        return { processed: false, reason: 'outlier_jump' };
      }

      if (timeDiffSec > 0 && computedSpeed === 0) {
        computedSpeed = distanceGained / timeDiffSec;
      }
    }

    // Save valid trackpoint to DB
    await this.runService.logTrackpoint(userId, runId, latitude, longitude, computedSpeed);
    acceptedPointCount += 1;

    // Cache latest location in Redis (fail-safe)
    try {
      await redis.set(
        redisKey,
        JSON.stringify({
          latitude,
          longitude,
          timestamp: pointTimestamp.toISOString(),
          accuracy,
          acceptedPointCount,
        }),
        'EX',
        3600,
      );

      // Index online location in Redis GEO structure for nearby player rendering
      await redis.geoadd('active_players_geo', longitude, latitude, userId);
      await redis.set(
        `active_player_info:${userId}`,
        JSON.stringify({ latitude, longitude, timestamp: pointTimestamp }),
        'EX',
        120,
      );
    } catch {
      // Redis warning ignored to guarantee core trackpoint logging succeeds
    }

    // Capture every H3 cell along the movement path (and the starting cell)
    const cellsToCapture = lastPoint
      ? this.territoryService.getPathCellsBetweenPoints(
          lastPoint.latitude,
          lastPoint.longitude,
          latitude,
          longitude,
        )
      : [this.territoryService.getGridIdFromLatLng(latitude, longitude)];

    const batchCap = await this.territoryService.captureTerritoryBatch(userId, cellsToCapture);
    const captureResult = batchCap.captured
      ? {
          captured: true,
          gridId: batchCap.capturedGridIds[0],
          gridIds: batchCap.capturedGridIds,
          status: batchCap.status,
          xpGained: batchCap.xpGained,
        }
      : undefined;

    return {
      processed: true,
      speed: computedSpeed,
      distanceGained,
      captureResult,
    };
  }
}
