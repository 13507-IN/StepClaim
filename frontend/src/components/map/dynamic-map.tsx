'use client';

import React, { useEffect } from 'react';
import dynamic from 'next/dynamic';
import 'leaflet/dist/leaflet.css';

// Dynamic import for React-Leaflet to avoid SSR issues
const MapContainer = dynamic(() => import('react-leaflet').then(mod => mod.MapContainer), { ssr: false });
const TileLayer = dynamic(() => import('react-leaflet').then(mod => mod.TileLayer), { ssr: false });
const Marker = dynamic(() => import('react-leaflet').then(mod => mod.Marker), { ssr: false });
const Circle = dynamic(() => import('react-leaflet').then(mod => mod.Circle), { ssr: false });
const CircleMarker = dynamic(() => import('react-leaflet').then(mod => mod.CircleMarker), { ssr: false });
const Polygon = dynamic(() => import('react-leaflet').then(mod => mod.Polygon), { ssr: false });
const Polyline = dynamic(() => import('react-leaflet').then(mod => mod.Polyline), { ssr: false });
const Tooltip = dynamic(() => import('react-leaflet').then(mod => mod.Tooltip), { ssr: false });
const MapUpdater = dynamic(
  () => import('./map-updater').then((mod) => mod.MapUpdater),
  { ssr: false },
);

import { cellToBoundary } from 'h3-js';
import { calculateDistance } from '@/lib/utils';

export interface BountyTerritory {
  gridId: string;
  sectorName?: string;
  stolenBy?: string;
}

interface DynamicMapProps {
  center: [number, number];
  interactive?: boolean;
  routePath?: [number, number][];
  username?: string;
  capturedTerritories?: string[];
  bountyTerritories?: BountyTerritory[];
  trackColor?: string;
  accuracy?: number;
  fitRouteBounds?: boolean;
}

