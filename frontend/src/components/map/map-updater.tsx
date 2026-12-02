'use client';

import { useEffect, useRef } from 'react';
import { useMap } from 'react-leaflet';

export function MapUpdater({
  center,
  fitBoundsPoints,
}: {
  center: [number, number];
  fitBoundsPoints?: [number, number][];
}) {
  const map = useMap();
  const lastCenterRef = useRef<[number, number] | null>(null);
  const fittedBoundsRef = useRef(false);
  const lat = center[0];
  const lng = center[1];

  useEffect(() => {
    if (fitBoundsPoints && fitBoundsPoints.length >= 2 && !fittedBoundsRef.current) {
      fittedBoundsRef.current = true;
      map.fitBounds(fitBoundsPoints, { padding: [32, 32], maxZoom: 16 });
      return;
    }

    if (fitBoundsPoints && fitBoundsPoints.length >= 2) {
      return;
    }

    const prev = lastCenterRef.current;
    if (prev && prev[0] === lat && prev[1] === lng) {
      return;
    }

    // Use flyTo only on initial acquisition or large jumps (> ~1km), panTo for live walking updates
    const isLargeJump =
      !prev ||
      Math.abs(prev[0] - lat) > 0.01 ||
      Math.abs(prev[1] - lng) > 0.01;

    lastCenterRef.current = [lat, lng];

    if (isLargeJump) {
      map.flyTo([lat, lng], map.getZoom(), { animate: true, duration: 0.8 });
    } else {
      map.panTo([lat, lng], { animate: true, duration: 0.5 });
    }
  }, [lat, lng, map, fitBoundsPoints]);

  return null;
}
