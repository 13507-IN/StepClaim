import { CheatLogRepository } from '../repositories/cheatLog.repository';
import { haversineDistance } from '../utils/haversine';
import { SPEED_LIMITS, ANTI_CHEAT } from '../config/constants';

export interface LocationInput {
  latitude: number;
  longitude: number;
  timestamp: Date;
  accuracy?: number;
}

export class AntiCheatService {
  private cheatLogRepo = new CheatLogRepository();

  /**
   * Validate user movement coordinates, detecting GPS spoofing, unrealistic speed,
   * static noise, or teleport jumps while accounting for real-world GPS accuracy margins.
   */
  async validateMovement(
    userId: string,
    lastPoint: LocationInput | null,
    currentPoint: LocationInput,
    activityType: 'WALKING' | 'RUNNING' | 'CYCLING',
  ): Promise<{ isValid: boolean; reason?: 'jitter' | 'unrealistic_speed' | 'teleport' | string; speed?: number; distance?: number }> {
    if (!lastPoint) {
      // First point is always considered valid
      return { isValid: true };
    }

    const distance = haversineDistance(
      lastPoint.latitude,
      lastPoint.longitude,
      currentPoint.latitude,
      currentPoint.longitude,
    ); // in meters

    const timeDiffMs = currentPoint.timestamp.getTime() - lastPoint.timestamp.getTime();
    const timeDiffSec = timeDiffMs / 1000;

    // Reject duplicate or back-in-time timestamps
    if (timeDiffSec <= 0) {
      return { isValid: false, reason: 'invalid_timestamp_order', distance, speed: 0 };
    }

    // Ignore tiny static noise movements (< 2 meters) without flagging as cheat
    if (distance < ANTI_CHEAT.MIN_MOVEMENT_THRESHOLD) {
      return { isValid: false, reason: 'jitter', distance, speed: 0 };
    }

    // Account for the combined GPS uncertainty radius of both fixes so normal
    // satellite lock corrections (e.g., coarse cell fix snapping to GPS) aren't flagged.
    const lastAcc = Number.isFinite(lastPoint.accuracy) ? (lastPoint.accuracy as number) : 35;
    const currAcc = Number.isFinite(currentPoint.accuracy) ? (currentPoint.accuracy as number) : 35;
    const errorMarginMeters = Math.min(250, (lastAcc + currAcc) * 0.75);
    const effectiveDistance = Math.max(0, distance - errorMarginMeters);

    const rawSpeed = distance / timeDiffSec;
    const effectiveSpeed = effectiveDistance / timeDiffSec;

    // Teleport Check: > 1000m effective displacement in less than 5 seconds
    if (
      effectiveDistance >= ANTI_CHEAT.TELEPORT_DISTANCE &&
      timeDiffSec < ANTI_CHEAT.TELEPORT_TIME_THRESHOLD
    ) {
      await this.logCheatAttempt(
        userId,
        `Teleported ${distance.toFixed(1)}m (net ${effectiveDistance.toFixed(1)}m) in ${timeDiffSec.toFixed(1)}s`,
        effectiveSpeed,
        distance,
      );
      return { isValid: false, reason: 'teleport', speed: effectiveSpeed, distance };
    }

    // Speed check based on activity type limits using GPS-error-adjusted distance.
    // Also allow brief GPS multipath / satellite-snap corrections (< 10s & < 250m)
    // unless speed is clearly vehicle/spoof scale.
    const speedLimit = SPEED_LIMITS[activityType];
    const isShortGpsCorrection = timeDiffSec < 10 && distance < 250 && effectiveSpeed <= 25;

    if (effectiveSpeed > speedLimit && !isShortGpsCorrection) {
      await this.logCheatAttempt(
        userId,
        `Speed limit exceeded for ${activityType}: ${effectiveSpeed.toFixed(1)} m/s net / ${rawSpeed.toFixed(1)} m/s raw (Limit: ${speedLimit} m/s)`,
        effectiveSpeed,
        distance,
      );
      return { isValid: false, reason: 'unrealistic_speed', speed: effectiveSpeed, distance };
    }

    return { isValid: true, speed: Math.min(rawSpeed, speedLimit), distance };
  }

  /**
   * Save a suspicious activity to the cheat logs database.
   */
  async logCheatAttempt(userId: string, reason: string, speed?: number, distance?: number): Promise<void> {
    console.warn(`🚨 Anti-Cheat triggered for User ${userId}. Reason: ${reason}`);
    await this.cheatLogRepo.create(userId, reason, speed, distance);
  }
}
