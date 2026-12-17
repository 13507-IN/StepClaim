'use client';

import { useEffect } from 'react';

/**
 * Registers the StepClaim service worker in production builds so the app
 * supports offline fallback, fast asset caching, and PWA installability.
 */
export function PwaRegister() {
  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      !('serviceWorker' in navigator) ||
      process.env.NODE_ENV !== 'production'
    ) {
      return;
    }

    const register = async () => {
      try {
        await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      } catch (err) {
        console.warn('Service worker registration failed:', err);
      }
    };

    void register();
  }, []);

  return null;
}
