import dotenv from 'dotenv';
import { z } from 'zod';

// Load .env file before parsing
dotenv.config();

/**
 * Environment variable validation schema.
 * All required environment variables are validated at startup
 * to fail fast if configuration is missing or invalid.
 */
const envSchema = z.object({
  // Database
  DATABASE_URL: z.string().url(),
  DIRECT_URL: z.string().url().optional(),

  // Redis
  REDIS_URL: z.string().min(1).refine(
    (val) => val.startsWith('redis://') || val.startsWith('rediss://'),
    { message: 'REDIS_URL must be a valid redis:// or rediss:// URL' }
  ),

  // JWT
  JWT_ACCESS_SECRET: z.string().min(16),
  JWT_REFRESH_SECRET: z.string().min(16),
  JWT_ACCESS_EXPIRY: z.string().default('15m'),
  JWT_REFRESH_EXPIRY: z.string().default('7d'),

  // Cloudinary
  CLOUDINARY_CLOUD_NAME: z.string().min(1),
  CLOUDINARY_API_KEY: z.string().min(1),
  CLOUDINARY_API_SECRET: z.string().min(1),

  // PostHog Analytics (optional)
  POSTHOG_API_KEY: z.string().optional(),
  POSTHOG_HOST: z.string().url().optional(),

  // Server
  PORT: z.coerce.number().int().positive().default(3001),
  NODE_ENV: z
    .enum(['development', 'production', 'test'])
    .default('development'),
  CORS_ORIGIN: z.string().default('http://localhost:3000'),
  COOKIE_SECRET: z.string().min(16),

  // Rate Limiting
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
  RATE_LIMIT_WINDOW_SECONDS: z.coerce.number().int().positive().default(60),
});

export type Env = z.infer<typeof envSchema>;

/**
 * Parsed and validated environment variables.
 * Throws a descriptive error at startup if validation fails.
 */
function parseEnv(): Env {
  const result = envSchema.safeParse(process.env);

  if (!result.success) {
    const formatted = result.error.format();
    console.error('❌ Invalid environment variables:');
    console.error(JSON.stringify(formatted, null, 2));
    process.exit(1);
  }

  return result.data;
}

export const env = parseEnv();

const DEFAULT_ALLOWED_ORIGINS = [
  'https://www.stepclaim.cv',
  'https://stepclaim.cv',
  'https://www.stepclaim.app',
  'https://stepclaim.app',
  'https://stepclaim.vercel.app',
];

function normalizeOrigin(origin: string): string {
  return origin.trim().replace(/\/+$/, '');
}

/** Comma-separated explicit origins shared by HTTP and Socket.IO CORS. */
export const corsOrigins = Array.from(
  new Set([
    ...env.CORS_ORIGIN.split(',').map(normalizeOrigin).filter(Boolean),
    ...DEFAULT_ALLOWED_ORIGINS,
  ]),
);

const VERCEL_PREVIEW_RE = /^https:\/\/stepclaim(?:-[a-z0-9-]+)?\.vercel\.app$/i;

export function isOriginAllowed(origin?: string): boolean {
  if (!origin) return true;
  const normalized = normalizeOrigin(origin);
  if (corsOrigins.some((allowed) => allowed.toLowerCase() === normalized.toLowerCase())) {
    return true;
  }
  return VERCEL_PREVIEW_RE.test(normalized);
}
