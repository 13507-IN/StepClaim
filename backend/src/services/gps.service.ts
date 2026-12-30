import { RunService } from './run.service.js';
import { TerritoryService } from './territory.service.js';
import { redis } from '../config/redis.js';

export class GpsService {
  private runService = new RunService();
  private territoryService = new TerritoryService();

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
    activityType: 'WALKING' | 'RUNNING' | 'CYCLING',
    accuracy: number,
  ): Promise<{
    processed: boolean;
    reason?: string;
    speed?: number;
    distanceGained?: number;
    captureResult?: any;
  }> {
    // Never accept trackpoints (or territory captures) outside the caller's active run.
    if (!runId) {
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

    if (accuracy > 250) {
      return { processed: false, reason: 'low_accuracy' };
    }

    const result = await this.runService.logTrackpoint(
      userId, runId, latitude, longitude, speed, activityType, accuracy,
    );
    if (!result.processed) return result;
    const { previous: lastPoint, distanceGained, location } = result;

    try {
      // Index online location in Redis GEO structure for nearby player rendering
      await redis.geoadd('active_players_geo', longitude, latitude, userId);
      await redis.set(
        `active_player_info:${userId}`,
        JSON.stringify({ latitude, longitude, timestamp: location.timestamp }),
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
      speed: location.speed,
      distanceGained,
      captureResult,
    };
  }
}
