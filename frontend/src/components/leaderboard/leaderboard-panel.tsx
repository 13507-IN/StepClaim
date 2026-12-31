'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ChevronLeft,
  ChevronRight,
  Crown,
  Hexagon,
  Medal,
  Route,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  leaderboardService,
  type LeaderboardEntry,
  type LeaderboardMetric,
  type LeaderboardPeriod,
} from '@/services/leaderboard.api';
import { getRankTitle } from '@/lib/gamification';
import { useUserStore } from '@/store/useUserStore';

const METRICS: Array<{ key: LeaderboardMetric; label: string; icon: typeof Sparkles }> = [
  { key: 'XP', label: 'XP', icon: Sparkles },
  { key: 'TERRITORIES', label: 'Territories', icon: Hexagon },
  { key: 'DISTANCE', label: 'Distance', icon: Route },
];

const PERIODS: Array<{ key: LeaderboardPeriod; label: string }> = [
  { key: 'GLOBAL', label: 'All-Time' },
  { key: 'WEEKLY', label: 'Weekly' },
  { key: 'MONTHLY', label: 'Monthly' },
  { key: 'FRIENDS', label: 'Friends' },
];

function formatScore(entry: LeaderboardEntry, metric: LeaderboardMetric): string {
  const raw =
    entry.score ??
    (metric === 'XP'
      ? entry.xp
      : metric === 'TERRITORIES'
        ? entry.territoryCount
        : entry.totalDistance) ??
    0;

  if (metric === 'DISTANCE') {
    return `${Number(raw).toFixed(2)} km`;
  }
  if (metric === 'TERRITORIES') {
    const count = Math.round(Number(raw));
    return `${count.toLocaleString('en-US')} ${count === 1 ? 'hex' : 'hexes'}`;
  }
  return `${Math.round(Number(raw)).toLocaleString('en-US')} XP`;
}

interface LeaderboardPanelProps {
  compact?: boolean;
  limit?: number;
}

