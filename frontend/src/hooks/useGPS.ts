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

export function useGPS(active: boolean = true) {
  const [location, setLocation] = useState<LocationData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [signalQuality, setSignalQuality] = useState<SignalQuality>('POOR');
  const [permissionState, setPermissionState] = useState<LocationPermissionState>('unknown');
  const [watchGeneration, setWatchGeneration] = useState(0);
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

  // Query browser geolocation permission status upfront so UI can prompt before starting
  useEffect(() => {
    if (typeof window === 'undefined' || !geolocationAvailable) {
      setPermissionState('unsupported');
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
          // Safari/older browsers may not support querying 'geolocation'
        });
    }

    return () => {
      cancelled = true;
      if (statusObj) {
        statusObj.onchange = null;
      }
    };
  }, [geolocationAvailable]);

  const handlePosition = useCallback((position: GeolocationPosition) => {
    const accuracy = position.coords.accuracy;
    setPermissionState('granted');

    // Signal Quality assessment (calibrated for real-world smartphone GPS)
    let quality: SignalQuality = 'POOR';
    if (accuracy <= 15) quality = 'EXCELLENT';
    else if (accuracy <= 35) quality = 'GOOD';
    else if (accuracy <= 100) quality = 'FAIR';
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

  const handleGeoError = useCallback((err: GeolocationPositionError) => {
    switch (err.code) {
      case err.PERMISSION_DENIED:
        setPermissionState('denied');
        setError('Location permission denied. Please enable Precise Location in your browser settings.');
        break;
      case err.POSITION_UNAVAILABLE:
        setError('Location information is unavailable. Check your device GPS.');
        break;
      case err.TIMEOUT:
        setLocation((prev) => {
          if (!prev) setError('Waiting for GPS satellite fix. Please move outdoors with clear sky view.');
          return prev;
        });
        break;
      default:
        setError('An unknown GPS error occurred.');
        break;
    }
  }, []);

  // Explicit user-triggered permission request (works reliably on iOS Safari & Android Chrome)
  const requestPermission = useCallback((): Promise<boolean> => {
    if (typeof window === 'undefined' || !geolocationAvailable) {
      return Promise.resolve(false);
    }

    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          handlePosition(pos);
          setWatchGeneration((g) => g + 1);
          resolve(true);
        },
        (err) => {
          if (err.code === err.PERMISSION_DENIED) {
            handleGeoError(err);
            resolve(false);
          } else {
            // Permission was granted, even if high-accuracy timed out
            setPermissionState('granted');
            setWatchGeneration((g) => g + 1);
            resolve(true);
          }
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
      );
    });
  }, [geolocationAvailable, handlePosition, handleGeoError]);

  useEffect(() => {
    if (!active || !geolocationAvailable) return;

    // Immediately request a quick initial fix so the map centers fast,
    // falling back to coarse network location only if no fix exists yet.
    navigator.geolocation.getCurrentPosition(
      handlePosition,
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          handleGeoError(err);
          return;
        }
        navigator.geolocation.getCurrentPosition(
          (coarsePos) => {
            setPermissionState('granted');
            setLocation((prev) => prev ?? {
              latitude: coarsePos.coords.latitude,
              longitude: coarsePos.coords.longitude,
              accuracy: coarsePos.coords.accuracy,
              speed:
                coarsePos.coords.speed !== null && Number.isFinite(coarsePos.coords.speed) && coarsePos.coords.speed >= 0
                  ? coarsePos.coords.speed * 3.6
                  : null,
              speedSource: coarsePos.coords.speed !== null && coarsePos.coords.speed >= 0 ? 'device' : null,
              timestamp: coarsePos.timestamp,
            });
          },
          () => {},
          { enableHighAccuracy: false, timeout: 10000, maximumAge: 30000 }
        );
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 5000 }
    );

    const watchId = navigator.geolocation.watchPosition(
      handlePosition,
      handleGeoError,
      {
        enableHighAccuracy: true,
        timeout: 27000,
        maximumAge: 2000,
      }
    );

    // Refresh position immediately when user unlocks or returns to browser tab
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        navigator.geolocation.getCurrentPosition(
          handlePosition,
          () => {},
          { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
        );
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      navigator.geolocation.clearWatch(watchId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [active, geolocationAvailable, watchGeneration, handlePosition, handleGeoError]);

  return {
    location,
    error: error ?? (
      active && !geolocationAvailable
        ? 'Geolocation is not supported by your browser.'
        : null
    ),
    loading: active && geolocationAvailable && !location && !error,
    signalQuality,
    permissionState,
    requestPermission,
  };
}
