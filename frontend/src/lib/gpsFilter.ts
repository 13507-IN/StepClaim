import { calculateDistance } from '@/lib/utils';

export type TrackActivityType = 'WALKING' | 'RUNNING' | 'CYCLING';

export interface RawGpsFix {
  latitude: number;
  longitude: number;
  accuracy: number;
  speed?: number | null;
  timestamp: number; // epoch ms
}

export interface FilteredGpsPoint {
  latitude: number;
  longitude: number;
  distanceKmDelta: number;
  speedKmh: number;
  accepted: boolean;
  reason?: 'low_accuracy' | 'teleport_outlier' | 'stationary_drift';
}

const MAX_SPEED_MPS: Record<TrackActivityType, number> = {
  WALKING: 7.0,   // ~25 km/h burst allowance
  RUNNING: 12.5,  // ~45 km/h sprint allowance
  CYCLING: 28.0,  // ~100 km/h downhill sprint allowance
};

/**
 * Athletic-grade 2D GPS smoother + outlier suppressor.
 *
 * Combines:
 *  1. Accuracy gating (permits coarse cold fix, tightens after lock)
 *  2. Velocity-bounded outlier rejection (blocks sudden cell/multipath jumps, re-anchors after 2 consistent fixes)
 *  3. Accuracy-weighted 2D Kalman blend for smooth sidewalk/trail paths without cutting corners
 *  4. Dynamic stationary drift threshold to eliminate false distance while paused at lights
 */
export class GpsTrackSmoother {
  private estLat: number | null = null;
  private estLng: number | null = null;
  private varianceM2 = 100; // estimation variance in m^2
  private lastAcceptedTs = 0;
  private lastAcceptedLat: number | null = null;
  private lastAcceptedLng: number | null = null;
  private pendingOutlierCount = 0;

  reset(): void {
    this.estLat = null;
    this.estLng = null;
    this.varianceM2 = 100;
    this.lastAcceptedTs = 0;
    this.lastAcceptedLat = null;
    this.lastAcceptedLng = null;
    this.pendingOutlierCount = 0;
  }

