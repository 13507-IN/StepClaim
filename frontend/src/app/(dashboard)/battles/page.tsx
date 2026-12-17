'use client';

import React from 'react';
import Link from 'next/link';
import { Activity, Flame, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { TerritoryBattleFeed } from '@/components/battles/territory-battle-feed';
import { RaceChallengePanel } from '@/components/battles/race-challenge-panel';

export default function BattlesPage() {
  return (
    <div className="relative z-10 mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 md:p-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
            <Flame className="h-3.5 w-3.5" />
            Live Turf Warfare
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Territory Battles
          </h1>
          <p className="mt-1 text-sm text-[#a4b1b3]">
            Track who stole your hexes, turn on push alerts, and reclaim stolen turf for{' '}
            <span className="text-amber-300 font-bold">2x XP</span>.
          </p>
        </div>

        <Link href="/run">
          <Button className="rounded-full bg-[#2dd4bf] text-[#071011] font-bold hover:bg-[#14b8a6]">
            <Activity className="h-4 w-4 mr-2" />
            Launch Live Run
          </Button>
        </Link>
      </div>

      {/* Quick 2x Reclaim Callout */}
      <div className="flex items-start gap-3 rounded-2xl border border-amber-500/25 bg-amber-500/10 p-4 text-xs sm:text-sm text-amber-100">
        <ShieldAlert className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
        <div>
          <span className="font-bold text-white">2x Reclaim Bounty Rule:</span> Whenever a rival captures one of your hexes, it becomes an active bounty on your map. Run back through it to reclaim your turf for{' '}
          <span className="font-bold text-amber-300">+200 XP (2x)</span> instead of the usual +100 XP.
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <TerritoryBattleFeed limit={40} />
        </div>
        <div className="lg:col-span-1">
          <RaceChallengePanel />
        </div>
      </div>
    </div>
  );
}
