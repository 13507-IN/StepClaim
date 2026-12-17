'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { DynamicMap } from '@/components/map/dynamic-map';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { runService, PublicRunDetailItem } from '@/services/run.api';
import { refineRoutePolyline } from '@/lib/gpsFilter';
import { calculateDistance } from '@/lib/utils';
import { calculateSteps, calculateCalories } from '@/store/useUserStore';
import { ShareRouteModal } from '@/components/run/share-route-modal';
import { CaptureReplayPlayer } from '@/components/run/capture-replay-player';
import { SiteFooter } from '@/components/layout/footer';
import {
  Clock,
  Flame,
  Footprints,
  Gauge,
  Hexagon,
  Navigation,
  Route,
  Share2,
  Calendar,
  Film,
  Map as MapIcon,
} from 'lucide-react';

export default function PublicSharedRunPage() {
  const params = useParams();
  const runId = params.id as string;

  const [run, setRun] = useState<PublicRunDetailItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'replay' | 'map'>('replay');

  useEffect(() => {
    if (!runId) return;
    runService
      .getPublicRunDetails(runId)
      .then((data) => setRun(data))
      .catch(() => setError('This shared workout could not be found or has expired.'))
      .finally(() => setLoading(false));
  }, [runId]);

  const rawRoutePath = useMemo<[number, number][]>(
    () => (run?.locations || []).map((loc) => [loc.latitude, loc.longitude]),
    [run],
  );

  const routePath = useMemo<[number, number][]>(
    () => refineRoutePolyline(rawRoutePath),
    [rawRoutePath],
  );

  const splits = useMemo(() => {
    const out: { km: number; timeStr: string }[] = [];
    if (!run?.locations || run.locations.length < 2) return out;
    let totalKm = 0;
    let nextKm = 1;
    let prevTime = new Date(run.locations[0].timestamp).getTime();

    for (let i = 1; i < run.locations.length; i++) {
      const p1 = run.locations[i - 1];
      const p2 = run.locations[i];
      totalKm += calculateDistance(p1.latitude, p1.longitude, p2.latitude, p2.longitude);
      if (totalKm >= nextKm) {
        const curTime = new Date(p2.timestamp).getTime();
        const splitSecs = Math.max(1, Math.round((curTime - prevTime) / 1000));
        const mins = Math.floor(splitSecs / 60);
        const secs = splitSecs % 60;
        out.push({ km: nextKm, timeStr: `${mins}'${secs < 10 ? '0' : ''}${secs}" /km` });
        prevTime = curTime;
        nextKm += 1;
      }
    }
    return out;
  }, [run]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0a0d0f] flex flex-col items-center justify-center p-6 gap-3 text-center">
        <div className="w-10 h-10 border-4 border-[#2dd4bf] border-t-transparent rounded-full animate-spin" />
        <p className="text-gray-400 text-sm font-medium">Loading Shared Route…</p>
      </div>
    );
  }

  if (error || !run) {
    return (
      <div className="min-h-screen bg-[#0a0d0f] flex flex-col items-center justify-center p-6 text-center gap-4">
        <p className="text-red-400 font-semibold">{error || 'Route not found'}</p>
        <Link href="/">
          <Button className="rounded-full bg-[#2dd4bf] text-[#071011] font-bold">
            Explore StepClaim
          </Button>
        </Link>
      </div>
    );
  }

  const startDate = new Date(run.startTime);
  const hour = startDate.getHours();
  const title =
    hour >= 5 && hour < 12
      ? 'Morning Run'
      : hour >= 12 && hour < 17
        ? 'Afternoon Activity'
        : hour >= 17 && hour < 21
          ? 'Evening Run'
          : 'Night Run';

  const hrs = Math.floor(run.duration / 3600);
  const mins = Math.floor((run.duration % 3600) / 60);
  const secs = run.duration % 60;
  const durationText =
    hrs > 0
      ? `${hrs}h ${mins}m`
      : mins > 0
        ? `${mins}m ${secs}s`
        : `${secs}s`;

  const avgSpeedKmh = (run.averageSpeed || 0) * 3.6;
  const paceMinPerKm = avgSpeedKmh > 0.5 ? 60 / avgSpeedKmh : 0;
  const paceMins = Math.floor(paceMinPerKm);
  const paceSecs = Math.round((paceMinPerKm - paceMins) * 60);
  const paceText =
    paceMinPerKm > 0 && paceMinPerKm < 45
      ? `${paceMins}'${paceSecs < 10 ? '0' : ''}${paceSecs}" /km`
      : "--'--\" /km";

  const inferredActivity =
    avgSpeedKmh >= 16 ? 'CYCLING' : avgSpeedKmh >= 7 ? 'RUNNING' : 'WALKING';
  const steps = calculateSteps(run.distance, run.userHeight || 175, inferredActivity);
  const calories = calculateCalories(run.distance, run.userWeight || 70, inferredActivity);
  const dateLabel = startDate.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const mapCenter: [number, number] =
    routePath.length > 0 ? routePath[Math.floor(routePath.length / 2)] : [28.6139, 77.209];

  return (
    <div className="min-h-screen bg-[#0a0d0f] text-white">
      {/* Compact Public Top Header */}
      <header className="border-b border-white/10 bg-[#0a0d0f]/95 backdrop-blur sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between gap-2">
          <Link href="/" className="flex items-center gap-2 font-black tracking-tight text-white">
            <span className="flex h-7 w-7 items-center justify-center bg-[#2dd4bf] text-[#071011] [clip-path:polygon(25%_6%,75%_6%,100%_50%,75%_94%,25%_94%,0_50%)]">
              <Hexagon className="h-3.5 w-3.5" />
            </span>
            <span className="text-base">StepClaim</span>
          </Link>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setShareOpen(true)}
              className="h-8 rounded-full border-white/15 bg-white/5 hover:bg-white/10 text-xs font-semibold"
            >
              <Share2 className="w-3.5 h-3.5 mr-1.5 text-[#2dd4bf]" />
              Share
            </Button>
            <Link href="/register">
              <Button
                size="sm"
                className="h-8 rounded-full bg-[#2dd4bf] hover:bg-[#14b8a6] text-[#071011] text-xs font-bold"
              >
                Join Free
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-6 sm:py-8 space-y-6">
        {/* Title & Athlete Meta */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#2dd4bf] bg-[#2dd4bf]/10 border border-[#2dd4bf]/25 px-3 py-1 rounded-full mb-2">
              @{run.username} • Level {run.userLevel}
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">{title}</h1>
            <p className="text-xs sm:text-sm text-gray-400 flex items-center gap-1.5 mt-1">
              <Calendar className="w-3.5 h-3.5" />
              {dateLabel}
            </p>
          </div>

          <Button
            onClick={() => setShareOpen(true)}
            className="rounded-xl bg-[#2dd4bf] hover:bg-[#14b8a6] text-[#071011] font-bold h-10 px-4 self-start sm:self-auto"
          >
            <Share2 className="w-4 h-4 mr-2" />
            Download / Share Card
          </Button>
        </div>

        {/* Interactive Capture Replay & Map Switcher */}
        <div className="space-y-3">
          <div className="inline-flex rounded-xl bg-black/40 p-1 border border-white/10">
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
              Interactive Map
            </button>
          </div>

          {viewMode === 'replay' ? (
            <div className="max-w-sm mx-auto">
              <CaptureReplayPlayer
                stats={{
                  runId: run.id,
                  title,
                  username: run.username,
                  dateLabel,
                  distanceKm: run.distance,
                  steps,
                  durationText,
                  paceText,
                  calories,
                  routePath,
                  capturedHexes: run.capturedHexes,
                  xpGained: run.xpGained,
                }}
                format="post"
                autoPlay={true}
              />
            </div>
          ) : (
            <div className="h-[300px] sm:h-[440px] w-full rounded-2xl overflow-hidden border border-white/10 shadow-2xl">
              <DynamicMap
                center={mapCenter}
                interactive={true}
                routePath={routePath}
                username={run.username}
                capturedTerritories={run.capturedHexes || []}
                trackColor="#2dd4bf"
                fitRouteBounds={true}
              />
            </div>
          )}
        </div>

        {/* Telemetry Grid */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <Card className="glass-panel border-l-4 border-l-[#2dd4bf]">
            <CardHeader className="flex flex-row items-center justify-between pb-1 p-3.5">
              <CardTitle className="text-[10px] font-semibold uppercase text-gray-400">Distance</CardTitle>
              <Navigation className="w-4 h-4 text-[#2dd4bf]" />
            </CardHeader>
            <CardContent className="p-3.5 pt-0">
              <div className="text-xl sm:text-2xl font-black">{run.distance.toFixed(2)} km</div>
            </CardContent>
          </Card>

          <Card className="glass-panel border-l-4 border-l-amber-400">
            <CardHeader className="flex flex-row items-center justify-between pb-1 p-3.5">
              <CardTitle className="text-[10px] font-semibold uppercase text-gray-400">Footsteps</CardTitle>
              <Footprints className="w-4 h-4 text-amber-400" />
            </CardHeader>
            <CardContent className="p-3.5 pt-0">
              <div className="text-xl sm:text-2xl font-black">{steps.toLocaleString('en-US')}</div>
            </CardContent>
          </Card>

          <Card className="glass-panel border-l-4 border-l-sky-400">
            <CardHeader className="flex flex-row items-center justify-between pb-1 p-3.5">
              <CardTitle className="text-[10px] font-semibold uppercase text-gray-400">Duration</CardTitle>
              <Clock className="w-4 h-4 text-sky-400" />
            </CardHeader>
            <CardContent className="p-3.5 pt-0">
              <div className="text-xl sm:text-2xl font-black">{durationText}</div>
            </CardContent>
          </Card>

          <Card className="glass-panel border-l-4 border-l-emerald-400">
            <CardHeader className="flex flex-row items-center justify-between pb-1 p-3.5">
              <CardTitle className="text-[10px] font-semibold uppercase text-gray-400">Avg Pace</CardTitle>
              <Gauge className="w-4 h-4 text-emerald-400" />
            </CardHeader>
            <CardContent className="p-3.5 pt-0">
              <div className="text-lg sm:text-xl font-black">{paceText}</div>
            </CardContent>
          </Card>

          <Card className="glass-panel border-l-4 border-l-rose-400 col-span-2 md:col-span-1">
            <CardHeader className="flex flex-row items-center justify-between pb-1 p-3.5">
              <CardTitle className="text-[10px] font-semibold uppercase text-gray-400">Calories</CardTitle>
              <Flame className="w-4 h-4 text-rose-400" />
            </CardHeader>
            <CardContent className="p-3.5 pt-0">
              <div className="text-xl sm:text-2xl font-black">{calories} kcal</div>
            </CardContent>
          </Card>
        </div>

        {/* Splits */}
        {splits.length > 0 && (
          <Card className="glass-panel">
            <CardHeader>
              <CardTitle className="text-base sm:text-lg font-bold flex items-center gap-2">
                <Route className="w-5 h-5 text-[#2dd4bf]" />
                Kilometer Splits
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {splits.map((s) => (
                <div
                  key={s.km}
                  className="flex items-center justify-between p-2.5 rounded-lg bg-white/5 border border-white/5 text-sm"
                >
                  <span className="font-semibold text-gray-200">Kilometer {s.km}</span>
                  <span className="font-mono text-[#2dd4bf] font-bold">{s.timeStr}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </main>

      <ShareRouteModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        stats={{
          runId: run.id,
          title,
          username: run.username,
          dateLabel,
          distanceKm: run.distance,
          steps,
          durationText,
          paceText,
          calories,
          routePath,
          capturedHexes: run.capturedHexes,
          xpGained: run.xpGained,
        }}
      />

      <SiteFooter />
    </div>
  );
}
