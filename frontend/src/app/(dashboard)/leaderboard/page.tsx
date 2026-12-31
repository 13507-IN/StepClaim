'use client';

import React from 'react';
import Link from 'next/link';
import { Activity, Trophy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LeaderboardPanel } from '@/components/leaderboard/leaderboard-panel';

export default function LeaderboardPage() {
  return (
    <div className="relative z-10 mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6 md:p-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-[#dcfa79] flex items-center gap-1.5">
            <Trophy className="h-3.5 w-3.5" />
            Competitive Rankings
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Leaderboard
          </h1>
          <p className="mt-1 text-sm text-[#a4b1b3]">
            Compare your XP, held territories, and distance against global runners or your friends.
          </p>
        </div>

        <Link href="/run">
          <Button className="rounded-full bg-[#dcfa79] text-[#101613] font-bold hover:bg-[#ecffa8]">
            <Activity className="h-4 w-4 mr-2" />
            Launch Live Run
          </Button>
        </Link>
      </div>

      <LeaderboardPanel limit={20} />
    </div>
  );
}
