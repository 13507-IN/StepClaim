'use client';

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { DynamicMap } from '@/components/map/dynamic-map';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Play, Square, Pause, Gauge, Timer, Flame, Navigation, Footprints, Settings2, Volume2, VolumeX, AlertTriangle, RefreshCw, X } from 'lucide-react';
import { useGPS, PRECISE_GPS_MAX_ACCURACY_M } from '@/hooks/useGPS';
import { GpsTrackSmoother } from '@/lib/gpsFilter';

import { useRouter } from 'next/navigation';
import { useUserStore, calculateSteps, calculateCalories, calculateStepLength } from '@/store/useUserStore';
import { BodyProfileModal } from '@/components/profile/body-profile-modal';
import { LocationPermissionPrompt } from '@/components/location/location-permission-prompt';
import {
  unlockWorkoutAlerts,
  startBackgroundKeepAlive,
  stopBackgroundKeepAlive,
  updateMediaSessionSummary,
  announceWorkoutMilestone,
} from '@/lib/workoutAlerts';
import { useSocket } from '@/hooks/useSocket';
import { runService } from '@/services/run.api';
import { getApiErrorMessage, authService } from '@/services/auth.api';
import { cellToLatLng } from 'h3-js';
import type { ReclaimBountyItem, Territory } from '@/services/territory.api';

type ActivityType = 'WALKING' | 'RUNNING' | 'CYCLING';