export function DynamicMap({ 
  center, 
  interactive = true, 
  routePath = [], 
  username, 
  capturedTerritories = [],
  bountyTerritories = [],
  trackColor = '#2dd4bf', // StepClaim Electric Teal
  accuracy = 25,
  fitRouteBounds = false,
}: DynamicMapProps) {
  // Fix Leaflet icons issue in Next.js
  useEffect(() => {
    (async function init() {
      const L = await import('leaflet');
      const defaultIconPrototype = L.Icon.Default.prototype as unknown as {
        _getIconUrl?: () => string;
      };
      delete defaultIconPrototype._getIconUrl;
      L.Icon.Default.mergeOptions({
        iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
        iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
        shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
      });
    })();
  }, []);

  // Compute kilometer split markers along routePath (scaled cleanly for ultra-long routes)
  const splits: { position: [number, number]; km: number }[] = [];
  if (routePath.length > 1) {
    let totalRouteKm = 0;
    for (let i = 1; i < routePath.length; i++) {
      totalRouteKm += calculateDistance(
        routePath[i - 1][0],
        routePath[i - 1][1],
        routePath[i][0],
        routePath[i][1],
      );
    }
    const milestoneStepKm = Math.max(1, Math.ceil(totalRouteKm / 12));
    let accumulatedDist = 0;
    let nextMilestone = milestoneStepKm;
    for (let i = 1; i < routePath.length; i++) {
      const prev = routePath[i - 1];
      const curr = routePath[i];
      const dist = calculateDistance(prev[0], prev[1], curr[0], curr[1]);
      accumulatedDist += dist;

      if (accumulatedDist >= nextMilestone) {
        splits.push({ position: curr, km: Math.round(accumulatedDist) });
        while (nextMilestone <= accumulatedDist) {
          nextMilestone += milestoneStepKm;
        }
      }
    }
  }

  const startPoint = routePath.length > 0 ? routePath[0] : null;

  const rawKey = process.env.NEXT_PUBLIC_CARTO_API_KEY?.trim();
  const hasCartoKey = Boolean(rawKey && rawKey !== 'undefined' && rawKey !== 'null' && rawKey.length > 8);

  // If a valid CARTO API key is provided, use CARTO raster tiles; otherwise fall back to free OpenStreetMap with dark styling (no key required, no watermarks)
  const tileUrl = hasCartoKey
    ? `https://{s}.basemaps.cartocdn.com/rastertiles/dark_all/{z}/{x}/{y}.png?key=${rawKey}`
    : (process.env.NEXT_PUBLIC_MAP_TILE_URL || 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png');

  const tileAttribution = hasCartoKey
    ? '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
    : (process.env.NEXT_PUBLIC_MAP_ATTRIBUTION || '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors');

  const tileClassName = hasCartoKey ? '' : 'map-tiles-dark';

  return (
    <div className="w-full h-full relative rounded-xl overflow-hidden shadow-sm border border-[var(--color-border)]">
      <MapContainer 
        center={center} 
        zoom={16} 
        scrollWheelZoom={interactive}
        dragging={interactive}
        zoomControl={interactive}
        className="w-full h-full"
      >
        <MapUpdater center={center} fitBoundsPoints={fitRouteBounds ? routePath : undefined} />
        {/* Map Tile Layer - Free OpenStreetMap with Dark Theme filter or CARTO if API key configured */}
        <TileLayer
          url={tileUrl}
          attribution={tileAttribution}
          className={tileClassName}
          maxZoom={19}
        />

        {/* Render captured territories from H3 indices */}
        {capturedTerritories.map((gridId) => {
          try {
            const boundary = cellToBoundary(gridId);
            return (
              <Polygon 
                key={gridId}
                positions={boundary} 
                pathOptions={{ 
                  color: '#2dd4bf', 
                  weight: 1.5, 
                  fillColor: '#2dd4bf', 
                  fillOpacity: 0.28,
                  opacity: 0.85
                }}
              />
            );
          } catch {
            return null;
          }
        })}

        {/* Render stolen home hexes (2x XP Reclaim Bounties) */}
        {bountyTerritories.map((bounty) => {
          try {
            const boundary = cellToBoundary(bounty.gridId);
            return (
              <Polygon
                key={`bounty-${bounty.gridId}`}
                positions={boundary}
                pathOptions={{
                  color: '#f43f5e',
                  weight: 2.5,
                  fillColor: '#f59e0b',
                  fillOpacity: 0.34,
                  opacity: 0.95,
                  dashArray: '5, 5',
                }}
              >
                <Tooltip sticky>
                  <span className="font-bold">
                    2x XP Reclaim Target{bounty.sectorName ? ` • ${bounty.sectorName}` : ''}
                    {bounty.stolenBy ? ` (taken by ${bounty.stolenBy})` : ''}
                  </span>
                </Tooltip>
              </Polygon>
            );
          } catch {
            return null;
          }
        })}

        {/* Route Glow Polyline Background */}
        {routePath.length >= 2 && (
          <Polyline 
            positions={routePath} 
            pathOptions={{ 
              color: trackColor, 
              weight: 8, 
              opacity: 0.3,
              lineCap: 'round',
              lineJoin: 'round'
            }} 
          />
        )}

        {/* Main GPS Track Polyline */}
        {routePath.length >= 2 && (
          <Polyline 
            positions={routePath} 
            pathOptions={{ 
              color: trackColor, 
              weight: 4.5, 
              opacity: 0.95,
              lineCap: 'round',
              lineJoin: 'round'
            }} 
          >
            {username && (
              <Tooltip permanent direction="top" className="custom-map-tooltip">
                {username}&apos;s Route
              </Tooltip>
            )}
          </Polyline>
        )}

        {/* Start Point Marker (Green Flag / Pin) */}
        {startPoint && (
          <CircleMarker 
            center={startPoint} 
            radius={7} 
            pathOptions={{ fillColor: '#22c55e', color: '#ffffff', weight: 2, fillOpacity: 1 }}
          >
            <Tooltip permanent direction="bottom" offset={[0, 6]}>
              Start
            </Tooltip>
          </CircleMarker>
        )}

        {/* Kilometer Split Badges */}
        {splits.map((split, idx) => (
          <CircleMarker 
            key={`split-${idx}`}
            center={split.position} 
            radius={6} 
            pathOptions={{ fillColor: '#0a0d0f', color: '#ffffff', weight: 2, fillOpacity: 0.95 }}
          >
            <Tooltip permanent direction="top" offset={[0, -6]} interactive={false} className="split-badge-tooltip">
              <span>{split.km}k</span>
            </Tooltip>
          </CircleMarker>
        ))}

        {/* User Location Live Vector Indicator (Clean SVG/Canvas dot, zero external image requests, never shows broken image) */}
        <CircleMarker 
          center={center} 
          radius={11} 
          pathOptions={{ fillColor: '#38bdf8', color: '#38bdf8', weight: 1.5, fillOpacity: 0.3 }} 
        />
        <CircleMarker 
          center={center} 
          radius={6.5} 
          pathOptions={{ fillColor: '#0284c7', color: '#ffffff', weight: 2.5, fillOpacity: 1 }} 
        />
        
        {/* User Location accuracy circle indicator */}
        <Circle 
          center={center} 
          pathOptions={{ fillColor: trackColor, color: trackColor, weight: 1, fillOpacity: 0.12, dashArray: '3, 5' }} 
          radius={Math.min(Math.max(accuracy, 10), 80)} 
        />
      </MapContainer>
    </div>
  );
}

