'use client';

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt: () => Promise<void>;
}

let deferredPromptCache: BeforeInstallPromptEvent | null = null;
const promptListeners = new Set<(event: BeforeInstallPromptEvent | null) => void>();

function setDeferredPromptGlobal(event: BeforeInstallPromptEvent | null) {
  deferredPromptCache = event;
  promptListeners.forEach((listener) => listener(event));
}

/**
 * Shared hook to track PWA installation status and trigger the native install prompt.
 */
export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(deferredPromptCache);
  const [isStandalone, setIsStandalone] = useState(false);
  const isIOS = useSyncExternalStore(
    () => () => undefined,
    () => /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as Window & { MSStream?: unknown }).MSStream,
    () => false,
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const checkStandalone = () => {
      const standaloneMedia = window.matchMedia?.('(display-mode: standalone)').matches ?? false;
      const iosStandalone = (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
      setIsStandalone(standaloneMedia || iosStandalone);
    };

    const frame = requestAnimationFrame(checkStandalone);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPromptGlobal(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setDeferredPromptGlobal(null);
      setIsStandalone(true);
    };

    promptListeners.add(setDeferredPrompt);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);

    const mediaQuery = window.matchMedia?.('(display-mode: standalone)');
    mediaQuery?.addEventListener?.('change', checkStandalone);

    return () => {
      cancelAnimationFrame(frame);
      promptListeners.delete(setDeferredPrompt);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
      mediaQuery?.removeEventListener?.('change', checkStandalone);
    };
  }, []);

  const promptInstall = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferredPromptCache) return 'unavailable';
    await deferredPromptCache.prompt();
    const { outcome } = await deferredPromptCache.userChoice;
    if (outcome === 'accepted') {
      setDeferredPromptGlobal(null);
    }
    return outcome;
  }, []);

  return {
    canInstall: Boolean(deferredPrompt) && !isStandalone,
    isStandalone,
    isIOS: isIOS && !isStandalone,
    promptInstall,
  };
}
