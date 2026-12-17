'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { MapPin, ShieldCheck, AlertTriangle, RefreshCw, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { LocationPermissionState } from '@/hooks/useGPS';

const DISMISS_SESSION_KEY = 'stepclaim_location_prompt_dismissed';

interface LocationPermissionPromptProps {
  /** Optional externally managed permission state (e.g. from useGPS on /run). */
  permissionState?: LocationPermissionState;
  /** Optional explicit request handler from useGPS. */
  onRequestPermission?: () => Promise<boolean>;
  /** When true, always render inline/banner on the tracker page if not granted. */
  inlineMode?: boolean;
}

export function LocationPermissionPrompt({
  permissionState: externalState,
  onRequestPermission,
  inlineMode = false,
}: LocationPermissionPromptProps) {
  const [internalState, setInternalState] = useState<LocationPermissionState>('unknown');
  const [dismissed, setDismissed] = useState(true);
  const [requesting, setRequesting] = useState(false);

  const effectiveState = externalState ?? internalState;

  const checkPermission = useCallback(() => {
    if (typeof window === 'undefined' || !('geolocation' in navigator)) {
      setInternalState('unsupported');
      return;
    }

    if ('permissions' in navigator && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((status) => {
          setInternalState(status.state as LocationPermissionState);
          status.onchange = () => {
            setInternalState(status.state as LocationPermissionState);
          };
        })
        .catch(() => {
          // Browsers like iOS Safari don't support permissions.query('geolocation');
          // treat as 'prompt' on first visit unless already dismissed.
          setInternalState('prompt');
        });
    } else {
      setInternalState('prompt');
    }
  }, []);

  useEffect(() => {
    if (!externalState) {
      checkPermission();
    }
    if (typeof window !== 'undefined') {
      const wasDismissed = sessionStorage.getItem(DISMISS_SESSION_KEY) === '1';
      setDismissed(wasDismissed);
    }
  }, [externalState, checkPermission]);

  const handleEnable = async () => {
    setRequesting(true);
    try {
      if (onRequestPermission) {
        const granted = await onRequestPermission();
        if (granted && typeof window !== 'undefined') {
          sessionStorage.setItem(DISMISS_SESSION_KEY, '1');
        }
      } else if ('geolocation' in navigator) {
        await new Promise<void>((resolve) => {
          navigator.geolocation.getCurrentPosition(
            () => {
              setInternalState('granted');
              if (typeof window !== 'undefined') {
                sessionStorage.setItem(DISMISS_SESSION_KEY, '1');
              }
              resolve();
            },
            (err) => {
              if (err.code === err.PERMISSION_DENIED) {
                setInternalState('denied');
              } else {
                // Permission granted; satellite fix simply timed out
                setInternalState('granted');
                if (typeof window !== 'undefined') {
                  sessionStorage.setItem(DISMISS_SESSION_KEY, '1');
                }
              }
              resolve();
            },
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
          );
        });
      }
    } finally {
      setRequesting(false);
    }
  };

  const handleDismiss = () => {
    setDismissed(true);
    if (typeof window !== 'undefined') {
      sessionStorage.setItem(DISMISS_SESSION_KEY, '1');
    }
  };

  if (effectiveState === 'granted' || effectiveState === 'unsupported' || effectiveState === 'unknown') {
    return null;
  }

  // Inline card for /run when location is blocked or awaiting permission
  if (inlineMode) {
    const isDenied = effectiveState === 'denied';
    return (
      <div className="pointer-events-auto max-w-sm w-full rounded-2xl border border-amber-500/40 bg-[#0f1416]/95 p-4 shadow-2xl backdrop-blur-md text-white flex flex-col gap-3">
        <div className="flex items-start gap-3">
          <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
            isDenied ? 'bg-red-500/15 text-red-400 border border-red-500/30' : 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
          }`}>
            {isDenied ? <AlertTriangle className="w-5 h-5" /> : <MapPin className="w-5 h-5" />}
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-sm font-bold tracking-tight">
              {isDenied ? 'Location Access Blocked' : 'Allow Location Access'}
            </h3>
            <p className="text-xs text-gray-300 mt-1 leading-relaxed">
              {isDenied
                ? 'Enable Precise Location (not Approximate) for this site in your browser settings (tap the lock/tune icon near the address bar), then tap Retry.'
                : 'StepClaim requires Precise GPS (not Approximate) to map your real walk, count accurate steps, and claim territories.'}
            </p>
          </div>
        </div>
        <Button
          onClick={handleEnable}
          disabled={requesting}
          className="w-full h-9 rounded-xl bg-[var(--color-primary)] hover:bg-[var(--color-primary)]/90 text-black font-bold text-xs flex items-center justify-center gap-1.5"
        >
          {requesting ? (
            <>
              <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Checking GPS…
            </>
          ) : isDenied ? (
            <>
              <RefreshCw className="w-3.5 h-3.5" /> Retry Location Permission
            </>
          ) : (
            <>
              <MapPin className="w-3.5 h-3.5" /> Allow Precise Location
            </>
          )}
        </Button>
      </div>
    );
  }

  // Upfront onboarding modal when entering the app
  if (dismissed) return null;

  const isDenied = effectiveState === 'denied';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <div
        className="w-full max-w-md rounded-2xl bg-[#0f1416] border border-white/10 p-5 md:p-6 shadow-2xl relative flex flex-col gap-4 text-white"
        role="dialog"
        aria-modal="true"
        aria-labelledby="location-permission-title"
      >
        <button
          onClick={handleDismiss}
          className="absolute top-4 right-4 p-1 rounded-full text-gray-400 hover:text-white hover:bg-white/10 transition-colors"
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 pr-8">
          <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border ${
            isDenied
              ? 'bg-red-500/15 border-red-500/30 text-red-400'
              : 'bg-[var(--color-primary)]/15 border-[var(--color-primary)]/30 text-[var(--color-primary)]'
          }`}>
            {isDenied ? <AlertTriangle className="w-5 h-5" /> : <MapPin className="w-5 h-5" />}
          </div>
          <div>
            <h2 id="location-permission-title" className="text-lg font-bold tracking-tight">
              {isDenied ? 'Location Permission Needed' : 'Enable Location Access'}
            </h2>
            <p className="text-xs text-gray-400">
              Required for outdoor walk, run, and territory tracking
            </p>
          </div>
        </div>

        <div className="bg-black/40 border border-white/5 rounded-xl p-3.5 space-y-2 text-xs text-gray-300 leading-relaxed">
          {isDenied ? (
            <p>
              Location access is currently blocked in your browser. Tap the{' '}
              <span className="font-semibold text-white">site settings / lock icon</span>{' '}
              in your address bar, turn on <span className="font-semibold text-white">Location (Precise)</span>,
              and tap <span className="font-semibold text-white">Retry</span> below.
            </p>
          ) : (
            <>
              <p className="flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>GPS is only recorded during workouts you explicitly start.</span>
              </p>
              <p className="text-gray-400 pl-6">
                Please select <span className="text-white font-semibold">Precise Location</span> (not Approximate). Approximate location is blocked from recording walks so steps and territories remain fair.
              </p>
            </>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <Button
            onClick={handleEnable}
            disabled={requesting}
            className="w-full h-11 rounded-xl bg-[var(--color-primary)] text-black font-bold hover:bg-[var(--color-primary)]/90 flex items-center justify-center gap-2"
          >
            <MapPin className="w-4 h-4" />
            {requesting
              ? 'Requesting Location…'
              : isDenied
                ? 'Retry Location Access'
                : 'Allow Location Access'}
          </Button>
          <button
            onClick={handleDismiss}
            className="text-xs text-gray-400 hover:text-gray-200 text-center py-1 transition-colors"
          >
            Not now
          </button>
        </div>
      </div>
    </div>
  );
}
