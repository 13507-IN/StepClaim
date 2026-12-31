'use client';

import Image from 'next/image';
import React, { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { usePWAInstall } from '@/hooks/usePWAInstall';

const DISMISS_KEY = 'stepclaim_pwa_install_dismissed_at';
const DISMISS_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function InstallPrompt({ inline = false }: { inline?: boolean }) {
  const { canInstall, isIOS, isStandalone, promptInstall } = usePWAInstall();
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const raw = localStorage.getItem(DISMISS_KEY);
      const timestamp = raw ? Number(raw) : NaN;
      setDismissed(Number.isFinite(timestamp) && Date.now() - timestamp < DISMISS_TTL_MS);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  const handleDismiss = () => {
    setDismissed(true);
    if (typeof window !== 'undefined') {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    }
  };

  if (isStandalone || dismissed || (!canInstall && !isIOS)) {
    return null;
  }

  if (inline) {
    return canInstall ? (
      <button type="button" className="site-button site-button-secondary" onClick={() => void promptInstall()}>
        <Download aria-hidden="true" /> Install app
      </button>
    ) : (
      <p>Tap <Share className="inline size-4" aria-label="Share" /> then Add to Home Screen to install StepClaim.</p>
    );
  }

  return (
    <div className="fixed bottom-20 left-3 right-3 z-40 mx-auto max-w-md md:bottom-5 md:left-auto md:right-5">
      <div className="flex items-center gap-3 rounded-xl border border-[#20282b] bg-[#101518]/95 p-3.5 shadow-2xl backdrop-blur-md">
        <Image
          width={40}
          height={40}
          src="/icon-192x192.png"
          alt="StepClaim"
          className="h-10 w-10 shrink-0 rounded-lg border border-white/10"
        />

        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-white">Install StepClaim App</p>
          {canInstall ? (
            <p className="text-xs text-[#a4b1b3]">
              Add to your home screen for fullscreen GPS tracking.
            </p>
          ) : (
            <p className="text-xs text-[#a4b1b3] flex items-center gap-1 flex-wrap">
              Tap <Share className="inline h-3.5 w-3.5 text-[var(--color-primary)]" /> then{' '}
              <span className="font-semibold text-white">Add to Home Screen</span>.
            </p>
          )}
        </div>

        {canInstall && (
          <Button
            size="sm"
            onClick={() => void promptInstall()}
            className="shrink-0 bg-[var(--color-primary)] text-[#071011] font-bold hover:opacity-90"
          >
            <Download className="h-3.5 w-3.5 mr-1" />
            Install
          </Button>
        )}

        <button
          onClick={handleDismiss}
          aria-label="Dismiss install prompt"
          className="shrink-0 p-1.5 text-[#949494] hover:text-white transition-colors"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
