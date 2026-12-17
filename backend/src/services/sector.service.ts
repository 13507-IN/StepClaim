import * as h3 from 'h3-js';
import { redis } from '../config/redis.js';

const cellToLatLng = h3.cellToLatLng || (h3 as any).h3ToGeo;
const cellToParent = h3.cellToParent || (h3 as any).h3ToParent;

const memorySectorCache = new Map<string, string>();

/**
 * Resolves a human-readable neighborhood/sector name (e.g., "Civic Center")
 * for an H3 grid cell, with fast in-memory + Redis caching and safe fallback.
 */
export async function resolveSectorName(gridId: string): Promise<string> {
  const fallback = `Sector ${gridId.slice(-5).toUpperCase()}`;

  try {
    // Cache at parent resolution 8 (~0.7 km²) to group adjacent hexes in the same neighborhood
    const cacheKey =
      typeof cellToParent === 'function' ? cellToParent(gridId, 8) : gridId;

    const memHit = memorySectorCache.get(cacheKey);
    if (memHit) return memHit;

    try {
      const redisHit = await redis.get(`sector_name:${cacheKey}`);
      if (redisHit) {
        memorySectorCache.set(cacheKey, redisHit);
        return redisHit;
      }
    } catch {
      // Redis optional
    }

    if (typeof cellToLatLng !== 'function') return fallback;
    const [lat, lng] = cellToLatLng(gridId);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 1200);

    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=15&addressdetails=1`,
        {
          headers: {
            'User-Agent': 'StepClaim/1.0 (https://stepclaim.app)',
            Accept: 'application/json',
          },
          signal: controller.signal,
        },
      );

      if (res.ok) {
        const data = (await res.json()) as {
          address?: {
            neighbourhood?: string;
            suburb?: string;
            quarter?: string;
            city_district?: string;
            town?: string;
            village?: string;
            city?: string;
          };
        };

        const addr = data.address;
        const resolved =
          addr?.neighbourhood ||
          addr?.suburb ||
          addr?.quarter ||
          addr?.city_district ||
          addr?.town ||
          addr?.village ||
          addr?.city;

        if (resolved && resolved.trim().length > 0) {
          const clean = resolved.trim();
          memorySectorCache.set(cacheKey, clean);
          redis
            .set(`sector_name:${cacheKey}`, clean, 'EX', 60 * 60 * 24 * 14)
            .catch(() => {});
          return clean;
        }
      }
    } finally {
      clearTimeout(timeout);
    }
  } catch {
    // Network / abort fallback
  }

  return fallback;
}
