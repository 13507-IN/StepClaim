'use client';

import { useState, useEffect, useRef, useCallback, useSyncExternalStore } from 'react';
import { calculateDistance } from '@/lib/utils';

export interface LocationData {
  latitude: number;
  longitude: number;
  accuracy: number;
  speed: number | null; // speed in km/h if available from device
  speedSource: 'device' | 'estimated' | null;
  timestamp: number;
}

export type SignalQuality = 'EXCELLENT' | 'GOOD' | 'FAIR' | 'POOR';
export type LocationPermissionState = 'unknown' | 'prompt' | 'granted' | 'denied' | 'unsupported';

/** Maximum accuracy radius (meters) considered true Precise GPS rather than Approximate/Cell mode */
export const PRECISE_GPS_MAX_ACCURACY_M = 65;

export function useGPS(active: boolean = true) {
  const [location, setLocation] = useState<LocationData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [signalQuality, setSignalQuality] = useState<SignalQuality>('POOR');
  const [permissionState, setPermissionState] = useState<LocationPermissionState>('unknown');
  const [watchGeneration, setWatchGeneration] = useState(0);
  const [lastFixAt, setLastFixAt] = useState<number | null>(null);
  const [fixCount, setFixCount] = useState(0);

  const lastFixAtRef = useRef<number>(0);
  const lastWatchFixAtRef = useRef<number>(0);
  const watchStartedAtRef = useRef<number>(0);
  const lastWatchRestartAtRef = useRef<number>(0);
  const lastHighAccFixAtRef = useRef<number>(0);
  const pollInFlightRef = useRef<boolean>(false);
  const permissionStateRef = useRef<LocationPermissionState>('unknown');

  const previousAccuratePositionRef = useRef<{
    latitude: number;
    longitude: number;
    accuracy: number;
    timestamp: number;
  } | null>(null);
  const geolocationAvailable = useSyncExternalStore(
    () => () => undefined,
    () => 'geolocation' in navigator,
    () => true,
  );

  useEffect(() => {
    permissionStateRef.current = permissionState;
  }, [permissionState]);

  // Query browser geolocation permission status upfront so UI can prompt before starting
  useEffect(() => {
    if (typeof window === 'undefined' || !geolocationAvailable) {
      return;
    }

    let statusObj: PermissionStatus | null = null;
    let cancelled = false;

    if ('permissions' in navigator && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((status) => {
          if (cancelled) return;
          statusObj = status;
          setPermissionState(status.state as LocationPermissionState);
          status.onchange = () => {
            if (!cancelled) {
              const nextState = status.state as LocationPermissionState;
              setPermissionState(nextState);
              if (nextState === 'granted') {
                setError(null);
                setWatchGeneration((g) => g + 1);
              }
            }
          };
        })
        .catch(() => {
          // Safari/older browsers/WebViews may reject querying 'geolocation';
          // treat as 'prompt' so UI shows the interactive Allow Location prompt.
          if (!cancelled) {
            setPermissionState((prev) => (prev === 'unknown' ? 'prompt' : prev));
          }
        });
    }

    return () => {
      cancelled = true;
      if (statusObj) {
        statusObj.onchange = null;
      }
    };
  }, [geolocationAvailable]);

  const applyPosition = useCallback((position: GeolocationPosition, isWatch: boolean) => {
    const accuracy = position.coords.accuracy;
    const now = Date.now();

    // Never let a delayed coarse/approximate reading overwrite a recent precise GPS lock
    if (accuracy > PRECISE_GPS_MAX_ACCURACY_M && now - lastHighAccFixAtRef.current < 15_000) {
      return;
    }

    if (accuracy <= PRECISE_GPS_MAX_ACCURACY_M) {
      lastHighAccFixAtRef.current = now;
    }
    lastFixAtRef.current = now;
    if (isWatch) {
      lastWatchFixAtRef.current = now;
    }

    setPermissionState('granted');
    setLastFixAt(now);
    setFixCount((c) => c + 1);

    // Signal Quality assessment (strict Precise GPS calibration)
    let quality: SignalQuality = 'POOR';
    if (accuracy <= 15) quality = 'EXCELLENT';
    else if (accuracy <= 35) quality = 'GOOD';
    else if (accuracy <= PRECISE_GPS_MAX_ACCURACY_M) quality = 'FAIR';
    setSignalQuality(quality);

    // Convert speed m/s to km/h when provided by device hardware.
    const rawSpeed = position.coords.speed;
    let speedKmH =
      rawSpeed !== null && Number.isFinite(rawSpeed) && rawSpeed >= 0
        ? rawSpeed * 3.6
        : null;
    let speedSource: 'device' | 'estimated' | null = speedKmH !== null ? 'device' : null;

    if (accuracy > 120) {
      previousAccuratePositionRef.current = null;
    } else {
      const previous = previousAccuratePositionRef.current;
      const elapsedSeconds = previous
        ? (position.timestamp - previous.timestamp) / 1000
        : 0;
      if (
        speedKmH === null &&
        previous &&
        accuracy <= 65 &&
        previous.accuracy <= 65 &&
        elapsedSeconds >= 3 &&
        elapsedSeconds <= 15
      ) {
        const distanceKm = calculateDistance(
          previous.latitude,
          previous.longitude,
          position.coords.latitude,
          position.coords.longitude,
        );
        // Require movement to exceed the combined uncertainty radius before estimating speed.
        const minimumReliableDistanceKm =
          (accuracy + previous.accuracy) / 1000;
        if (distanceKm >= minimumReliableDistanceKm) {
          const estimatedSpeed = (distanceKm / elapsedSeconds) * 3600;
          // Ignore single-ping derived spikes > 55 km/h so GPS drift doesn't trigger vehicle false alarms
          if (Number.isFinite(estimatedSpeed) && estimatedSpeed <= 55) {
            speedKmH = estimatedSpeed;
            speedSource = 'estimated';
          }
        }
      }

      previousAccuratePositionRef.current = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy,
        timestamp: position.timestamp,
      };
    }

    setLocation({
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
      accuracy,
      speed: speedKmH,
      speedSource,
      timestamp: position.timestamp,
    });

    setError(null);
  }, []);

  const handlePosition = useCallback((position: GeolocationPosition) => {
    applyPosition(position, false);
  }, [applyPosition]);

  const handleWatchPosition = useCallback((position: GeolocationPosition) => {
    applyPosition(position, true);
  }, [applyPosition]);

  const maybeRestartWatcher = useCallback(() => {
    const now = Date.now();
    if (now - lastWatchRestartAtRef.current >= 10_000) {
      lastWatchRestartAtRef.current = now;
      setWatchGeneration((g) => g + 1);
    }
  }, []);

  const handleGeoError = useCallback((err: GeolocationPositionError) => {
    switch (err.code) {
      case err.PERMISSION_DENIED:
        setPermissionState('denied');
        setError('Location permission denied. Please enable Precise Location in your browser settings.');
        break;
      case err.POSITION_UNAVAILABLE:
        setLocation((prev) => {
          if (!prev) setError('Location information is unavailable. Check your device GPS.');
          return prev;
        });
        maybeRestartWatcher();
        break;
      case err.TIMEOUT:
        setLocation((prev) => {
          if (!prev) setError('Waiting for GPS satellite fix. Please move outdoors with clear sky view.');
          return prev;
        });
        // Mobile Chrome often stops firing watchPosition after a TIMEOUT; restart it cleanly
        maybeRestartWatcher();
        break;
      default:
        setError('An unknown GPS error occurred.');
        break;
    }
  }, [maybeRestartWatcher]);

  // Explicit user-triggered permission request (works reliably on iOS Safari & Android Chrome)
  const requestPermission = useCallback((): Promise<boolean> => {
    if (typeof window === 'undefined' || !geolocationAvailable) {
      return Promise.resolve(false);
    }

    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          handlePosition(pos);
          lastWatchRestartAtRef.current = Date.now();
          setWatchGeneration((g) => g + 1);
          resolve(true);
        },
        (err) => {
          if (err.code === err.PERMISSION_DENIED) {
            handleGeoError(err);
            resolve(false);
          } else {
            // Permission granted, high-accuracy timed out; try fused/approximate fix and keep watcher running
            setPermissionState('granted');
            lastWatchRestartAtRef.current = Date.now();
            setWatchGeneration((g) => g + 1);
            navigator.geolocation.getCurrentPosition(
              (coarsePos) => applyPosition(coarsePos, false),
              () => {},
              { enableHighAccuracy: false, timeout: 6000, maximumAge: 5000 }
            );
            resolve(true);
          }
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
      );
    });
  }, [geolocationAvailable, handlePosition, handleGeoError, applyPosition]);

  useEffect(() => {
    if (!active || !geolocationAvailable) return;

    const pollOnceWithFallback = () => {
      if (pollInFlightRef.current || permissionStateRef.current === 'denied') return;
      pollInFlightRef.current = true;
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          pollInFlightRef.current = false;
          handlePosition(pos);
        },
        (err) => {
          if (err.code === err.PERMISSION_DENIED) {
            pollInFlightRef.current = false;
            handleGeoError(err);
            return;
          }
          // High-accuracy GPS timed out; fall back to fused/network location so tracking isn't blocked
          navigator.geolocation.getCurrentPosition(
            (coarsePos) => {
              pollInFlightRef.current = false;
              applyPosition(coarsePos, false);
            },
            () => {
              pollInFlightRef.current = false;
            },
            { enableHighAccuracy: false, timeout: 5000, maximumAge: 1500 }
          );
        },
        { enableHighAccuracy: true, timeout: 6000, maximumAge: 0 }
      );
    };

    // Immediately grab initial fix
    watchStartedAtRef.current = Date.now();
    pollOnceWithFallback();

    // Primary continuous GPS stream
    const watchId = navigator.geolocation.watchPosition(
      handleWatchPosition,
      handleGeoError,
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 1000,
      }
    );

    // Active GPS Heartbeat Watchdog:
    // On mobile Android/iOS browsers, watchPosition often emits once and stalls.
    // Every 3s, if watchPosition hasn't delivered a fresh fix recently, actively pull a fresh fix.
    const heartbeat = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      if (permissionStateRef.current === 'denied') return;
      const now = Date.now();
      if (now - lastFixAtRef.current >= 2800) {
        pollOnceWithFallback();
      }
      const lastWatchRef = lastWatchFixAtRef.current || watchStartedAtRef.current;
      if (now - lastWatchRef >= 18000) {
        maybeRestartWatcher();
      }
    }, 3000);

    // Refresh position immediately when user unlocks or returns to browser tab
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        pollOnceWithFallback();
        maybeRestartWatcher();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      pollInFlightRef.current = false;
      clearInterval(heartbeat);
      navigator.geolocation.clearWatch(watchId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [
    active,
    geolocationAvailable,
    watchGeneration,
    handlePosition,
    handleWatchPosition,
    handleGeoError,
    applyPosition,
    maybeRestartWatcher,
  ]);

  const isApproximate = location !== null && location.accuracy > PRECISE_GPS_MAX_ACCURACY_M;
  const isPreciseReady =
    permissionState === 'granted' &&
    location !== null &&
    location.accuracy <= PRECISE_GPS_MAX_ACCURACY_M;

  return {
    location,
    error: error ?? (
      active && !geolocationAvailable
        ? 'Geolocation is not supported by your browser.'
        : null
    ),
    loading: active && geolocationAvailable && !location && !error,
    signalQuality,
    permissionState: !geolocationAvailable ? 'unsupported' as const : permissionState === 'unknown' && typeof navigator !== 'undefined' && !navigator.permissions?.query ? 'prompt' as const : permissionState,
    isApproximate,
    isPreciseReady,
    requestPermission,
    lastFixAt,
    fixCount,
  };
}
