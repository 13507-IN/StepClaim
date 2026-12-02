import * as h3 from 'h3-js';
import { TerritoryRepository } from '../repositories/territory.repository.js';
import { UserRepository } from '../repositories/user.repository.js';
import { GamificationService } from './gamification.service.js';
import { redis } from '../config/redis.js';
import { H3_RESOLUTION, ANTI_CHEAT, XP_RATES } from '../config/constants.js';
import { Territory } from '@prisma/client';
import { randomUUID } from 'node:crypto';

// Extremely defensive, runtime-safe H3 library version compatibility wrappers
const latLngToCell = h3.latLngToCell || (h3 as any).geoToH3;
const gridDisk = h3.gridDisk || (h3 as any).kRing;
const cellToBoundary = h3.cellToBoundary || (h3 as any).h3ToGeoBoundary;
const gridPathCells = h3.gridPathCells || (h3 as any).h3Line;
const polygonToCells = h3.polygonToCells || (h3 as any).polyfill;
const cellToLatLng = h3.cellToLatLng || (h3 as any).h3ToGeo;

export class TerritoryService {
  private territoryRepo = new TerritoryRepository();
  private userRepo = new UserRepository();
  private gamificationService = new GamificationService();

  /**
   * Translate GPS coordinates to H3 resolution 9 cell index ID.
   */
  getGridIdFromLatLng(lat: number, lng: number): string {
    return latLngToCell(lat, lng, H3_RESOLUTION);
  }

  /**
   * Get the polygon boundary coordinates for drawing a hexagon.
   */
  getHexagonBoundary(gridId: string): [number, number][] {
    try {
      const boundary = cellToBoundary(gridId);
      // H3 returns array of [lat, lng] or [lng, lat] depending on version,
      // standard H3 returns [lat, lng]. Ensure formatted as [lat, lng].
      return boundary;
    } catch (e) {
      console.error(`Failed to get boundary for H3 grid: ${gridId}`, e);
      return [];
    }
  }