export function LeaderboardPanel({ compact = false, limit = 20 }: LeaderboardPanelProps) {
  const currentUser = useUserStore((state) => state.user);
  const [metric, setMetric] = useState<LeaderboardMetric>('XP');
  const [period, setPeriod] = useState<LeaderboardPeriod>('GLOBAL');
  const [page, setPage] = useState(1);
  const [rankings, setRankings] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchRankings = useCallback(
    (nextMetric: LeaderboardMetric, nextPeriod: LeaderboardPeriod, nextPage: number) => {
      return leaderboardService.getRankings({
        type: nextMetric,
        period: nextPeriod,
        limit,
        page: compact ? 1 : nextPage,
      });
    },
    [limit, compact],
  );

  useEffect(() => {
    let cancelled = false;
    fetchRankings(metric, period, page)
      .then((data) => {
        if (!cancelled) {
          setError(null);
          setRankings(data.rankings || []);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError('Unable to load leaderboard rankings right now.');
          setRankings([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [fetchRankings, metric, period, page]);

  const handleMetricChange = (nextMetric: LeaderboardMetric) => {
    setLoading(true);
    setError(null);
    setMetric(nextMetric);
    setPage(1);
  };

  const handlePeriodChange = (nextPeriod: LeaderboardPeriod) => {
    setLoading(true);
    setError(null);
    setPeriod(nextPeriod);
    setPage(1);
  };

  const handleRetry = () => {
    setLoading(true);
    setError(null);
    fetchRankings(metric, period, page)
      .then((data) => setRankings(data.rankings || []))
      .catch(() => {
        setError('Unable to load leaderboard rankings right now.');
        setRankings([]);
      })
      .finally(() => setLoading(false));
  };

  return (
    <Card className="border-[#20282b] bg-[#121719]">
      <CardHeader className="border-b border-[#20282b] pb-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#dcfa79]/15 border border-[#dcfa79]/30 text-[#dcfa79]">
              <Trophy className="h-4.5 w-4.5" />
            </div>
            <div>
              <CardTitle className="text-base font-semibold text-white">
                {compact ? 'Top Runners' : 'Global & Friends Leaderboard'}
              </CardTitle>
              <CardDescription>
                Rankings by XP earned, claimed hexes, and verified distance
              </CardDescription>
            </div>
          </div>

          {compact && (
            <Link
              href="/leaderboard"
              className="text-xs font-medium text-[var(--color-primary)] transition hover:text-white"
            >
              Full leaderboard
            </Link>
          )}
        </div>

        {/* Metric & Period Switchers */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div
            role="tablist"
            aria-label="Leaderboard metric"
            className="inline-flex rounded-xl border border-[#20282b] bg-[#0b1012] p-1 gap-1"
          >
            {METRICS.map(({ key, label, icon: Icon }) => {
              const active = metric === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleMetricChange(key)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[#dcfa79] text-[#101613]'
                      : 'text-[#94a3b8] hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              );
            })}
          </div>

          <div
            role="tablist"
            aria-label="Leaderboard period"
            className="inline-flex flex-wrap rounded-xl border border-[#20282b] bg-[#0b1012] p-1 gap-1"
          >
            {PERIODS.map(({ key, label }) => {
              const active = period === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handlePeriodChange(key)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[#2dd4bf]/20 text-[#2dd4bf] border border-[#2dd4bf]/30'
                      : 'text-[#94a3b8] hover:text-white border border-transparent'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-2 sm:p-3">
        {loading ? (
          <div className="space-y-2 p-2">
            {Array.from({ length: compact ? 4 : 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-12 rounded-xl bg-white/[0.03] animate-pulse"
              />
            ))}
          </div>
        ) : error ? (
          <div className="p-6 text-center space-y-3">
            <p className="text-sm text-rose-300">{error}</p>
            <Button
              size="sm"
              variant="outline"
              onClick={handleRetry}
              className="border-[#20282b] text-xs"
            >
              Retry
            </Button>
          </div>
        ) : rankings.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            {period === 'FRIENDS' ? (
              <>
                <Users className="h-8 w-8 text-[#2dd4bf]/60 mx-auto" />
                <p className="text-sm font-semibold text-white">No friend rankings yet</p>
                <p className="text-xs text-[#949494]">
                  Connect with nearby runners to compare weekly XP and territories.
                </p>
              </>
            ) : (
              <>
                <Trophy className="h-8 w-8 text-[#dcfa79]/60 mx-auto" />
                <p className="text-sm font-semibold text-white">No ranked activity in this window</p>
                <p className="text-xs text-[#949494]">
                  Complete a run or claim hexes to take the #1 spot.
                </p>
              </>
            )}
          </div>
        ) : (
          <div className="space-y-1">
            {rankings.map((entry) => {
              const isMe = currentUser?.id === entry.id || currentUser?.username === entry.username;
              const rankTitle = getRankTitle(entry.level);
              const isTop1 = entry.rank === 1;
              const isTop2 = entry.rank === 2;
              const isTop3 = entry.rank === 3;

              return (
                <div
                  key={`${entry.id}-${entry.rank}`}
                  className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 transition-colors ${
                    isMe
                      ? 'border border-[#dcfa79]/35 bg-[#dcfa79]/10'
                      : 'border border-transparent hover:bg-[#1a2224]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold tabular-nums ${
                        isTop1
                          ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40'
                          : isTop2
                            ? 'bg-slate-300/15 text-slate-200 border border-slate-300/30'
                            : isTop3
                              ? 'bg-orange-400/15 text-orange-300 border border-orange-400/30'
                              : 'bg-white/[0.04] text-[#949494]'
                      }`}
                    >
                      {isTop1 ? (
                        <Crown className="h-4 w-4" />
                      ) : isTop2 || isTop3 ? (
                        <Medal className="h-4 w-4" />
                      ) : (
                        `#${entry.rank}`
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold text-white">
                          @{entry.username}
                        </span>
                        {isMe && (
                          <span className="rounded-full bg-[#dcfa79] px-1.5 py-0.5 text-[10px] font-bold text-[#101613]">
                            You
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#949494]">
                        Lvl {entry.level} &middot; {rankTitle}
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <span className="text-sm font-bold font-mono text-white">
                      {formatScore(entry, metric)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {!compact && (rankings.length > 0 || page > 1) && (
          <div className="mt-3 flex items-center justify-between border-t border-[#20282b] px-2 pt-3">
            <span className="text-xs text-[#949494]">Page {page}</span>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={page <= 1 || loading}
                onClick={() => {
                  setLoading(true);
                  setPage((p) => Math.max(1, p - 1));
                }}
                className="h-8 border-[#20282b] bg-transparent text-xs"
              >
                <ChevronLeft className="h-3.5 w-3.5 mr-1" />
                Prev
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={rankings.length < limit || loading}
                onClick={() => {
                  setLoading(true);
                  setPage((p) => p + 1);
                }}
                className="h-8 border-[#20282b] bg-transparent text-xs"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5 ml-1" />
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