export default function LiveRunPage() {
  const router = useRouter();
  const user = useUserStore((state) => state.user);
  const token = useUserStore((state) => state.token);
  const setUser = useUserStore((state) => state.setUser);
  
  const { socket, isConnected } = useSocket();
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  
  const [isRunning, setIsRunning] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  
  const [activityType, setActivityType] = useState<ActivityType>('WALKING');
  const [distance, setDistance] = useState(0); // distance in km
  const [durationSeconds, setDurationSeconds] = useState(0); // elapsed active time
  const [routePath, setRoutePath] = useState<[number, number][]>([]);
  const [stopError, setStopError] = useState<string | null>(null);
  const [startError, setStartError] = useState<string | null>(null);

  const [capturedTerritories, setCapturedTerritories] = useState<string[]>([]);
  const [mapTerritories, setMapTerritories] = useState<Territory[]>([]);
  const [bounties, setBounties] = useState<ReclaimBountyItem[]>([]);
  const [reclaimGridId, setReclaimGridId] = useState<string | null>(null);
  const [focusTargetHex, setFocusTargetHex] = useState(false);
  const [isBodyModalOpen, setIsBodyModalOpen] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [milestoneBanner, setMilestoneBanner] = useState<string | null>(null);

  useEffect(() => {
    const readReclaimTarget = () => {
      const param = new URLSearchParams(window.location.search).get('reclaim');
      setReclaimGridId(param);
      setFocusTargetHex(Boolean(param));
    };
    const frame = requestAnimationFrame(readReclaimTarget);
    window.addEventListener('popstate', readReclaimTarget);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('popstate', readReclaimTarget);
    };
  }, []);

  // Request GPS when component mounts
  const {
    location,
    error,
    loading: gpsLoading,
    signalQuality,
    permissionState,
    isApproximate,
    requestPermission,
    fixCount,
  } = useGPS(true);
  const [approxToastDismissed, setApproxToastDismissed] = useState(false);

  // Re-show the toast if GPS recovers to precise and later drops back to approximate
  const [previousApproximate, setPreviousApproximate] = useState(isApproximate);
  if (previousApproximate !== isApproximate) {
    setPreviousApproximate(isApproximate);
    if (!isApproximate) setApproxToastDismissed(false);
  }
  const estimatedSpeedKmh = location ? location.speed : null;
  const lat = location?.latitude;
  const lng = location?.longitude;

  const reclaimCenter: [number, number] | null = useMemo(() => {
    if (!reclaimGridId) return null;
    try {
      return cellToLatLng(reclaimGridId);
    } catch {
      return null;
    }
  }, [reclaimGridId]);

  const mapCenter: [number, number] = useMemo(() => {
    if (focusTargetHex && reclaimCenter) {
      return reclaimCenter;
    }
    return lat !== undefined && lng !== undefined
      ? [lat, lng]
      : reclaimCenter || [28.6139, 77.2090];
  }, [focusTargetHex, reclaimCenter, lat, lng]);
  
  // Athletic-grade 2D GPS Kalman & outlier smoother
  const gpsSmootherRef = useRef<GpsTrackSmoother>(new GpsTrackSmoother());
  const activityTypeRef = useRef(activityType);
  const stopInProgressRef = useRef(false);
  const runStartEpochRef = useRef<number | null>(null);
  const pauseStartedAtRef = useRef<number | null>(null);
  const pausedDurationMsRef = useRef<number>(0);
  const lastAnnouncedKmRef = useRef<number>(0);
  const lastAnnouncedHourRef = useRef<number>(0);
  const milestoneTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    activityTypeRef.current = activityType;
  }, [activityType]);

  // Timestamp-based Active Timer Effect (survives browser throttling/sleep & recovers on unlock)
  useEffect(() => {
    if (!isRunning || isPaused) return;

    const syncDuration = () => {
      if (runStartEpochRef.current === null) return;
      const elapsed = Math.max(
        0,
        Math.floor((Date.now() - runStartEpochRef.current - pausedDurationMsRef.current) / 1000),
      );
      setDurationSeconds(elapsed);
    };

    syncDuration();
    const timer = setInterval(syncDuration, 1000);
    const onVisChange = () => {
      if (document.visibilityState === 'visible') {
        syncDuration();
      }
    };
    document.addEventListener('visibilitychange', onVisChange);

    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisChange);
    };
  }, [isRunning, isPaused]);

  // Keep MediaSession & low-level audio alive while active, and stop cleanly on pause/end
  useEffect(() => {
    if (isRunning && !isPaused) {
      startBackgroundKeepAlive();
    } else {
      stopBackgroundKeepAlive();
    }
    return () => {
      stopBackgroundKeepAlive();
    };
  }, [isRunning, isPaused]);

  // Update lock-screen / media notification metrics
  useEffect(() => {
    if (!isRunning || isPaused) return;
    const stepsNow = calculateSteps(distance, user?.height || 175, activityType);
    updateMediaSessionSummary(distance, stepsNow);
  }, [isRunning, isPaused, distance, user?.height, activityType]);

  // Trigger vibration + spoken voice alerts every 1 km and every 1 hour
  useEffect(() => {
    if (!isRunning || isPaused || !activeRunId) return;

    const userHeight = user?.height || 175;
    const stepsNow = calculateSteps(distance, userHeight, activityTypeRef.current);

    const showBanner = (text: string) => {
      setMilestoneBanner(text);
      if (milestoneTimerRef.current) clearTimeout(milestoneTimerRef.current);
      milestoneTimerRef.current = setTimeout(() => setMilestoneBanner(null), 6500);
    };

    const formatSpokenTime = (secs: number) => {
      const hrs = Math.floor(secs / 3600);
      const mins = Math.floor((secs % 3600) / 60);
      const remSecs = secs % 60;
      const parts: string[] = [];
      if (hrs > 0) parts.push(`${hrs} hour${hrs > 1 ? 's' : ''}`);
      if (mins > 0) parts.push(`${mins} minute${mins > 1 ? 's' : ''}`);
      if (hrs === 0 && remSecs > 0) parts.push(`${remSecs} seconds`);
      return parts.join(' ') || 'less than a minute';
    };

    const completedKm = Math.floor(distance);
    if (completedKm > lastAnnouncedKmRef.current) {
      lastAnnouncedKmRef.current = completedKm;
      const spokenText = `${completedKm} kilometer${completedKm > 1 ? 's' : ''} completed. Time: ${formatSpokenTime(durationSeconds)}. Total steps: ${stepsNow.toLocaleString('en-US')}.`;
      announceWorkoutMilestone({
        title: `StepClaim: ${completedKm} km Completed`,
        spokenText,
        voiceEnabled,
      });
      showBanner(`${completedKm} km milestone reached • ${stepsNow.toLocaleString('en-US')} steps`);
    }

    const completedHours = Math.floor(durationSeconds / 3600);
    if (completedHours > lastAnnouncedHourRef.current) {
      lastAnnouncedHourRef.current = completedHours;
      const spokenText = `${completedHours} hour${completedHours > 1 ? 's' : ''} completed. Distance covered: ${distance.toFixed(2)} kilometers. Total steps: ${stepsNow.toLocaleString('en-US')}.`;
      announceWorkoutMilestone({
        title: `StepClaim: ${completedHours} Hour Milestone`,
        spokenText,
        voiceEnabled,
      });
      showBanner(`${completedHours} hr milestone reached • ${distance.toFixed(2)} km covered`);
    }
  }, [distance, durationSeconds, isRunning, isPaused, activeRunId, voiceEnabled, user?.height]);

  // Fetch your territories and all players' combat territories across the map
  useEffect(() => {
    if (!token) return;
    let cancelled = false;

    async function loadTerritories() {
      try {
        const { territoryService } = await import('@/services/territory.api');
        const [myTerritories, allMapTerritories, activeBounties] = await Promise.all([
          territoryService.getMyTerritories(),
          territoryService.getMapTerritories().catch(() => []),
          territoryService.getActiveBounties().catch(() => []),
        ]);
        if (!cancelled) {
          setCapturedTerritories(myTerritories.map((t) => t.gridId));
          setMapTerritories(allMapTerritories.length > 0 ? allMapTerritories : myTerritories);
          setBounties(activeBounties);
        }
      } catch (err) {
        if (!cancelled) {
          console.error('Failed to load territories:', err);
        }
      }
    }
    void loadTerritories();
    const refreshTimer = setInterval(() => {
      void loadTerritories();
    }, 30_000);
    return () => {
      cancelled = true;
      clearInterval(refreshTimer);
    };
  }, [token]);

  // Listen for real-time territory captures and rejection feedback over Socket.io
  useEffect(() => {
    if (!socket) return;

    const handleTerritoryCaptured = (data: {
      gridId?: string;
      gridIds?: string[];
      ownerId: string;
      username: string;
      status?: string;
      reclaimedCount?: number;
      xpGained?: number;
    }) => {
      const incoming = data.gridIds && data.gridIds.length > 0 ? data.gridIds : data.gridId ? [data.gridId] : [];
      if (incoming.length === 0) return;
      const incomingSet = new Set(incoming);
      const isMine = data.ownerId === user?.id;

      // Update global combat territory map ownership live
      setMapTerritories((prev) => {
        const nowIso = new Date().toISOString();
        const byGrid = new Map(prev.map((t) => [t.gridId, t]));
        for (const gridId of incoming) {
          const existing = byGrid.get(gridId);
          byGrid.set(gridId, {
            id: existing?.id ?? gridId,
            gridId,
            ownerId: data.ownerId,
            capturedAt: nowIso,
            lastActivity: nowIso,
            capturePoints: existing?.capturePoints ?? 100,
            owner: {
              id: data.ownerId,
              username: data.username,
              avatarUrl: existing?.owner?.avatarUrl ?? null,
              level: existing?.owner?.level,
            },
          });
        }
        return Array.from(byGrid.values());
      });

      // Keep your personal territory list accurate (add yours, remove if stolen by a rival)
      setCapturedTerritories((prev) => {
        if (isMine) {
          const merged = new Set(prev);
          let changed = false;
          for (const id of incoming) {
            if (!merged.has(id)) {
              merged.add(id);
              changed = true;
            }
          }
          return changed ? Array.from(merged) : prev;
        }
        const filtered = prev.filter((id) => !incomingSet.has(id));
        return filtered.length !== prev.length ? filtered : prev;
      });

      if (data.ownerId === user?.id) {
        setBounties((prev) => prev.filter((b) => !incoming.includes(b.gridId)));
        if (reclaimGridId && incoming.includes(reclaimGridId)) {
          setReclaimGridId(null);
          setFocusTargetHex(false);
        }
        if (data.status === 'reclaimed' || (data.reclaimedCount ?? 0) > 0) {
          setMilestoneBanner(`Turf Reclaimed! 2x XP Bonus (+${data.xpGained || 80} XP)`);
        }
      }
    };

    const handleTerritoryStolen = async () => {
      try {
        const { territoryService } = await import('@/services/territory.api');
        const activeBounties = await territoryService.getActiveBounties();
        setBounties(activeBounties);
      } catch {
        // ignore refresh error
      }
    };

    const handleLocationRejected = (data: { reason?: string }) => {
      if (data?.reason && data.reason !== 'jitter') {
        console.warn('[GPS] Backend rejected trackpoint:', data.reason);
      }
    };

    socket.on('TERRITORY_CAPTURED', handleTerritoryCaptured);
    socket.on('TERRITORY_STOLEN', handleTerritoryStolen);
    socket.on('LOCATION_REJECTED', handleLocationRejected);
    return () => {
      socket.off('TERRITORY_CAPTURED', handleTerritoryCaptured);
      socket.off('TERRITORY_STOLEN', handleTerritoryStolen);
      socket.off('LOCATION_REJECTED', handleLocationRejected);
    };
  }, [socket, user?.id, reclaimGridId]);

  // Screen Wake Lock API to prevent mobile phone screen from sleeping and halting GPS
  useEffect(() => {
    let wakeLock: WakeLockSentinel | null = null;
    let cancelled = false;

    async function acquireLock() {
      if (typeof window !== 'undefined' && 'wakeLock' in navigator && isRunning && !isPaused) {
        try {
          const acquired = await navigator.wakeLock.request('screen');
          if (cancelled) await acquired.release();
          else wakeLock = acquired;
        } catch {
          // Wake lock unavailable or denied
        }
      }
    }

    void acquireLock();

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && isRunning && !isPaused) {
        void acquireLock();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (wakeLock) {
        wakeLock.release().catch(() => {});
      }
    };
  }, [isRunning, isPaused]);

  // Record live GPS path and distance whenever a new location arrives
  useEffect(() => {
    if (location && isRunning && !isPaused && activeRunId) {
      const filtered = gpsSmootherRef.current.processFix(
        {
          latitude: location.latitude,
          longitude: location.longitude,
          accuracy: location.accuracy,
          speed: estimatedSpeedKmh !== null ? estimatedSpeedKmh / 3.6 : null,
          timestamp: Date.now(),
        },
        activityTypeRef.current,
      );

      if (!filtered.accepted) {
        return;
      }

      const currentPos: [number, number] = [filtered.latitude, filtered.longitude];

      const locationPayload = {
        latitude: currentPos[0],
        longitude: currentPos[1],
        accuracy: location.accuracy,
        speed: Math.max(0, filtered.speedKmh || estimatedSpeedKmh || 0),
        activityType: activityTypeRef.current,
        runId: activeRunId,
      };

      const sendViaRest = () => {
        runService.sendLocation(locationPayload)
          .then((data) => {
            const incoming: string[] =
              data?.captureResult?.gridIds && data.captureResult.gridIds.length > 0
                ? data.captureResult.gridIds
                : data?.captureResult?.captured && data.captureResult.gridId
                  ? [data.captureResult.gridId]
                  : [];
            if (incoming.length > 0) {
              setCapturedTerritories((prev) => Array.from(new Set([...prev, ...incoming])));
            }
          })
          .catch(console.error);
      };

      const sendUpdate = () => {
        if (socket && isConnected) {
          socket.timeout(4000).emit(
            'LOCATION_UPDATED',
            locationPayload,
            (err: unknown, ack?: { ok?: boolean }) => {
              if (err || !ack?.ok) {
                sendViaRest();
              }
            },
          );
        } else {
          sendViaRest();
        }
      };

      setRoutePath((prev) => [...prev, currentPos]);
      if (filtered.distanceKmDelta > 0) {
        setDistance((prev) => prev + filtered.distanceKmDelta);
      }
      sendUpdate();
    }
  }, [location, estimatedSpeedKmh, isRunning, isPaused, activeRunId, socket, isConnected]);

  const handleStartRun = async () => {
    try {
      setIsProcessing(true);
      setStartError(null);

      // Unlock audio, TTS voice, and notification permissions inside direct tap gesture
      unlockWorkoutAlerts();

      // Verify / wake GPS directly inside the Start Workout tap gesture without hard-blocking on approximate fixes
      if (permissionState !== 'granted') {
        const granted = await requestPermission();
        if (!granted) {
          setStartError('Location permission is needed to record your route. Please allow location access.');
          return;
        }
      } else {
        void requestPermission();
      }

      if (isApproximate) {
        setApproxToastDismissed(false);
      }

      const run = await runService.startRun();
      setActiveRunId(run.id);
      runStartEpochRef.current = Date.now();
      pauseStartedAtRef.current = null;
      pausedDurationMsRef.current = 0;
      lastAnnouncedKmRef.current = 0;
      lastAnnouncedHourRef.current = 0;
      setMilestoneBanner(null);
      setIsRunning(true);
      setIsPaused(false);
      setDistance(0);
      setDurationSeconds(0);
      setRoutePath([]);
      gpsSmootherRef.current.reset();
      stopInProgressRef.current = false;
      setStopError(null);
      
      if (socket) {
        socket.emit('RUN_STARTED', { runId: run.id });
      }
    } catch (err: unknown) {
      console.error('Failed to start run:', err);
      const msg = getApiErrorMessage(err, 'Failed to start workout. Please check your connection.');
      setStartError(msg);
    } finally {
      setIsProcessing(false);
    }
  };

  const handlePauseToggle = () => {
    setIsPaused((prev) => {
      const nextPaused = !prev;
      if (nextPaused) {
        pauseStartedAtRef.current = Date.now();
      } else if (pauseStartedAtRef.current !== null) {
        pausedDurationMsRef.current += Date.now() - pauseStartedAtRef.current;
        pauseStartedAtRef.current = null;
      }
      return nextPaused;
    });
  };

  const handleStopRun = useCallback(async () => {
    if (!activeRunId || stopInProgressRef.current) return;
    stopInProgressRef.current = true;
    setStopError(null);
    const finishedRunId = activeRunId;
    try {
      setIsProcessing(true);
      setIsRunning(false);
      setIsPaused(false);
      gpsSmootherRef.current.reset();
      
      if (socket) {
        socket.emit('RUN_ENDED', { runId: activeRunId });
      }
      
      const endResult = await runService.endRun(activeRunId, activityTypeRef.current);
      setActiveRunId(null);

      try {
        sessionStorage.setItem(
          `stepclaim_run_reward:${finishedRunId}`,
          JSON.stringify({
            xpGained: endResult.xpGained,
            distanceXpGained: endResult.distanceXpGained ?? 0,
            captureXpGained: endResult.captureXpGained ?? 0,
            reclaimedCount: endResult.reclaimedCount ?? 0,
            leveledUp: endResult.leveledUp,
            previousLevel: endResult.previousLevel,
            newLevel: endResult.newLevel,
            streakMilestone: endResult.streakMilestone,
            capturedCount: endResult.capturedTerritories?.length ?? 0,
            unlockedBadges: endResult.unlockedBadges ?? [],
          }),
        );
      } catch {
        // Ignore storage quota or private-mode restrictions
      }
      
      // Refetch user stats (distance, territories) to update dashboard seamlessly
      try {
        const meRes = await authService.getMe();
        if (meRes.success && meRes.data) {
          setUser(meRes.data.user);
        }
      } catch (err) {
        console.error('Run saved, but user stats could not be refreshed:', err);
      }
      
      // Redirect immediately to the recorded path visualizer /run/[id] page
      router.push(`/run/${finishedRunId}`);
    } catch (err) {
      console.error('Failed to end run:', err);
      setStopError('Could not save this workout. Check your connection and retry finishing.');
    } finally {
      setIsProcessing(false);
      stopInProgressRef.current = false;
    }
  }, [activeRunId, socket, setUser, router]);

  // Telemetry Calculations
  const formatTimer = (totalSecs: number) => {
    const hrs = Math.floor(totalSecs / 3600);
    const mins = Math.floor((totalSecs % 3600) / 60);
    const secs = totalSecs % 60;
    if (hrs > 0) {
      return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // Current Pace (min/km)
  const getPaceString = () => {
    if (distance <= 0.01 || durationSeconds <= 0) return `--'--"` ;
    const paceDecimal = (durationSeconds / 60) / distance;
    if (paceDecimal > 60) return `--'--"`; // capped
    const paceMins = Math.floor(paceDecimal);
    const paceSecs = Math.round((paceDecimal - paceMins) * 60);
    return `${paceMins}'${paceSecs.toString().padStart(2, '0')}"`;
  };

  // Current Speed (km/h)
  const currentSpeed = estimatedSpeedKmh !== null
    ? estimatedSpeedKmh.toFixed(1)
    : (distance > 0 && durationSeconds > 0 ? ((distance / durationSeconds) * 3600).toFixed(1) : '0.0');

  const getSignalBadgeColor = () => {
    switch (signalQuality) {
      case 'EXCELLENT': return 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30';
      case 'GOOD': return 'bg-green-500/20 text-green-400 border-green-500/30';
      case 'FAIR': return 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30';
      default: return 'bg-red-500/20 text-red-400 border-red-500/30';
    }
  };

  const userHeight = user?.height || 175;
  const userWeight = user?.weight || 70;
  const liveSteps = calculateSteps(distance, userHeight, activityType);
  const liveCalories = calculateCalories(distance, userWeight, activityType);
  const strideLengthMeters = calculateStepLength(userHeight, activityType);

  return (
    <div className="flex flex-col min-h-full w-full relative md:h-full p-2 sm:p-3 md:p-4 gap-2 md:gap-3">
      {/* Top Status & Quick Controls Bar (sits cleanly above map with zero overlap against zoom buttons or map tiles) */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-0.5">
        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
          {gpsLoading ? (
            <button
              type="button"
              onClick={() => void requestPermission()}
              className="text-[11px] font-semibold text-[var(--color-primary)] animate-pulse border border-[var(--color-primary)]/40 bg-black/80 backdrop-blur-md px-2.5 py-1 rounded-full shadow-sm cursor-pointer"
            >
              Acquiring GPS…
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void requestPermission()}
              title="Tap to refresh GPS lock"
              className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border backdrop-blur-md shadow-sm cursor-pointer truncate max-w-full sm:max-w-none ${getSignalBadgeColor()}`}
            >
              GPS {signalQuality}{location ? ` (±${Math.round(location.accuracy)}m • #${fixCount})` : ''}
            </button>
          )}

          {isConnected && (
            <span className="text-[11px] font-semibold text-emerald-400 border border-emerald-500/30 bg-black/80 backdrop-blur-md px-2 py-1 rounded-full flex items-center gap-1 shadow-sm shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
              Live
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Voice & Vibration Milestone Alerts toggle */}
          <button
            onClick={() => setVoiceEnabled((prev) => !prev)}
            className={`flex items-center gap-1 text-[11px] font-semibold border backdrop-blur-md px-2.5 py-1 rounded-full shadow-sm transition-colors cursor-pointer ${
              voiceEnabled
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/35'
                : 'bg-black/80 text-gray-400 border-white/15'
            }`}
            title={voiceEnabled ? '1 km / 1 hr Voice & Vibration Alerts On' : 'Voice Alerts Muted (Vibration still active)'}
            aria-label={voiceEnabled ? 'Mute voice alerts' : 'Enable voice alerts'}
          >
            {voiceEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          </button>

          {/* Body Profile / Stride pill */}
          <button
            onClick={() => setIsBodyModalOpen(true)}
            className="flex items-center gap-1.5 text-[11px] font-semibold bg-black/80 hover:bg-black/95 text-gray-200 border border-white/15 backdrop-blur-md px-2.5 py-1 rounded-full shadow-sm transition-colors cursor-pointer"
            title="Click to customize height & weight for stride calibration"
          >
            <Footprints className="w-3.5 h-3.5 text-amber-400" />
            <span>{Math.round(strideLengthMeters * 100)}cm</span>
            <Settings2 className="w-3 h-3 text-gray-400 ml-0.5" />
          </button>
        </div>
      </div>

      {/* Map Container (explicit inset-0 wrapper guarantees concrete pixel height for Leaflet on mobile & desktop) */}
      <div className="flex-1 w-full min-h-[clamp(210px,40dvh,380px)] relative rounded-2xl overflow-hidden shadow-2xl border border-[var(--color-border)] bg-[#0a0d0f]">
        <div className="absolute inset-0 z-0">
          <DynamicMap 
            center={mapCenter} 
            interactive={true} 
            routePath={routePath} 
            username={user?.username} 
            currentUserId={user?.id}
            capturedTerritories={capturedTerritories}
            mapTerritories={mapTerritories}
            bountyTerritories={[
              ...bounties.map((b) => ({
                gridId: b.gridId,
                sectorName: b.sectorName,
                stolenBy: b.stolenBy?.username,
              })),
              ...(reclaimGridId && !bounties.some((b) => b.gridId === reclaimGridId)
                ? [{ gridId: reclaimGridId, sectorName: 'Target Hex' }]
                : []),
            ]}
            trackColor="#2dd4bf"
            accuracy={location?.accuracy}
          />
        </div>

        {/* Non-blocking Approximate Location Toast */}
        {permissionState === 'granted' && isApproximate && location && !approxToastDismissed && (
          <div
            role="status"
            className="fixed top-4 right-4 left-4 md:left-auto z-[1200] max-w-sm rounded-2xl border border-amber-500/45 bg-[#1b1407]/95 p-3.5 text-xs text-amber-100 shadow-2xl backdrop-blur-md"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="font-bold text-amber-300">
                  Approximate Location (±{Math.round(location.accuracy)}m)
                </p>
                <p className="text-[11px] text-amber-100/85 leading-relaxed">
                  For accurate steps and territory claims, enable <span className="font-semibold text-white">Precise Location</span> (≤ {PRECISE_GPS_MAX_ACCURACY_M}m) in your browser site settings.
                </p>
                <div className="flex items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => void requestPermission()}
                    className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 border border-amber-400/40 px-2.5 py-1 text-[10px] font-bold text-amber-200 hover:bg-amber-500/30"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Recheck GPS
                  </button>
                  <button
                    type="button"
                    onClick={() => setApproxToastDismissed(true)}
                    className="text-[10px] text-gray-400 hover:text-white"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setApproxToastDismissed(true)}
                aria-label="Dismiss approximate location notice"
                className="p-0.5 text-gray-400 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Floating Alerts Overlay (rendered AFTER map at z-[1100] so it sits cleanly above Leaflet controls) */}
        {(permissionState === 'prompt' || permissionState === 'denied' || milestoneBanner || stopError || error || reclaimGridId) && (
          <div className="absolute top-3 left-14 right-3 z-[1100] flex flex-col gap-1.5 pointer-events-none items-center">
            {reclaimGridId && (
              <div className="pointer-events-auto max-w-sm w-full flex items-center justify-between gap-2 rounded-xl border border-amber-500/50 bg-[#1a1107]/95 px-3 py-2 text-xs font-bold text-amber-200 shadow-2xl backdrop-blur">
                <span>
                  2x XP Reclaim Target{' '}
                  {bounties.find((b) => b.gridId === reclaimGridId)?.sectorName
                    ? `• ${bounties.find((b) => b.gridId === reclaimGridId)?.sectorName}`
                    : ''}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setFocusTargetHex((prev) => !prev)}
                    className="rounded-full bg-amber-500/20 border border-amber-400/40 px-2 py-0.5 text-[10px] text-amber-300 hover:bg-amber-500/30"
                  >
                    {focusTargetHex ? 'My GPS' : 'View Hex'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReclaimGridId(null);
                      setFocusTargetHex(false);
                    }}
                    className="text-[10px] text-gray-400 hover:text-white"
                  >
                    ✕
                  </button>
                </div>
              </div>
            )}
            {(permissionState === 'prompt' || permissionState === 'denied') && (
              <LocationPermissionPrompt
                inlineMode
                permissionState={permissionState}
                onRequestPermission={requestPermission}
              />
            )}
            {milestoneBanner && (
              <div
                role="status"
                className="pointer-events-auto max-w-sm w-full rounded-xl border border-emerald-400/50 bg-emerald-950/95 px-3 py-2 text-xs font-bold text-emerald-100 shadow-2xl backdrop-blur text-center"
              >
                {milestoneBanner}
              </div>
            )}
            {stopError && (
              <div role="alert" className="pointer-events-auto max-w-sm w-full rounded-xl border border-red-500/40 bg-black/90 px-3 py-2 text-xs text-red-300 backdrop-blur">
                {stopError}
              </div>
            )}
            {error && (
              <div className="pointer-events-auto max-w-sm w-full text-xs text-red-400 bg-black/90 p-2 rounded-xl border border-red-500/30 backdrop-blur">
                {error}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Telemetry Dashboard & Run Controls */}
      <Card className="glass-panel shrink-0 p-3 md:p-4 shadow-2xl border-white/10 rounded-2xl">
        <CardContent className="p-0 flex flex-col gap-3">
          {/* Top Activity Selector & Status Bar */}
          <div className="flex flex-wrap items-center gap-2 justify-between border-b border-white/10 pb-2.5">
            {!isRunning && !activeRunId ? (
              <>
                <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">Mode</span>
                <div className="flex items-center gap-1 bg-black/40 p-0.5 rounded-lg border border-white/5">
                  {(['WALKING', 'RUNNING', 'CYCLING'] as ActivityType[]).map((type) => (
                    <button
                      key={type}
                      onClick={() => setActivityType(type)}
                      className={`min-h-11 px-2.5 py-1 text-xs font-bold rounded-md transition-all ${
                        activityType === type
                          ? 'bg-[var(--color-primary)] text-white shadow-sm'
                          : 'text-gray-400 hover:text-white'
                      }`}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <div className="flex items-center justify-between w-full">
                <span className="text-[11px] font-semibold text-emerald-400 flex items-center gap-1.5 bg-emerald-500/10 px-2.5 py-1 rounded-full border border-emerald-500/20">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  {isPaused ? 'Workout Paused' : 'Recording Path'}
                </span>

                <span className="text-[11px] font-semibold text-gray-300 bg-white/5 px-2.5 py-1 rounded-full border border-white/10">
                  {activityType}
                </span>
              </div>
            )}
          </div>

          {/* Primary Hero Metrics: Steps & Distance */}
          <div className="grid grid-cols-2 gap-2 text-center bg-black/30 p-2.5 rounded-xl border border-white/5">
            {/* Live Steps */}
            <div className="flex flex-col items-center justify-center border-r border-white/10 pr-2">
              <span className="text-[10px] md:text-xs font-semibold text-amber-400 flex items-center gap-1 uppercase tracking-wider">
                <Footprints className="w-3.5 h-3.5 text-amber-400" /> Footsteps
              </span>
              <span className="text-2xl md:text-3xl font-black tracking-tight text-white mt-0.5 font-mono">
                {liveSteps.toLocaleString('en-US')}
              </span>
              <span className="text-[9px] text-gray-400">
                ~{Math.round(strideLengthMeters * 100)}cm stride
              </span>
            </div>

            {/* Distance */}
            <div className="flex flex-col items-center justify-center pl-2">
              <span className="text-[10px] md:text-xs font-semibold text-[#2dd4bf] flex items-center gap-1 uppercase tracking-wider">
                <Navigation className="w-3.5 h-3.5 text-[#2dd4bf]" /> Distance
              </span>
              <span className="text-2xl md:text-3xl font-black tracking-tight text-[#2dd4bf] mt-0.5 font-mono">
                {distance.toFixed(2)} <span className="text-xs font-normal text-gray-400">km</span>
              </span>
              <span className="text-[9px] text-gray-400">
                {(distance * 1000).toFixed(0)} meters
              </span>
            </div>
          </div>

          {/* Secondary Telemetry: 4 balanced compact columns */}
          <div className="grid grid-cols-2 min-[380px]:grid-cols-4 gap-1.5 text-center py-0.5">
            {/* Timer */}
            <div className="flex flex-col items-center bg-white/[0.02] p-1.5 rounded-lg border border-white/5">
              <span className="text-[9px] md:text-[10px] font-medium text-gray-400 flex items-center gap-0.5 uppercase tracking-wider">
                <Timer className="w-2.5 h-2.5 text-sky-400" /> Time
              </span>
              <span className="text-sm md:text-base font-bold text-white mt-0.5 font-mono">
                {formatTimer(durationSeconds)}
              </span>
            </div>

            {/* Pace */}
            <div className="flex flex-col items-center bg-white/[0.02] p-1.5 rounded-lg border border-white/5">
              <span className="text-[9px] md:text-[10px] font-medium text-gray-400 flex items-center gap-0.5 uppercase tracking-wider">
                <Gauge className="w-2.5 h-2.5 text-emerald-400" /> Pace
              </span>
              <span className="text-sm md:text-base font-bold text-white mt-0.5 font-mono">
                {getPaceString()}
              </span>
            </div>

            {/* Live Speed */}
            <div className="flex flex-col items-center bg-white/[0.02] p-1.5 rounded-lg border border-white/5">
              <span className="text-[9px] md:text-[10px] font-medium text-gray-400 flex items-center gap-0.5 uppercase tracking-wider">
                <Flame className="w-2.5 h-2.5 text-amber-400" /> Speed
              </span>
              <span className="text-sm md:text-base font-bold text-white mt-0.5 font-mono">
                {currentSpeed} <span className="text-[9px] text-gray-400 font-normal">km/h</span>
              </span>
            </div>

            {/* Live Calories */}
            <div className="flex flex-col items-center bg-white/[0.02] p-1.5 rounded-lg border border-white/5">
              <span className="text-[9px] md:text-[10px] font-medium text-rose-400 flex items-center gap-0.5 uppercase tracking-wider">
                <Flame className="w-2.5 h-2.5 text-rose-400" /> Cal
              </span>
              <span className="text-sm md:text-base font-bold text-white mt-0.5 font-mono">
                {liveCalories} <span className="text-[9px] text-gray-400 font-normal">kcal</span>
              </span>
            </div>
          </div>

          {/* Start Error Feedback */}
          {startError && (
            <div className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 px-3 py-1.5 rounded-lg text-center font-medium">
              ⚠️ {startError}
            </div>
          )}

          {/* Action Buttons (Touch-friendly, full width, no mobile overlap) */}
          <div className="pt-1">
            {!isRunning ? (
              activeRunId ? (
                <Button 
                  size="lg" 
                  variant="destructive" 
                  className="w-full h-11 rounded-xl shadow-lg font-bold text-sm" 
                  onClick={handleStopRun} 
                  disabled={isProcessing}
                >
                  <Square className="h-4 w-4 mr-2 fill-current" />
                  {isProcessing ? 'Saving Workout…' : 'Retry Finish'}
                </Button>
              ) : (
                <Button 
                  size="lg" 
                  className="w-full h-12 rounded-xl shadow-lg bg-[#2dd4bf] hover:bg-[#14b8a6] text-[#071011] font-black text-base transition-all"
                  onClick={handleStartRun} 
                  disabled={isProcessing}
                >
                  <Play className="h-5 w-5 mr-2 fill-current" />
                  {isProcessing ? 'Starting Tracker…' : 'Start Workout'}
                </Button>
              )
            ) : (
              <div className="grid grid-cols-2 gap-2.5 w-full">
                <Button 
                  size="lg" 
                  variant="outline" 
                  className="h-11 rounded-xl border-white/20 bg-white/5 hover:bg-white/10 font-bold text-sm" 
                  onClick={handlePauseToggle} 
                  disabled={isProcessing}
                >
                  {isPaused ? <Play className="h-4 w-4 mr-1.5 fill-current text-green-400" /> : <Pause className="h-4 w-4 mr-1.5 fill-current text-yellow-400" />}
                  {isPaused ? 'Resume' : 'Pause'}
                </Button>

                <Button 
                  size="lg" 
                  variant="destructive" 
                  className="h-11 rounded-xl shadow-lg font-bold bg-rose-600 hover:bg-rose-700 text-white text-sm" 
                  onClick={handleStopRun} 
                  disabled={isProcessing}
                >
                  <Square className="h-4 w-4 mr-1.5 fill-current" />
                  {isProcessing ? 'Saving…' : 'Finish'}
                </Button>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Body Profile Calibration Modal */}
      <BodyProfileModal 
        isOpen={isBodyModalOpen} 
        onClose={() => setIsBodyModalOpen(false)} 
      />
    </div>
  );
}
