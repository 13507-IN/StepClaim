/**
 * Application-wide constants for the StepClaim game engine.
 * These values define core gameplay mechanics, XP rates, anti-cheat thresholds,
 * and other configuration parameters.
 */

// ─── H3 Hexagonal Grid ─────────────────────────────────────────────────────

/** H3 resolution level for territory hexagons (res 10 ≈ 0.015 km² / 15,048 m² per hex, ~76m edge) */
export const H3_RESOLUTION = 10;

// ─── XP Rates ───────────────────────────────────────────────────────────────

/** XP earned per 100 meters of movement by activity type */
export const XP_RATES = {
  WALKING: 5,
  RUNNING: 10,
  CYCLING: 7,
  TERRITORY_CAPTURE: 40,
} as const;

// ─── Speed Limits ───────────────────────────────────────────────────────────

/** Maximum allowed speed in meters per second by activity type (calibrated with GPS error margin) */
export const SPEED_LIMITS = {
  WALKING: 12,
  RUNNING: 15,
  CYCLING: 25,
} as const;

// ─── Anti-Cheat Thresholds ──────────────────────────────────────────────────

/** Anti-cheat detection thresholds */
export const ANTI_CHEAT = {
  /** Minimum movement in meters to register as real movement (allows walking pings) */
  MIN_MOVEMENT_THRESHOLD: 2,
  /** Maximum accepted GPS accuracy radius in meters (urban canyons & tree cover can reach 150-200m) */
  MAX_GPS_ACCURACY_METERS: 200,
  /** Effective distance (after subtracting GPS uncertainty) in meters that constitutes a teleport */
  TELEPORT_DISTANCE: 1000,
  /** Time in seconds — if traveled TELEPORT_DISTANCE in less time, flag as cheat */
  TELEPORT_TIME_THRESHOLD: 5,
  /** Cooldown in seconds between territory captures */
  TERRITORY_CAPTURE_COOLDOWN: 30,
} as const;

// ─── Level Thresholds ───────────────────────────────────────────────────────

/** Level progression thresholds with titles */
export const LEVEL_THRESHOLDS = [
  { level: 1, xpRequired: 0, title: 'Beginner' },
  { level: 5, xpRequired: 500, title: 'Runner' },
  { level: 10, xpRequired: 2000, title: 'Explorer' },
  { level: 25, xpRequired: 10000, title: 'Champion' },
  { level: 50, xpRequired: 50000, title: 'Territory King' },
  { level: 100, xpRequired: 200000, title: 'Legend' },
] as const;

// ─── Streak ─────────────────────────────────────────────────────────────────

/** Streak requirements */
export const STREAK = {
  /** Minimum distance in meters to count as a daily run (1km) */
  MIN_DAILY_DISTANCE: 1000,
} as const;

// ─── Badges ─────────────────────────────────────────────────────────────────

export const DEFAULT_BADGES = [
  {
    name: 'First Capture',
    description: 'Capture your first territory',
    icon: '🏴',
  },
  {
    name: 'Explorer',
    description: 'Hold 10 territories or reach Level 10',
    icon: '🧭',
  },
  {
    name: 'Territory King',
    description: 'Hold 50 territories or reach Level 50',
    icon: '👑',
  },
  {
    name: '100km Club',
    description: 'Reach 100km total distance',
    icon: '💯',
  },
  {
    name: '7 Day Streak',
    description: 'Maintain a 7-day movement streak',
    icon: '🔥',
  },
  {
    name: 'Marathoner',
    description: 'Complete a 42.195km single run',
    icon: '🏃',
  },
  {
    name: 'Speed Runner',
    description: 'Average 5.5+ m/s (~20 km/h) in a completed run',
    icon: '⚡',
  },
  {
    name: 'Night Runner',
    description: 'Complete a run between 10 PM and 5 AM',
    icon: '🌙',
  },
  {
    name: 'Early Bird',
    description: 'Complete a run before 6 AM',
    icon: '🌅',
  },
] as const;

// ─── Pagination ─────────────────────────────────────────────────────────────

/** Default pagination settings */
const MAX_PAGE_SIZE = 100;
export const PAGINATION = {
  DEFAULT_PAGE_SIZE: 20,
  MAX_PAGE_SIZE,
  // Keep pagination offsets within a signed 32-bit range for every page size.
  MAX_PAGE: Math.floor(2_147_483_647 / MAX_PAGE_SIZE),
} as const;

// ─── Redis Keys ──────────────────────────────────────────────────────────────

/** Redis key prefixes and patterns */
export const REDIS_KEYS = {
  RATE_LIMIT: 'ratelimit:',
} as const;

