'use client';

import React, { useEffect, useState, use } from 'react';
import Link from 'next/link';
import { DynamicMap } from '@/components/map/dynamic-map';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Calendar, Clock, Flame, Gauge, Navigation, Route, Footprints, Share2, Film, Map as MapIcon, Sparkles, Trophy, Zap, Hexagon } from 'lucide-react';
import { runService, RunDetailItem } from '@/services/run.api';
import { territoryService } from '@/services/territory.api';
import { useUserStore, calculateSteps, calculateCalories } from '@/store/useUserStore';
import { calculateDistance } from '@/lib/utils';
import { refineRoutePolyline } from '@/lib/gpsFilter';
import { ShareRouteModal } from '@/components/run/share-route-modal';
import { CaptureReplayPlayer } from '@/components/run/capture-replay-player';
import { getLevelProgress, getRankTitle } from '@/lib/gamification';

interface RunRewardSummary {
  xpGained: number;
  distanceXpGained: number;
  captureXpGained: number;
  reclaimedCount: number;
  leveledUp: boolean;
  previousLevel: number;
  newLevel: number;
  streakMilestone: boolean;
  capturedCount: number;
  unlockedBadges: Array<{
    id: string;
    name: string;
    description: string;
    icon: string;
  }>;
}

export default function RunDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params);
  const runId = resolvedParams.id;
  const currentUser = useUserStore((state) => state.user);

  const [run, setRun] = useState<RunDetailItem | null>(null);
  const [capturedTerritories, setCapturedTerritories] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'map' | 'replay'>('map');
  const [rewardSummary, setRewardSummary] = useState<RunRewardSummary | null>(null);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        const storageKey = `stepclaim_run_reward:${runId}`;
        const raw = sessionStorage.getItem(storageKey);
        if (raw) {
          setRewardSummary(JSON.parse(raw) as RunRewardSummary);
          sessionStorage.removeItem(storageKey);
        }
      } catch {
        // Ignore storage errors
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [runId]);

  useEffect(() => {
    async function loadData() {
      try {
        setLoading(true);
        const [runDetails, territories] = await Promise.all([
          runService.getRunDetails(runId),
          territoryService.getMyTerritories().catch(() => [])
        ]);
        setRun(runDetails);
        setCapturedTerritories(territories.map(t => t.gridId));
      } catch (err: unknown) {
        console.error('Failed to load run details:', err);
        setError(err instanceof Error ? err.message : 'Failed to fetch run details.');
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [runId]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-full p-8 text-center gap-3">
        <div className="w-10 h-10 border-4 border-[#2dd4bf] border-t-transparent rounded-full animate-spin" />
        <p className="text-gray-400 font-medium">Reconstructing Recorded GPS Path...</p>
      </div>
    );
  }

  if (error || !run) {
    return (
      <div className="p-8 max-w-xl mx-auto text-center space-y-4">
        <h2 className="text-2xl font-bold text-red-400">Activity Not Found</h2>
        <p className="text-gray-400">{error || 'Could not load recorded activity path.'}</p>
        <Link href="/dashboard">
          <Button variant="outline" className="rounded-full">
            <ArrowLeft className="w-4 h-4 mr-2" /> Back to Dashboard
          </Button>
        </Link>
      </div>
    );
  }

  // Extract & refine GPS path coordinates [lat, lng]
  const rawRoutePath: [number, number][] = (run.locations || []).map((loc) => [loc.latitude, loc.longitude]);
  const routePath: [number, number][] = refineRoutePolyline(rawRoutePath);

  // Center map on middle point of routePath or first location
  const mapCenter: [number, number] = routePath.length > 0 
    ? [run.locations[0].latitude, run.locations[0].longitude]
    : [28.6139, 77.2090];

  // Duration Formatter
  const formatDuration = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const remainingSecs = secs % 60;
    if (mins >= 60) {
      const hrs = Math.floor(mins / 60);
      const remMins = mins % 60;
      return `${hrs}h ${remMins}m ${remainingSecs}s`;
    }
    return `${mins}m ${remainingSecs}s`;
  };

  // Average Pace
  const avgPaceString = () => {
    if (!run.distance || run.distance <= 0 || !run.duration) return `--'--"`;
    const paceDecimal = (run.duration / 60) / run.distance;
    const paceMins = Math.floor(paceDecimal);
    const paceSecs = Math.round((paceDecimal - paceMins) * 60);
    return `${paceMins}'${paceSecs.toString().padStart(2, '0')}" /km`;
  };

  // Average Speed (km/h)
  const avgSpeedKmH = run.duration > 0 ? ((run.distance / run.duration) * 3600).toFixed(1) : '0.0';

  // Activity Title generator
  const startDate = new Date(run.startTime);
  const hour = startDate.getHours();
  const activityTitle = hour >= 5 && hour < 12 
    ? 'Morning Run' 
    : hour >= 12 && hour < 17 
    ? 'Afternoon Workout' 
    : hour >= 17 && hour < 21 
    ? 'Evening Run' 
    : 'Night Conquest';

  // Calculate Kilometer Split Breakdown
  const splits: { km: number; splitTimeSecs: number; pace: string }[] = [];
  if (routePath.length > 1 && run.locations.length > 1) {
    let accDist = 0;
    let targetKm = 1.0;
    let prevTime = new Date(run.locations[0].timestamp).getTime();

    for (let i = 1; i < run.locations.length; i++) {
      const loc1 = run.locations[i - 1];
      const loc2 = run.locations[i];
      const stepDist = calculateDistance(loc1.latitude, loc1.longitude, loc2.latitude, loc2.longitude);
      accDist += stepDist;

      if (accDist >= targetKm) {
        const currentTime = new Date(loc2.timestamp).getTime();
        const splitSecs = Math.max(1, Math.round((currentTime - prevTime) / 1000));
        const paceDecimal = splitSecs / 60; // 1km split
        const pMins = Math.floor(paceDecimal);
        const pSecs = Math.round((paceDecimal - pMins) * 60);
        
        splits.push({
          km: Math.floor(targetKm),
          splitTimeSecs: splitSecs,
          pace: `${pMins}'${pSecs.toString().padStart(2, '0')}"`,
        });

        targetKm += 1.0;
        prevTime = currentTime;
      }
    }
  }

  const dateLabel = startDate.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const avgSpeedVal = run.duration > 0 ? (run.distance / run.duration) * 3600 : 0;
  const inferredActivity =
    avgSpeedVal >= 16 ? 'CYCLING' : avgSpeedVal >= 7 ? 'RUNNING' : 'WALKING';
  const runSteps = calculateSteps(run.distance, currentUser?.height || 175, inferredActivity);
  const runCalories = calculateCalories(run.distance, currentUser?.weight || 70, inferredActivity);
  const displayXp = rewardSummary?.xpGained ?? run.xpGained ?? 0;
  const levelInfo = currentUser ? getLevelProgress(currentUser.xp || 0) : null;

  return (
    <div className="p-4 sm:p-6 space-y-5 sm:space-y-6 max-w-6xl mx-auto pb-12">
      {/* Top Bar Navigation */}
      <div className="flex items-center justify-between gap-2">
        <Link href="/dashboard">
          <Button variant="ghost" size="sm" className="rounded-full text-gray-400 hover:text-white px-2.5 sm:px-3">
            <ArrowLeft className="w-4 h-4 mr-1.5" /> Overview
          </Button>
        </Link>
        <div className="flex items-center gap-2">
          <span className="hidden sm:flex text-xs font-semibold px-3 py-1 rounded-full bg-[#2dd4bf]/10 border border-[#2dd4bf]/30 text-[#2dd4bf] items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#2dd4bf]" />
            Verified GPS Route
          </span>
          <Button
            size="sm"
            onClick={() => setShareOpen(true)}
            className="rounded-full bg-[#2dd4bf] hover:bg-[#14b8a6] text-[#071011] font-bold h-8 px-3.5 text-xs"
          >
            <Share2 className="w-3.5 h-3.5 mr-1.5" />
            Share Route
          </Button>
        </div>
      </div>

      {/* Header Profile & Title Card */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white/5 p-4 sm:p-6 rounded-2xl border border-white/10 glass-panel">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-gray-400 mb-1">
            <span className="font-semibold text-white">{currentUser?.username || 'Runner'}</span>
            <span>•</span>
            <span className="flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" />
              {dateLabel}
            </span>
            <span>•</span>
            <span className="flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              {startDate.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">{activityTitle}</h1>
        </div>

        <div className="flex items-center gap-2.5 w-full sm:w-auto justify-between sm:justify-end">
          <div className="bg-[#2dd4bf]/10 border border-[#2dd4bf]/30 text-[#2dd4bf] px-3.5 py-2 rounded-xl text-center">
            <span className="text-[10px] font-semibold uppercase tracking-wider block">XP Awarded</span>
            <span className="text-lg sm:text-xl font-extrabold">+{displayXp} XP</span>
          </div>
          <Button
            onClick={() => setShareOpen(true)}
            variant="outline"
            className="h-12 px-4 rounded-xl border-white/15 bg-white/5 hover:bg-white/10 text-white font-semibold sm:hidden"
          >
            <Share2 className="w-4 h-4 mr-1.5 text-[#2dd4bf]" />
            Share
          </Button>
        </div>
      </div>

      {/* Post-Run Gamification Reward Summary */}
      {rewardSummary && (
        <div className="rounded-2xl border border-[#dcfa79]/35 bg-gradient-to-br from-[#17231a] to-[#101613] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#dcfa79] text-[#101613]">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-white">
                  {rewardSummary.leveledUp
                    ? `Level Up! Level ${rewardSummary.previousLevel} → Level ${rewardSummary.newLevel} (${getRankTitle(rewardSummary.newLevel)})`
                    : 'Run Rewards Summary'}
                </h2>
                <p className="text-xs text-[#acb8ae]">
                  Total earned from distance, new hex claims, and rival bounties
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {rewardSummary.streakMilestone && (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-400/15 px-3 py-1 text-xs font-bold text-amber-300">
                  <Flame className="h-3.5 w-3.5" />
                  Daily Streak Extended!
                </span>
              )}
              {rewardSummary.reclaimedCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#2dd4bf]/40 bg-[#2dd4bf]/15 px-3 py-1 text-xs font-bold text-[#2dd4bf]">
                  <Zap className="h-3.5 w-3.5" />
                  {rewardSummary.reclaimedCount}× 2x Reclaim Bounty
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="rounded-xl border border-white/10 bg-black/25 p-3">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#949494]">
                Distance XP
              </span>
              <p className="mt-1 text-lg font-bold text-white">
                +{rewardSummary.distanceXpGained} XP
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/25 p-3">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#949494] flex items-center gap-1">
                <Hexagon className="h-3 w-3 text-[#dcfa79]" />
                Capture XP ({rewardSummary.capturedCount} hexes)
              </span>
              <p className="mt-1 text-lg font-bold text-[#dcfa79]">
                +{rewardSummary.captureXpGained} XP
              </p>
            </div>
            {levelInfo && (
              <div className="col-span-2 sm:col-span-1 rounded-xl border border-white/10 bg-black/25 p-3">
                <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#949494]">
                  <span>{levelInfo.title}</span>
                  <span className="text-[#dcfa79]">{levelInfo.progressPercent}%</span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-[#dcfa79]"
                    style={{ width: `${levelInfo.progressPercent}%` }}
                  />
                </div>
                <p className="mt-1 text-[11px] text-[#949494]">
                  {levelInfo.nextLevelTitle
                    ? `${levelInfo.xpRemaining.toLocaleString('en-US')} XP to ${levelInfo.nextLevelTitle}`
                    : 'Max rank reached'}
                </p>
              </div>
            )}
          </div>

          {rewardSummary.unlockedBadges.length > 0 && (
            <div className="space-y-2 pt-1">
              <p className="text-xs font-bold uppercase tracking-wider text-yellow-300 flex items-center gap-1.5">
                <Trophy className="h-3.5 w-3.5" />
                Badges Unlocked on This Run
              </p>
              <div className="flex flex-wrap gap-2.5">
                {rewardSummary.unlockedBadges.map((badge) => (
                  <div
                    key={badge.id}
                    className="inline-flex items-center gap-2 rounded-xl border border-yellow-400/35 bg-yellow-400/10 px-3 py-2"
                  >
                    <span className="text-lg" aria-hidden="true">{badge.icon}</span>
                    <div>
                      <p className="text-xs font-bold text-white">{badge.name}</p>
                      <p className="text-[11px] text-yellow-100/80">{badge.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Interactive Full Path Map / Capture Replay Toggle */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex rounded-xl bg-black/40 p-1 border border-white/10">
            <button
              type="button"
              onClick={() => setViewMode('map')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                viewMode === 'map'
                  ? 'bg-[#2dd4bf] text-[#071011]'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" />
              Live Map
            </button>
            <button
              type="button"
              onClick={() => setViewMode('replay')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                viewMode === 'replay'
                  ? 'bg-[#2dd4bf] text-[#071011]'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              <Film className="w-3.5 h-3.5" />
              Capture Replay
            </button>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setShareOpen(true)}
            className="rounded-xl border-[#2dd4bf]/35 bg-[#2dd4bf]/10 hover:bg-[#2dd4bf]/20 text-[#2dd4bf] text-xs font-bold"
          >
            <Share2 className="w-3.5 h-3.5 mr-1.5" />
            Export Story / Card
          </Button>
        </div>

        {viewMode === 'map' ? (
          <div className="h-[300px] sm:h-[440px] w-full rounded-2xl overflow-hidden shadow-2xl border border-white/10 relative">
            <DynamicMap
              center={mapCenter}
              interactive={true}
              routePath={routePath}
              username={currentUser?.username}
              capturedTerritories={
                run.capturedHexes && run.capturedHexes.length > 0
                  ? run.capturedHexes
                  : capturedTerritories
              }
              trackColor="#2dd4bf"
              fitRouteBounds={true}
            />
          </div>
        ) : (
          <div className="max-w-sm mx-auto">
            <CaptureReplayPlayer
              stats={{
                runId: run.id,
                title: activityTitle,
                username: currentUser?.username || 'Runner',
                dateLabel,
                distanceKm: run.distance,
                steps: runSteps,
                durationText: formatDuration(run.duration),
                paceText: avgPaceString(),
                calories: runCalories,
                routePath,
                capturedHexes: run.capturedHexes,
                xpGained: displayXp,
              }}
              format="post"
              autoPlay={true}
            />
          </div>
        )}
      </div>

      {/* Stat Summaries Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
        <Card className="glass-panel border-l-4 border-l-amber-400">
          <CardHeader className="flex flex-row items-center justify-between pb-1.5 p-3.5">
            <CardTitle className="text-[10px] font-semibold uppercase text-gray-400 tracking-wider">Footsteps</CardTitle>
            <Footprints className="h-4 w-4 text-amber-400" />
          </CardHeader>
          <CardContent className="p-3.5 pt-0">
            <div className="text-xl md:text-2xl font-black text-white">{runSteps.toLocaleString('en-US')}</div>
          </CardContent>
        </Card>

        <Card className="glass-panel border-l-4 border-l-[#2dd4bf]">
          <CardHeader className="flex flex-row items-center justify-between pb-1.5 p-3.5">
            <CardTitle className="text-[10px] font-semibold uppercase text-gray-400 tracking-wider">Distance</CardTitle>
            <Navigation className="h-4 w-4 text-[#2dd4bf]" />
          </CardHeader>
          <CardContent className="p-3.5 pt-0">
            <div className="text-xl md:text-2xl font-black text-white">{run.distance.toFixed(2)} <span className="text-xs font-normal text-gray-400">km</span></div>
          </CardContent>
        </Card>

        <Card className="glass-panel border-l-4 border-l-sky-400">
          <CardHeader className="flex flex-row items-center justify-between pb-1.5 p-3.5">
            <CardTitle className="text-[10px] font-semibold uppercase text-gray-400 tracking-wider">Moving Time</CardTitle>
            <Clock className="h-4 w-4 text-sky-400" />
          </CardHeader>
          <CardContent className="p-3.5 pt-0">
            <div className="text-xl md:text-2xl font-black text-white">{formatDuration(run.duration)}</div>
          </CardContent>
        </Card>

        <Card className="glass-panel border-l-4 border-l-emerald-400">
          <CardHeader className="flex flex-row items-center justify-between pb-1.5 p-3.5">
            <CardTitle className="text-[10px] font-semibold uppercase text-gray-400 tracking-wider">Avg Pace</CardTitle>
            <Gauge className="h-4 w-4 text-emerald-400" />
          </CardHeader>
          <CardContent className="p-3.5 pt-0">
            <div className="text-xl md:text-2xl font-black text-white">{avgPaceString()}</div>
          </CardContent>
        </Card>

        <Card className="glass-panel border-l-4 border-l-teal-400">
          <CardHeader className="flex flex-row items-center justify-between pb-1.5 p-3.5">
            <CardTitle className="text-[10px] font-semibold uppercase text-gray-400 tracking-wider">Avg Speed</CardTitle>
            <Flame className="h-4 w-4 text-teal-400" />
          </CardHeader>
          <CardContent className="p-3.5 pt-0">
            <div className="text-xl md:text-2xl font-black text-white">{avgSpeedKmH} <span className="text-xs font-normal text-gray-400">km/h</span></div>
          </CardContent>
        </Card>

        <Card className="glass-panel border-l-4 border-l-rose-400">
          <CardHeader className="flex flex-row items-center justify-between pb-1.5 p-3.5">
            <CardTitle className="text-[10px] font-semibold uppercase text-gray-400 tracking-wider">Calories</CardTitle>
            <Flame className="h-4 w-4 text-rose-400" />
          </CardHeader>
          <CardContent className="p-3.5 pt-0">
            <div className="text-xl md:text-2xl font-black text-white">{runCalories} <span className="text-xs font-normal text-gray-400">kcal</span></div>
          </CardContent>
        </Card>
      </div>

      {/* KM Splits Table */}
      {splits.length > 0 && (
        <Card className="glass-panel border-white/10">
          <CardHeader>
            <CardTitle className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
              <Route className="w-5 h-5 text-[#2dd4bf]" />
              Kilometer Splits Breakdown
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="divide-y divide-white/10">
              <div className="grid grid-cols-3 py-2 text-[11px] sm:text-xs font-bold uppercase tracking-wider text-gray-400">
                <span>Kilometer</span>
                <span>Split Time</span>
                <span>Pace</span>
              </div>
              {splits.map((split) => (
                <div key={split.km} className="grid grid-cols-3 py-3 text-xs sm:text-sm font-semibold text-white">
                  <span className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-black/60 border border-white/20 flex items-center justify-center text-xs text-[#2dd4bf]">
                      {split.km}
                    </span>
                    Km {split.km}
                  </span>
                  <span className="text-gray-300">{formatDuration(split.splitTimeSecs)}</span>
                  <span className="text-emerald-400">{split.pace} /km</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <ShareRouteModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        stats={{
          runId: run.id,
          title: activityTitle,
          username: currentUser?.username || 'Runner',
          dateLabel,
          distanceKm: run.distance,
          steps: runSteps,
          durationText: formatDuration(run.duration),
          paceText: avgPaceString(),
          calories: runCalories,
          routePath,
          capturedHexes: run.capturedHexes,
          xpGained: displayXp,
        }}
      />
    </div>
  );
}