  /**
   * Compute all H3 cells connecting two GPS coordinates along a route segment.
   * Starts at H3_RESOLUTION (9) for street-level detail and automatically steps down
   * resolution if a single segment spans a very large distance (> ~60km).
   */
  getPathCellsBetweenPoints(
    lat1: number,
    lng1: number,
    lat2: number,
    lng2: number,
    maxCells = 180,
  ): string[] {
    for (let res = H3_RESOLUTION; res >= 5; res--) {
      try {
        const startCell = latLngToCell(lat1, lng1, res);
        const endCell = latLngToCell(lat2, lng2, res);
        if (startCell === endCell) {
          return [startCell];
        }
        const path = gridPathCells(startCell, endCell);
        if (Array.isArray(path) && path.length > 0 && path.length <= maxCells) {
          return path;
        }
      } catch {
        // Fallback if gridPathCells hits a pentagon distortion
      }
    }

    // Linear fallback sampling at H3_RESOLUTION
    const cells = new Set<string>();
    const steps = Math.min(maxCells, 40);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const lat = lat1 + (lat2 - lat1) * t;
      const lng = lng1 + (lng2 - lng1) * t;
      cells.add(latLngToCell(lat, lng, H3_RESOLUTION));
    }
    return Array.from(cells);
  }

  /**
   * Compute H3 cells filling the interior of a closed (or nearly closed) route loop.
   * Uses bounding-box area estimation to pick the highest H3 resolution that fits within maxCells.
   */
  getEnclosedLoopCells(
    points: { latitude: number; longitude: number }[],
    maxCells = 600,
  ): string[] {
    if (points.length < 3) return [];

    let minLat = Infinity;
    let maxLat = -Infinity;
    let minLng = Infinity;
    let maxLng = -Infinity;
    let perimeterMeters = 0;

    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      if (p.latitude < minLat) minLat = p.latitude;
      if (p.latitude > maxLat) maxLat = p.latitude;
      if (p.longitude < minLng) minLng = p.longitude;
      if (p.longitude > maxLng) maxLng = p.longitude;

      if (i > 0) {
        const prev = points[i - 1];
        const dLat = (p.latitude - prev.latitude) * 111_000;
        const dLng = (p.longitude - prev.longitude) * 111_000 * Math.cos((p.latitude * Math.PI) / 180);
        perimeterMeters += Math.hypot(dLat, dLng);
      }
    }

    const first = points[0];
    const last = points[points.length - 1];
    const gapMeters = Math.hypot(
      (last.latitude - first.latitude) * 111_000,
      (last.longitude - first.longitude) * 111_000 * Math.cos((first.latitude * Math.PI) / 180),
    );

    // Only fill interior if route forms a closed or mostly-closed loop
    if (gapMeters > Math.max(1000, perimeterMeters * 0.45)) {
      return [];
    }

    const midLat = (minLat + maxLat) / 2;
    const widthKm = Math.abs(maxLng - minLng) * 111 * Math.cos((midLat * Math.PI) / 180);
    const heightKm = Math.abs(maxLat - minLat) * 111;
    const approxAreaKm2 = widthKm * heightKm;

    // Pick a fast starting resolution based on bounding box area (~0.1 km² per Res-9 cell)
    let startRes = H3_RESOLUTION;
    if (approxAreaKm2 > 5000) startRes = 6;
    else if (approxAreaKm2 > 400) startRes = 7;
    else if (approxAreaKm2 > 50) startRes = 8;

    const ring: [number, number][] = points.map((p) => [p.latitude, p.longitude]);
    if (first.latitude !== last.latitude || first.longitude !== last.longitude) {
      ring.push([first.latitude, first.longitude]);
    }

    for (let res = startRes; res >= 4; res--) {
      try {
        const cells = polygonToCells(ring, res);
        if (Array.isArray(cells) && cells.length > 0 && cells.length <= maxCells) {
          return cells;
        }
      } catch {
        // Ignore invalid/degenerate ring and try next resolution
      }
    }

    return [];
  }

  /**
   * Batch-capture multiple H3 territory cells efficiently in a single transaction.
   * Skips cells already owned by the caller or currently on cooldown.
   */
  async captureTerritoryBatch(
    userId: string,
    rawGridIds: string[],
  ): Promise<{
    captured: boolean;
    capturedGridIds: string[];
    xpGained: number;
    status: 'claimed' | 'recaptured' | 'already_owned' | 'error';
  }> {
    const gridIds = Array.from(new Set(rawGridIds.filter(Boolean)));
    if (gridIds.length === 0) {
      return { captured: false, capturedGridIds: [], xpGained: 0, status: 'already_owned' };
    }

    // Fast-path single cell through captureTerritory for identical single-hex semantics
    if (gridIds.length === 1 && typeof cellToLatLng === 'function') {
      try {
        const [lat, lng] = cellToLatLng(gridIds[0]);
        const single = await this.captureTerritoryForGridId(userId, gridIds[0], lat, lng);
        return {
          captured: single.captured,
          capturedGridIds: single.captured ? [single.gridId] : [],
          xpGained: single.xpGained ?? 0,
          status: single.status === 'recaptured' ? 'recaptured' : single.captured ? 'claimed' : 'already_owned',
        };
      } catch {
        // Fall through to batch path
      }
    }

    try {
      const prisma = (await import('../config/database.js')).prisma;
      const now = new Date();
      const cooldownCutoff = new Date(now.getTime() - ANTI_CHEAT.TERRITORY_CAPTURE_COOLDOWN * 1000);

      const batchResult = await prisma.$transaction(async (tx) => {
        const existing = await tx.territory.findMany({
          where: { gridId: { in: gridIds } },
          select: { gridId: true, ownerId: true, lastActivity: true },
        });

        const existingMap = new Map(existing.map((t) => [t.gridId, t]));
        const newGridIds: string[] = [];
        const recaptureGridIds: string[] = [];
        const decrementsByOwner = new Map<string, number>();

        for (const gId of gridIds) {
          const cur = existingMap.get(gId);
          if (!cur) {
            newGridIds.push(gId);
          } else if (cur.ownerId !== userId && cur.lastActivity <= cooldownCutoff) {
            recaptureGridIds.push(gId);
            if (cur.ownerId) {
              decrementsByOwner.set(cur.ownerId, (decrementsByOwner.get(cur.ownerId) ?? 0) + 1);
            }
          }
        }

        if (newGridIds.length > 0) {
          await tx.territory.createMany({
            data: newGridIds.map((gridId) => ({
              gridId,
              ownerId: userId,
              capturedAt: now,
              lastActivity: now,
              capturePoints: 100,
            })),
            skipDuplicates: true,
          });
        }

        if (recaptureGridIds.length > 0) {
          await tx.territory.updateMany({
            where: { gridId: { in: recaptureGridIds } },
            data: {
              ownerId: userId,
              capturedAt: now,
              lastActivity: now,
              capturePoints: 100,
            },
          });

          for (const [prevOwnerId, count] of decrementsByOwner.entries()) {
            await tx.user.update({
              where: { id: prevOwnerId },
              data: { territoryCount: { decrement: count } },
            });
          }
        }

        const capturedIds = [...newGridIds, ...recaptureGridIds];
        if (capturedIds.length > 0) {
          await tx.user.update({
            where: { id: userId },
            data: { territoryCount: { increment: capturedIds.length } },
          });
        }

        return {
          capturedIds,
          hadRecapture: recaptureGridIds.length > 0,
        };
      });

      const { capturedIds, hadRecapture } = batchResult;
      if (capturedIds.length === 0) {
        return { captured: false, capturedGridIds: [], xpGained: 0, status: 'already_owned' };
      }

      // Award Capture XP (capped per batch to prevent astronomical XP overflow on multi-res loops)
      const xpGained = Math.min(capturedIds.length, 25) * XP_RATES.TERRITORY_CAPTURE;
      await this.gamificationService.awardXP(userId, xpGained, 'CAPTURE', 0);
      await this.gamificationService.checkBadgeEligibility(userId);

      return {
        captured: true,
        capturedGridIds: capturedIds,
        xpGained,
        status: hadRecapture ? 'recaptured' : 'claimed',
      };
    } catch (error) {
      console.error('Error in captureTerritoryBatch:', error);
      return { captured: false, capturedGridIds: [], xpGained: 0, status: 'error' };
    }
  }

  /**
   * Attempt to capture a single territory grid based on GPS coordinates.
   */
  async captureTerritory(
    userId: string,
    latitude: number,
    longitude: number,
  ) {
    const gridId = this.getGridIdFromLatLng(latitude, longitude);
    return this.captureTerritoryForGridId(userId, gridId, latitude, longitude);
  }

  private async captureTerritoryForGridId(
    userId: string,
    gridId: string,
    latitude: number,
    longitude: number,
  ): Promise<{
    captured: boolean;
    gridId: string;
    status: 'claimed' | 'recaptured' | 'cooldown' | 'already_owned' | 'error';
    cooldownRemaining?: number;
    xpGained?: number;
    territory?: Territory;
  }> {
    try {

      // A cooldown prevents repeated capture; a short distributed lock serializes
      // concurrent requests while ownership and counters are updated in Postgres.
      const cooldownKey = `cooldown:territory:${gridId}`;
      try {
        const cooldownExists = await redis.get(cooldownKey);
        if (cooldownExists) {
          const ttl = await redis.ttl(cooldownKey);
          return {
            captured: false,
            gridId,
            status: 'cooldown',
            cooldownRemaining: ttl > 0 ? ttl : ANTI_CHEAT.TERRITORY_CAPTURE_COOLDOWN,
          };
        }
      } catch (error) {
        // Postgres advisory locking and lastActivity remain authoritative if Redis is down.
        console.warn('Redis cooldown lookup failed; checking the database:', error);
      }

      const lockKey = `capture-lock:territory:${gridId}`;
      const lockToken = randomUUID();
      let distributedLockAcquired = false;
      try {
        const lockAcquired = await redis.set(
          lockKey,
          lockToken,
          'EX',
          15,
          'NX',
        );
        if (lockAcquired !== 'OK') {
          const ttl = await redis.ttl(lockKey);
          return {
            captured: false,
            gridId,
            status: 'cooldown',
            cooldownRemaining: ttl > 0 ? ttl : 1,
          };
        }
        distributedLockAcquired = true;
      } catch (error) {
        // The Postgres advisory lock below is the correctness boundary.
        console.warn('Redis capture lock unavailable; using Postgres lock:', error);
      }

      try {
        // Recheck after acquiring the lock so an earlier request cannot have
        // completed between the initial cooldown check and lock acquisition.
        if (distributedLockAcquired) {
          const cooldownAfterLock = await redis.get(cooldownKey).catch(() => null);
          if (cooldownAfterLock) {
            const ttl = await redis.ttl(cooldownKey);
            return {
              captured: false,
              gridId,
              status: 'cooldown',
              cooldownRemaining: ttl > 0 ? ttl : ANTI_CHEAT.TERRITORY_CAPTURE_COOLDOWN,
            };
          }
        }

        const prisma = (await import('../config/database.js')).prisma;
        const capture = await prisma.$transaction(async (tx) => {
          // Lock this grid in Postgres too, so correctness does not rely solely
          // on Redis availability and concurrent captures see the latest owner.
          // Cast pg_advisory_xact_lock to ::text to prevent Prisma 'column of type void' error.
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(7242, hashtext(${gridId}))::text`;
          const currentTerritory = await tx.territory.findUnique({
            where: { gridId },
            select: { ownerId: true, lastActivity: true },
          });
          const previousOwnerId = currentTerritory?.ownerId ?? null;

          if (previousOwnerId === userId) {
            return { territory: null, previousOwnerId, status: 'already_owned' as const };
          }

          const now = new Date();
          if (
            currentTerritory &&
            now.getTime() - currentTerritory.lastActivity.getTime() <
              ANTI_CHEAT.TERRITORY_CAPTURE_COOLDOWN * 1000
          ) {
            const cooldownRemaining = Math.ceil(
              ANTI_CHEAT.TERRITORY_CAPTURE_COOLDOWN -
                (now.getTime() - currentTerritory.lastActivity.getTime()) / 1000,
            );
            return {
              territory: null,
              previousOwnerId,
              status: 'cooldown' as const,
              cooldownRemaining,
            };
          }

          const territory = await tx.territory.upsert({
            where: { gridId },
            update: {
              ownerId: userId,
              capturedAt: now,
              lastActivity: now,
              capturePoints: 100,
            },
            create: {
              gridId,
              ownerId: userId,
              capturedAt: now,
              lastActivity: now,
              capturePoints: 100,
            },
          });

          await tx.user.update({
            where: { id: userId },
            data: { territoryCount: { increment: 1 } },
          });

          if (previousOwnerId) {
            await tx.user.update({
              where: { id: previousOwnerId },
              data: { territoryCount: { decrement: 1 } },
            });
          }

          return {
            territory,
            previousOwnerId,
            status: previousOwnerId ? 'recaptured' as const : 'claimed' as const,
            cooldownRemaining: undefined,
          };
        });

        if (capture.status === 'cooldown') {
          return {
            captured: false,
            gridId,
            status: 'cooldown',
            cooldownRemaining: capture.cooldownRemaining,
          };
        }

        if (capture.status === 'already_owned' || !capture.territory) {
          return {
            captured: false,
            gridId,
            status: 'already_owned',
          };
        }

        // Set PostGIS center_geog on the territory (fail-safe)
        try {
          const { PostgisService } = await import('./postgis.service.js');
          const postgis = new PostgisService();
          await postgis.setTerritoryGeog(capture.territory.id, latitude, longitude);
        } catch {
          // PostGIS not available — territory still works via H3 gridId
        }

        // Publish the cooldown before releasing the capture lock.
        await redis
          .set(cooldownKey, 'locked', 'EX', ANTI_CHEAT.TERRITORY_CAPTURE_COOLDOWN)
          .catch((error) => {
            console.warn('Failed to cache territory cooldown:', error);
          });

        // Award Capture XP (100 XP) using gamification service
        const xpGained = XP_RATES.TERRITORY_CAPTURE;
        await this.gamificationService.awardXP(userId, xpGained, 'CAPTURE', 0);

        // Trigger user badges eligibility check
        await this.gamificationService.checkBadgeEligibility(userId);
        if (capture.previousOwnerId) {
          await this.gamificationService.checkBadgeEligibility(capture.previousOwnerId);
        }

        return {
          captured: true,
          gridId,
          status: capture.status,
          xpGained,
          territory: capture.territory,
        };
      } finally {
        // Only the request that owns this lock may release it.
        if (distributedLockAcquired) {
          await redis.eval(
            "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end",
            1,
            lockKey,
            lockToken,
          ).catch((error) => {
            console.warn('Failed to release territory capture lock:', error);
          });
        }
      }
    } catch (error) {
      console.error('Error in captureTerritory service:', error);
      return {
        captured: false,
        gridId: '',
        status: 'error',
      };
    }
  }

  /**
   * Retrieve nearby territories within a ~2km radius around coordinates.
   * Primary: PostGIS ST_DWithin spatial index query.
   * Fallback: H3 gridDisk ring computation (if PostGIS is unavailable or no center_geog data).
   */
  async getNearbyTerritories(
    latitude: number,
    longitude: number,
  ): Promise<{ gridId: string; boundary: [number, number][]; owner: any; captured: boolean }[]> {
    try {
      // Try PostGIS spatial query first (much faster with GIST index)
      try {
        const { PostgisService } = await import('./postgis.service.js');
        const postgis = new PostgisService();
        const spatialResults = await postgis.findTerritoriesWithinRadius(latitude, longitude, 2000);

        if (spatialResults.length > 0) {
          // Build grid results from PostGIS spatial data
          const centerCell = this.getGridIdFromLatLng(latitude, longitude);
          const surroundingGrids: string[] = gridDisk(centerCell, 8);

          // Merge PostGIS captured territories with surrounding hex grid
          const capturedMap = new Map<string, typeof spatialResults[0]>();
          spatialResults.forEach((t) => capturedMap.set(t.grid_id, t));

          const gridsResult = surroundingGrids.map((gId) => {
            const capturedInfo = capturedMap.get(gId);
            const boundary = this.getHexagonBoundary(gId);

            return {
              gridId: gId,
              boundary,
              captured: !!capturedInfo,
              owner: capturedInfo
                ? {
                    id: capturedInfo.owner_id,
                    username: capturedInfo.owner_username || 'Unknown',
                    avatarUrl: capturedInfo.owner_avatar_url || null,
                  }
                : null,
            };
          });

          return gridsResult;
        }
      } catch {
        // PostGIS not available, fall through to H3 fallback
      }

      // Fallback: H3 gridDisk approach (original implementation)
      const centerCell = this.getGridIdFromLatLng(latitude, longitude);

      // Generate spatial hexagon disks covering roughly a 2km radius around the center (k=8 ring size)
      const surroundingGrids: string[] = gridDisk(centerCell, 8);

      // Pull captured claims from DB
      const capturedTerritories = await this.territoryRepo.findNearby(surroundingGrids);
      const capturedMap = new Map<string, typeof capturedTerritories[0]>();
      capturedTerritories.forEach((t) => capturedMap.set(t.gridId, t));

      // Build overall array representing captured and uncaptured nodes
      const gridsResult = surroundingGrids.map((gridId) => {
        const capturedInfo = capturedMap.get(gridId);
        const boundary = this.getHexagonBoundary(gridId);

        return {
          gridId,
          boundary,
          captured: !!capturedInfo,
          owner: capturedInfo
            ? {
                id: capturedInfo.ownerId,
                username: capturedInfo.owner?.username || 'Unknown',
                avatarUrl: capturedInfo.owner?.avatarUrl || null,
              }
            : null,
        };
      });

      return gridsResult;
    } catch (error) {
      console.error('Error getting nearby territories:', error);
      return [];
    }
  }
}
