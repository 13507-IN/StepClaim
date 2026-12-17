'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  MapContainer,
  TileLayer,
  Circle,
  CircleMarker,
  Polygon,
  Polyline,
  Tooltip,
} from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { cellToBoundary } from 'h3-js';
import { LocateFixed, Layers } from 'lucide-react';
import { calculateDistance } from '@/lib/utils';
import { MapUpdater } from './map-updater';

export interface BountyTerritory {
  gridId: string;
  sectorName?: string;
  stolenBy?: string;
}

export interface LeafletMapProps {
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

const TILE_PROVIDERS = {
  dark: {
    url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
    subdomains: 'abcd',
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
    className: '',
  },
  streets: {
    url: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
    subdomains: 'abcd',
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
    className: '',
  },
  osm: {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    subdomains: 'abc',
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    className: 'map-tiles-dark',
  },
} as const;

type TileStyle = 'dark' | 'streets' | 'osm';

export default function LeafletMap({
  center,
  interactive = true,
  routePath = [],
  username,
  capturedTerritories = [],
  bountyTerritories = [],
  trackColor = '#2dd4bf',
  accuracy = 25,
  fitRouteBounds = false,
}: LeafletMapProps) {
  const [tileStyle, setTileStyle] = useState<TileStyle>('dark');
  const [followUser, setFollowUser] = useState(true);
  const [tileErrorCount, setTileErrorCount] = useState(0);

  // Fix Leaflet marker icon paths once on client
  useEffect(() => {
    const defaultIconPrototype = L.Icon.Default.prototype as unknown as {
      _getIconUrl?: () => string;
    };
    delete defaultIconPrototype._getIconUrl;
    L.Icon.Default.mergeOptions({
      iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
      iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
      shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
    });
  }, []);

  // Automatically fail over to secondary tile provider if primary tiles fail
  useEffect(() => {
    if (tileErrorCount >= 4) {
      setTileErrorCount(0);
      setTileStyle((prev) => (prev === 'dark' ? 'streets' : prev === 'streets' ? 'osm' : 'dark'));
    }
  }, [tileErrorCount]);

  // Compute kilometer split markers along routePath
  const splits = useMemo(() => {
    const out: { position: [number, number]; km: number }[] = [];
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
          out.push({ position: curr, km: Math.round(accumulatedDist) });
          while (nextMilestone <= accumulatedDist) {
            nextMilestone += milestoneStepKm;
          }
        }
      }
    }
    return out;
  }, [routePath]);

  const startPoint = routePath.length > 0 ? routePath[0] : null;
  const customEnvTileUrl = process.env.NEXT_PUBLIC_MAP_TILE_URL?.trim();
  const provider = TILE_PROVIDERS[tileStyle];
  const effectiveUrl = customEnvTileUrl || provider.url;
  const effectiveClass = customEnvTileUrl ? 'map-tiles-dark' : provider.className;

  return (
    <div className="w-full h-full relative rounded-xl overflow-hidden shadow-sm border border-[var(--color-border)] bg-[#0a0d0f]">
      <MapContainer
        center={center}
        zoom={16}
        scrollWheelZoom={interactive}
        dragging={interactive}
        zoomControl={interactive}
        className="w-full h-full"
        style={{ width: '100%', height: '100%', backgroundColor: '#0a0d0f' }}
      >
        <MapUpdater
          center={center}
          fitBoundsPoints={fitRouteBounds ? routePath : undefined}
          followUser={followUser}
          onUserPan={() => setFollowUser(false)}
        />

        <TileLayer
          key={effectiveUrl}
          url={effectiveUrl}
          subdomains={provider.subdomains}
          attribution={process.env.NEXT_PUBLIC_MAP_ATTRIBUTION || provider.attribution}
          className={effectiveClass}
          maxZoom={19}
          eventHandlers={{
            tileerror: () => setTileErrorCount((c) => c + 1),
            tileload: () => {
              if (tileErrorCount > 0) setTileErrorCount(0);
            },
          }}
        />

        {/* Captured territories */}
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
                  opacity: 0.85,
                }}
              />
            );
          } catch {
            return null;
          }
        })}

        {/* Stolen home hexes (2x XP Reclaim Bounties) */}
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

        {/* Route Glow Polyline */}
        {routePath.length >= 2 && (
          <Polyline
            positions={routePath}
            pathOptions={{
              color: trackColor,
              weight: 8,
              opacity: 0.3,
              lineCap: 'round',
              lineJoin: 'round',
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
              lineJoin: 'round',
            }}
          >
            {username && (
              <Tooltip permanent direction="top" className="custom-map-tooltip">
                {username}&apos;s Route
              </Tooltip>
            )}
          </Polyline>
        )}

        {/* Start Point Marker */}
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

        {/* User Location Live Vector Indicator */}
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
          pathOptions={{
            fillColor: accuracy > 65 ? '#f59e0b' : trackColor,
            color: accuracy > 65 ? '#f59e0b' : trackColor,
            weight: 1,
            fillOpacity: 0.12,
            dashArray: '3, 5',
          }}
          radius={Math.min(Math.max(accuracy, 10), 120)}
        />
      </MapContainer>

      {/* Bottom-right Map Controls: Layer Style Toggle & Re-center */}
      {interactive && !fitRouteBounds && (
        <div className="absolute bottom-3 right-3 z-[400] flex items-center gap-1.5">
          {!followUser && (
            <button
              type="button"
              onClick={() => setFollowUser(true)}
              className="flex items-center gap-1 rounded-full bg-black/85 border border-[#2dd4bf]/40 px-2.5 py-1.5 text-[11px] font-bold text-[#2dd4bf] shadow-lg backdrop-blur-md hover:bg-black"
              title="Re-center map on your live GPS location"
            >
              <LocateFixed className="w-3.5 h-3.5" />
              Center
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              setTileStyle((prev) =>
                prev === 'dark' ? 'streets' : prev === 'streets' ? 'osm' : 'dark',
              )
            }
            className="flex items-center gap-1 rounded-full bg-black/85 border border-white/15 px-2.5 py-1.5 text-[11px] font-semibold text-gray-200 shadow-lg backdrop-blur-md hover:bg-black"
            title="Switch map layer style"
          >
            <Layers className="w-3.5 h-3.5 text-[#2dd4bf]" />
            {tileStyle === 'dark' ? 'Dark' : tileStyle === 'streets' ? 'Streets' : 'OSM'}
          </button>
        </div>
      )}
    </div>
  );
}
