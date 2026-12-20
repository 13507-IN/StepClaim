'use client';

import { useEffect, useRef } from 'react';
import { useMap } from 'react-leaflet';

export function MapUpdater({
  center,
  fitBoundsPoints,
  followUser = true,
  onUserPan,
}: {
  center: [number, number];
  fitBoundsPoints?: [number, number][];
  followUser?: boolean;
  onUserPan?: () => void;
}) {
  const map = useMap();
  const lastCenterRef = useRef<[number, number] | null>(null);
  const wasFollowingRef = useRef(followUser);
  const fittedBoundsRef = useRef(false);
  const lat = center[0];
  const lng = center[1];

  // Ensure Leaflet always knows its exact container dimensions (prevents blank map on flex mobile layouts)
  useEffect(() => {
    const invalidate = () => {
      try {
        map.invalidateSize({ pan: false });
      } catch {
        // ignore if unmounted
      }
    };

    invalidate();
    const t1 = setTimeout(invalidate, 80);
    const t2 = setTimeout(invalidate, 300);

    const container = map.getContainer();
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && container) {
      ro = new ResizeObserver(() => {
        invalidate();
      });
      ro.observe(container);
    }
    window.addEventListener('resize', invalidate);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      ro?.disconnect();
      window.removeEventListener('resize', invalidate);
    };
  }, [map]);

  // Detect manual drag/zoom so auto-follow doesn't fight the user
  useEffect(() => {
    if (!onUserPan) return;
    const handleDragStart = () => onUserPan();
    map.on('dragstart', handleDragStart);
    return () => {
      map.off('dragstart', handleDragStart);
    };
  }, [map, onUserPan]);

  useEffect(() => {
    if (fitBoundsPoints && fitBoundsPoints.length >= 2 && !fittedBoundsRef.current) {
      fittedBoundsRef.current = true;
      map.fitBounds(fitBoundsPoints, { padding: [32, 32], maxZoom: 16 });
      return;
    }

    if (fitBoundsPoints && fitBoundsPoints.length >= 2) {
      return;
    }

    if (!followUser) {
      wasFollowingRef.current = false;
      return;
    }

    const justReEnabledFollow = !wasFollowingRef.current && followUser;
    wasFollowingRef.current = true;

    const prev = lastCenterRef.current;
    // Skip redundant sub-2m center updates so tile loading isn't interrupted
    if (
      !justReEnabledFollow &&
      prev &&
      Math.abs(prev[0] - lat) < 0.00002 &&
      Math.abs(prev[1] - lng) < 0.00002
    ) {
      return;
    }

    const isLargeJump =
      justReEnabledFollow ||
      !prev ||
      Math.abs(prev[0] - lat) > 0.008 ||
      Math.abs(prev[1] - lng) > 0.008;

    lastCenterRef.current = [lat, lng];

    if (isLargeJump) {
      map.setView([lat, lng], Math.max(map.getZoom() || 16, 16), { animate: false });
      map.invalidateSize({ pan: false });
    } else {
      map.panTo([lat, lng], { animate: true, duration: 0.35 });
    }
  }, [lat, lng, map, fitBoundsPoints, followUser]);

  return null;
}
