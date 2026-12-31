import { PrismaClient } from '@prisma/client';
import { DEFAULT_BADGES } from './constants.js';

/**
 * Prisma client singleton.
 */

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

const getDatabaseUrl = () => {
  const url = process.env.DATABASE_URL || process.env.DIRECT_URL;
  if (!url) return undefined;
  try {
    const parsed = new URL(url);
    // Fix common Supabase pooler misconfiguration
    if (parsed.hostname && parsed.hostname.includes('saumhfabdgbnhxkruxhk') && !parsed.hostname.includes('pooler') && !parsed.hostname.includes('supabase.co')) {
      // If someone set host to project ref, use correct direct host
      parsed.hostname = 'db.saumhfabdgbnhxkruxhk.supabase.co';
      parsed.port = parsed.port || '5432';
      return parsed.toString();
    }
  } catch {}
  return url;
};

export const prisma: PrismaClient =
  globalForPrisma.prisma ??
  new PrismaClient({
    datasources: {
      db: {
        url: getDatabaseUrl(),
      },
    },
    log:
      process.env.NODE_ENV === 'development'
        ? ['query', 'info', 'warn', 'error']
        : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

/**
 * Ensures additive tables/columns for Territory Battles & Web Push exist even if
 * a deployment starts without running `prisma migrate deploy` first.
 */
export async function ensureBattlesAndPushSchema(): Promise<void> {
  // Fast read-only check first so restarts avoid acquiring unnecessary DDL locks
  try {
    const existing = await prisma.$queryRaw<{ ok: boolean }[]>`
      SELECT (
        EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'runs' AND column_name = 'captured_hexes')
        AND EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'territory_battles')
        AND EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'push_subscriptions')
        AND EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'push_configs')
      ) AS ok
    `;
    if (existing[0]?.ok) {
      await ensureDefaultBadges();
      await cleanupLegacyCoarseTerritories();
      return;
    }
  } catch {
    // Fall through and run idempotent statements
  }

  const statements = [
    `DO $$
     BEGIN
       IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'BattleAction') THEN
         CREATE TYPE "BattleAction" AS ENUM ('CLAIMED', 'STOLEN', 'RECLAIMED');
       END IF;
     END
     $$`,
    `ALTER TABLE "runs" ADD COLUMN IF NOT EXISTS "captured_hexes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[]`,
    `CREATE TABLE IF NOT EXISTS "territory_battles" (
      "id" TEXT NOT NULL,
      "grid_id" TEXT NOT NULL,
      "attacker_id" TEXT NOT NULL,
      "defender_id" TEXT,
      "action" "BattleAction" NOT NULL,
      "xp_awarded" INTEGER NOT NULL DEFAULT 100,
      "bounty_active" BOOLEAN NOT NULL DEFAULT false,
      "reclaimed_at" TIMESTAMP(3),
      "sector_name" TEXT,
      "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "territory_battles_pkey" PRIMARY KEY ("id")
    )`,
    `CREATE TABLE IF NOT EXISTS "push_subscriptions" (
      "id" TEXT NOT NULL,
      "user_id" TEXT NOT NULL,
      "endpoint" TEXT NOT NULL,
      "p256dh" TEXT NOT NULL,
      "auth" TEXT NOT NULL,
      "user_agent" TEXT,
      "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updated_at" TIMESTAMP(3) NOT NULL,
      CONSTRAINT "push_subscriptions_pkey" PRIMARY KEY ("id")
    )`,
    `CREATE TABLE IF NOT EXISTS "push_configs" (
      "id" TEXT NOT NULL,
      "public_key" TEXT NOT NULL,
      "private_key" TEXT NOT NULL,
      "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "push_configs_pkey" PRIMARY KEY ("id")
    )`,
    `CREATE INDEX IF NOT EXISTS "territory_battles_defender_id_created_at_idx" ON "territory_battles"("defender_id", "created_at")`,
    `CREATE INDEX IF NOT EXISTS "territory_battles_attacker_id_created_at_idx" ON "territory_battles"("attacker_id", "created_at")`,
    `CREATE INDEX IF NOT EXISTS "territory_battles_grid_id_bounty_active_idx" ON "territory_battles"("grid_id", "bounty_active")`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "push_subscriptions_endpoint_key" ON "push_subscriptions"("endpoint")`,
    `CREATE INDEX IF NOT EXISTS "push_subscriptions_user_id_idx" ON "push_subscriptions"("user_id")`,
  ];

  for (const sql of statements) {
    await prisma.$executeRawUnsafe(sql);
  }

  await ensureDefaultBadges();
  await cleanupLegacyCoarseTerritories();
}

/**
 * Removes legacy coarse (< Res-10) territory cells so only street-level Res-10
 * hexes remain on the map and in territory counts.
 */
export async function cleanupLegacyCoarseTerritories(): Promise<void> {
  if (typeof prisma.$queryRaw !== 'function' || typeof prisma.$executeRawUnsafe !== 'function') {
    return;
  }
  try {
    const stale = await prisma.$queryRaw<{ has_coarse: boolean }[]>`
      SELECT EXISTS (
        SELECT 1 FROM "territories" WHERE "grid_id" NOT LIKE '8a%'
      ) AS has_coarse
    `;
    if (!stale[0]?.has_coarse) return;

    await prisma.$executeRawUnsafe(`DELETE FROM "territories" WHERE "grid_id" NOT LIKE '8a%'`);
    await prisma.$executeRawUnsafe(`
      UPDATE "users" u
      SET "territory_count" = (
        SELECT COUNT(*)::int FROM "territories" t WHERE t."owner_id" = u."id"
      )
    `);
    await prisma.$executeRawUnsafe(`
      UPDATE "territory_battles"
      SET "bounty_active" = false
      WHERE "grid_id" NOT LIKE '8a%' AND "bounty_active" = true
    `);
  } catch {
    // Non-fatal if tables are unavailable
  }
}

/**
 * Ensures canonical badges exist and descriptions match current eligibility rules.
 */
export async function ensureDefaultBadges(): Promise<void> {
  if (typeof prisma.badge?.upsert !== 'function') return;
  try {
    for (const badge of DEFAULT_BADGES) {
      await prisma.badge.upsert({
        where: { name: badge.name },
        update: {
          description: badge.description,
          icon: badge.icon,
        },
        create: {
          name: badge.name,
          description: badge.description,
          icon: badge.icon,
        },
      });
    }
  } catch {
    // Non-fatal if badges table is not ready yet
  }
}
