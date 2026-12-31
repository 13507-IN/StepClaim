'use client';

import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Activity, ChevronRight, Hexagon, Route, Footprints } from 'lucide-react';
import Link from 'next/link';
import { useUserStore, calculateSteps } from '@/store/useUserStore';
import { runService, RunHistoryItem } from '@/services/run.api';
import { territoryService, Territory } from '@/services/territory.api';
import { TerritoryBattleFeed } from '@/components/battles/territory-battle-feed';
import { CommunityStats } from '@/components/shared/community-stats';
import { LeaderboardPanel } from '@/components/leaderboard/leaderboard-panel';
import { getLevelProgress } from '@/lib/gamification';

type ActivityItem = 
  | { type: 'RUN'; data: RunHistoryItem; timestamp: Date }
  | { type: 'TERRITORY'; data: Territory; timestamp: Date };

export default function DashboardOverview() {
  const user = useUserStore((state) => state.user);
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadActivities() {
      try {
        const [runs, territories] = await Promise.all([
          runService.getHistory(1, 10),
          territoryService.getMyTerritories()
        ]);

        const combined: ActivityItem[] = [
          ...runs.map((r) => ({ type: 'RUN' as const, data: r, timestamp: new Date(r.startTime) })),
          ...territories.map((t) => ({ type: 'TERRITORY' as const, data: t, timestamp: new Date(t.capturedAt) }))
        ];

        // Sort descending
        combined.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
        setActivities(combined.slice(0, 5)); // Take top 5
      } catch (e) {
        console.error('Failed to load recent activity:', e);
      } finally {
        setLoading(false);
      }
    }
    
    if (user) {
      loadActivities();
    }
  }, [user]);

  if (!user) {
    return <div className="p-6 text-center">Loading dashboard...</div>;
  }

  const levelInfo = getLevelProgress(user.xp || 0);
  const displayLevel = Math.max(user.level || 1, levelInfo.level);

  const getActivityName = (hour: number) => {
    if (hour >= 5 && hour < 12) return 'Morning Run';
    if (hour >= 12 && hour < 17) return 'Afternoon Exercise';
    if (hour >= 17 && hour < 21) return 'Evening Walk';
    return 'Night Run';
  };

  const formatRelativeTime = (date: Date) => {
    const daysDifference = Math.round((date.getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
    
    if (daysDifference === 0) {
      return `Today, ${date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`;
    }
    if (daysDifference === -1) {
      return `Yesterday, ${date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`;
    }
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div className="relative z-10 mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 md:space-y-10 md:p-10">
      {/* Header */}
      <div className="flex min-w-0 flex-col items-start justify-between gap-5 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 sm:flex-row sm:items-center sm:p-6">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">Overview</h1>
          <p className="mt-2 text-sm text-[#b4b4b4] sm:text-base">Your route history and territory progress.</p>
        </div>
        <Button asChild size="lg" className="w-full shrink-0 px-5 sm:w-auto sm:px-6">
          <Link href="/run">
            <Activity className="mr-2 h-5 w-5" />
            Start a new run
          </Link>
        </Button>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 2xl:grid-cols-5 gap-3 sm:gap-4">
        <Card className="border-[#20282b] bg-[#121719]">
          <CardHeader className="pb-1 sm:pb-2">
            <CardTitle className="text-xs sm:text-sm font-medium text-[#b4b4b4]">Total distance</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="mt-1 sm:mt-2 text-xl sm:text-2xl font-semibold tracking-tight text-white">{user.totalDistance?.toFixed(2) || '0.00'} <span className="text-xs sm:text-sm font-medium text-[#949494]">km</span></div>
            <p className="mt-1 sm:mt-2 text-[10px] sm:text-xs text-[#949494]">All-time distance</p>
          </CardContent>
        </Card>

        <Card className="border-[#20282b] bg-[#121719]">
          <CardHeader className="pb-1 sm:pb-2">
            <CardTitle className="text-xs sm:text-sm font-medium text-amber-400 flex items-center gap-1.5">
              <Footprints className="w-3.5 h-3.5" /> Total footsteps
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="mt-1 sm:mt-2 text-xl sm:text-2xl font-semibold tracking-tight text-white font-mono">
              {calculateSteps(user.totalDistance || 0, user.height || 175).toLocaleString('en-US')}
            </div>
            <p className="mt-1 sm:mt-2 text-[10px] sm:text-xs text-[#949494]">Calculated from stride</p>
          </CardContent>
        </Card>

        <Card className="border-[#20282b] bg-[#121719]">
          <CardHeader className="pb-1 sm:pb-2">
            <CardTitle className="text-xs sm:text-sm font-medium text-[#b4b4b4]">Territories</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="mt-1 sm:mt-2 text-xl sm:text-2xl font-semibold tracking-tight text-white">{user.territoryCount || 0}</div>
            <p className="mt-1 sm:mt-2 text-[10px] sm:text-xs text-[#949494]">In your collection</p>
          </CardContent>
        </Card>

        <Card className="border-[#20282b] bg-[#121719]">
          <CardHeader className="pb-1 sm:pb-2">
            <CardTitle className="text-xs sm:text-sm font-medium text-[#b4b4b4]">Active streak</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="mt-1 sm:mt-2 text-xl sm:text-2xl font-semibold tracking-tight text-white">{user.streak || 0} <span className="text-xs sm:text-sm font-medium text-[#949494]">days</span></div>
            <p className="mt-1 sm:mt-2 text-[10px] sm:text-xs text-[#949494]">Keep momentum</p>
          </CardContent>
        </Card>

        <Card className="border-[#20282b] bg-[#121719] col-span-2 sm:col-span-1">
          <CardHeader className="pb-1 sm:pb-2">
            <CardTitle className="text-xs sm:text-sm font-medium text-[#b4b4b4]">
              Level &middot; {levelInfo.title}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="mt-1 sm:mt-2 flex items-baseline justify-between gap-2">
              <span className="text-xl sm:text-2xl font-semibold tracking-tight text-white">
                {displayLevel}
              </span>
              <span className="text-[11px] font-mono text-[#dcfa79]">
                {(user.xp || 0).toLocaleString('en-US')} XP
              </span>
            </div>
            <div className="flex items-center gap-3 mt-2 sm:mt-3">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-[var(--color-primary)] transition-all"
                  style={{ width: `${levelInfo.progressPercent}%` }}
                />
              </div>
              <span className="text-[10px] sm:text-xs font-medium text-[#b4b4b4]">
                {levelInfo.progressPercent}%
              </span>
            </div>
            <p className="mt-1 sm:mt-2 text-[10px] sm:text-xs text-[#949494]">
              {levelInfo.nextLevelTitle
                ? `${levelInfo.xpRemaining.toLocaleString('en-US')} XP to ${levelInfo.nextLevelTitle}`
                : 'Max rank reached'}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Live Community Growth Pulse */}
      <CommunityStats variant="dashboard" />

      {/* Territory Battle Feed & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <TerritoryBattleFeed compact limit={5} />

        <Card className="border-[#20282b] bg-[#121719]">
          <CardHeader className="flex-row items-center justify-between border-b border-[#20282b] pb-4">
            <div>
              <CardTitle className="text-base font-semibold text-white">Recent activity</CardTitle>
              <p className="mt-1 text-xs text-[#949494]">Your latest runs and territory captures</p>
            </div>
            <Link href="/run" className="text-xs font-medium text-[var(--color-primary)] transition hover:text-white">View live run</Link>
          </CardHeader>
          <CardContent className="p-2">
            {loading ? (
              <div className="p-6 text-sm text-[var(--color-foreground)]/60">Loading activity...</div>
            ) : activities.length === 0 ? (
              <div className="p-6 text-sm text-[var(--color-foreground)]/60">No recent activity yet. Start running!</div>
            ) : (
              <div className="space-y-1">
                {activities.map((activity, i) => {
                  const inner = (
                    <>
                      <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                        <div className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.03] text-[#b4b4b4]">
                          {activity.type === 'RUN' ? (
                            <Route className="h-5 w-5 text-[#2dd4bf]" />
                          ) : (
                            <Hexagon className="h-5 w-5 text-[#2dd4bf]" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-sm sm:text-base font-semibold text-white">
                            <span className="truncate">
                              {activity.type === 'RUN'
                                ? getActivityName(activity.timestamp.getHours())
                                : 'Territory captured'}
                            </span>
                            {activity.type === 'RUN' && (
                              <span className="hidden sm:inline text-[11px] text-[var(--color-primary)] opacity-0 transition-opacity group-hover:opacity-100">
                                View &amp; share
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs sm:text-sm text-[#949494] truncate">
                            {formatRelativeTime(activity.timestamp)}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 sm:gap-3 shrink-0 text-right">
                        <div>
                          <p className="text-base sm:text-lg font-semibold text-white">
                            {activity.type === 'RUN' ? `${activity.data.distance.toFixed(2)} km` : 'Grid Capture'}
                          </p>
                          <p className="mt-0.5 text-xs sm:text-sm font-medium text-[var(--color-primary)]">
                            +{activity.type === 'RUN' ? activity.data.xpGained : activity.data.capturePoints} XP
                          </p>
                        </div>
                        {activity.type === 'RUN' && (
                          <ChevronRight className="h-4 w-4 text-[#6f7b7d] group-hover:text-[var(--color-primary)] transition-colors" />
                        )}
                      </div>
                    </>
                  );

                  if (activity.type === 'RUN') {
                    return (
                      <Link
                        key={`run-${activity.data.id}-${i}`}
                        href={`/run/${activity.data.id}`}
                        className="group flex items-center justify-between gap-3 border-b border-[#20282b] p-3 sm:p-4 transition-colors last:border-0 hover:bg-[#1a2224] active:bg-[#1a2224] rounded-lg"
                      >
                        {inner}
                      </Link>
                    );
                  }

                  return (
                    <div
                      key={`terr-${i}`}
                      className="group flex items-center justify-between gap-3 border-b border-[#20282b] p-3 sm:p-4 last:border-0"
                    >
                      {inner}
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Compact Top Runners Leaderboard */}
      <LeaderboardPanel compact limit={5} />
    </div>
  );
}
