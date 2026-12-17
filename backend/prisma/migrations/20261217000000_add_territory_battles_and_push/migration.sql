-- CreateEnum
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'BattleAction') THEN
    CREATE TYPE "BattleAction" AS ENUM ('CLAIMED', 'STOLEN', 'RECLAIMED');
  END IF;
END
$$;

-- AlterTable
ALTER TABLE "runs"
ADD COLUMN IF NOT EXISTS "captured_hexes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- CreateTable
CREATE TABLE IF NOT EXISTS "territory_battles" (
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
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "push_subscriptions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "user_agent" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "push_subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "push_configs" (
    "id" TEXT NOT NULL,
    "public_key" TEXT NOT NULL,
    "private_key" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "push_configs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "territory_battles_defender_id_created_at_idx" ON "territory_battles"("defender_id", "created_at");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "territory_battles_attacker_id_created_at_idx" ON "territory_battles"("attacker_id", "created_at");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "territory_battles_grid_id_bounty_active_idx" ON "territory_battles"("grid_id", "bounty_active");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "push_subscriptions_endpoint_key" ON "push_subscriptions"("endpoint");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "push_subscriptions_user_id_idx" ON "push_subscriptions"("user_id");

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'territory_battles_attacker_id_fkey') THEN
    ALTER TABLE "territory_battles" ADD CONSTRAINT "territory_battles_attacker_id_fkey"
      FOREIGN KEY ("attacker_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'territory_battles_defender_id_fkey') THEN
    ALTER TABLE "territory_battles" ADD CONSTRAINT "territory_battles_defender_id_fkey"
      FOREIGN KEY ("defender_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'push_subscriptions_user_id_fkey') THEN
    ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_user_id_fkey"
      FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END
$$;