  processFix(fix: RawGpsFix, activityType: TrackActivityType): FilteredGpsPoint {
    const accuracy = Math.max(3, Math.min(fix.accuracy || 25, 250));
    const now = fix.timestamp || Date.now();

    // First anchor fix: accept up to 120m coarse lock so workout starts immediately
    if (this.estLat === null || this.estLng === null || this.lastAcceptedLat === null || this.lastAcceptedLng === null) {
      if (accuracy > 120) {
        return {
          latitude: fix.latitude,
          longitude: fix.longitude,
          distanceKmDelta: 0,
          speedKmh: 0,
          accepted: false,
          reason: 'low_accuracy',
        };
      }
      this.estLat = fix.latitude;
      this.estLng = fix.longitude;
      this.varianceM2 = accuracy * accuracy;
      this.lastAcceptedTs = now;
      this.lastAcceptedLat = fix.latitude;
      this.lastAcceptedLng = fix.longitude;

      return {
        latitude: fix.latitude,
        longitude: fix.longitude,
        distanceKmDelta: 0,
        speedKmh: Math.max(0, (fix.speed ?? 0) * 3.6),
        accepted: true,
      };
    }

    // Reject degraded background cell jumps once locked outdoors
    if (accuracy > 85) {
      return {
        latitude: this.estLat,
        longitude: this.estLng,
        distanceKmDelta: 0,
        speedKmh: 0,
        accepted: false,
        reason: 'low_accuracy',
      };
    }

    const dtSec = Math.max(0.5, (now - this.lastAcceptedTs) / 1000);
    const rawDistKm = calculateDistance(this.lastAcceptedLat, this.lastAcceptedLng, fix.latitude, fix.longitude);
    const rawDistM = rawDistKm * 1000;

    // Velocity-bounded jump rejection (with 2-fix re-anchoring if user actually teleported, e.g. tunnel exit)
    const maxPlausibleM = MAX_SPEED_MPS[activityType] * Math.max(dtSec, 1.5) + Math.min(accuracy, 35);
    if (rawDistM > maxPlausibleM) {
      this.pendingOutlierCount += 1;
      if (this.pendingOutlierCount < 2) {
        return {
          latitude: this.estLat,
          longitude: this.estLng,
          distanceKmDelta: 0,
          speedKmh: 0,
          accepted: false,
          reason: 'teleport_outlier',
        };
      }
      // Two consecutive points in the new location: re-anchor cleanly without inflating distance
      this.pendingOutlierCount = 0;
      this.estLat = fix.latitude;
      this.estLng = fix.longitude;
      this.varianceM2 = accuracy * accuracy;
      this.lastAcceptedTs = now;
      this.lastAcceptedLat = fix.latitude;
      this.lastAcceptedLng = fix.longitude;
      return {
        latitude: fix.latitude,
        longitude: fix.longitude,
        distanceKmDelta: 0,
        speedKmh: Math.max(0, (fix.speed ?? 0) * 3.6),
        accepted: true,
      };
    }
    this.pendingOutlierCount = 0;

    // 2D Kalman prediction variance update: faster activities allow higher process noise Q
    const qMps = activityType === 'CYCLING' ? 6.0 : activityType === 'RUNNING' ? 3.5 : 2.2;
    this.varianceM2 += qMps * qMps * Math.min(dtSec, 10);

    const measVarianceM2 = accuracy * accuracy;
    let kalmanGain = this.varianceM2 / (this.varianceM2 + measVarianceM2);

    // Corner responsiveness: if the raw step is clearly outside noise radius, trust the turn more
    if (rawDistM > accuracy * 0.75) {
      kalmanGain = Math.max(kalmanGain, 0.72);
    }

    const smoothedLat = this.estLat + kalmanGain * (fix.latitude - this.estLat);
    const smoothedLng = this.estLng + kalmanGain * (fix.longitude - this.estLng);
    this.varianceM2 = (1 - kalmanGain) * this.varianceM2;

    const smoothedDistKm = calculateDistance(this.lastAcceptedLat, this.lastAcceptedLng, smoothedLat, smoothedLng);
    const smoothedDistM = smoothedDistKm * 1000;

    // Dynamic stationary drift gate: tight when accuracy is sharp (<12m -> 2.2m), slightly wider when accuracy is noisy
    const dynamicMinStepM =
      fix.speed != null && fix.speed >= 0.8
        ? 2.0
        : Math.max(2.2, Math.min(8.5, accuracy * 0.24));

    if (smoothedDistM < dynamicMinStepM) {
      // Gently pull estimate toward fix without recording spurious movement distance
      this.estLat = smoothedLat;
      this.estLng = smoothedLng;
      return {
        latitude: smoothedLat,
        longitude: smoothedLng,
        distanceKmDelta: 0,
        speedKmh: 0,
        accepted: false,
        reason: 'stationary_drift',
      };
    }

    this.estLat = smoothedLat;
    this.estLng = smoothedLng;
    this.lastAcceptedTs = now;
    this.lastAcceptedLat = smoothedLat;
    this.lastAcceptedLng = smoothedLng;

    const computedSpeedMps =
      fix.speed != null && fix.speed > 0.2 ? fix.speed : smoothedDistM / dtSec;

    return {
      latitude: smoothedLat,
      longitude: smoothedLng,
      distanceKmDelta: smoothedDistKm,
      speedKmh: Math.min(MAX_SPEED_MPS[activityType] * 3.6, Math.max(0, computedSpeedMps * 3.6)),
      accepted: true,
    };
  }
}

/**
 * Smooth & simplify a historical polyline for crisp detail maps and share cards
 * while preserving corners and start/end coordinates.
 */
export function refineRoutePolyline(points: [number, number][]): [number, number][] {
  if (points.length <= 2) return points;

  // Light 3-point weighted moving average preserving endpoints
  const smoothed: [number, number][] = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const next = points[i + 1];

    // Preserve sharp turns: only soften high-frequency GPS sawtooth noise
    const lat = prev[0] * 0.18 + curr[0] * 0.64 + next[0] * 0.18;
    const lng = prev[1] * 0.18 + curr[1] * 0.64 + next[1] * 0.18;
    smoothed.push([lat, lng]);
  }
  smoothed.push(points[points.length - 1]);
  return smoothed;
}
