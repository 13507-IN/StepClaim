'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  MapContainer,
  TileLayer,
  Circle,
  CircleMarker,
  Polygon,
  Polyline,
  Tooltip,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { cellToBoundary, cellToLatLng, getResolution, isValidCell } from 'h3-js';
import { LocateFixed, Layers, Swords, ChevronUp, ChevronDown } from 'lucide-react';
import { calculateDistance } from '@/lib/utils';
import { MapUpdater } from './map-updater';
import { buildPlayerColorMap, SELF_HEX_COLOR } from '@/lib/player-colors';

export interface BountyTerritory {
  gridId: string;
  sectorName?: string;
  stolenBy?: string;
}

export interface MapTerritoryItem {
  gridId: string;
  ownerId: string;
  owner?: {
    id: string;
    username: string;
    avatarUrl?: string | null;
    level?: number;
  } | null;
}

export interface LeafletMapProps {
  center: [number, number];
  interactive?: boolean;
  routePath?: [number, number][];
  username?: string;
  currentUserId?: string;
  capturedTerritories?: string[];
  mapTerritories?: MapTerritoryItem[];
  bountyTerritories?: BountyTerritory[];
  trackColor?: string;
  accuracy?: number;
  fitRouteBounds?: boolean;
}

function MapViewportBridge({
  onZoomChange,
  flyTarget,
  onFlyHandled,
}: {
  onZoomChange: (zoom: number) => void;
  flyTarget: { lat: number; lng: number; zoom: number; key: number } | null;
  onFlyHandled: () => void;
}) {
  const map = useMap();

  useMapEvents({
    zoomend: () => onZoomChange(map.getZoom()),
    load: () => onZoomChange(map.getZoom()),
  });

  useEffect(() => {
    onZoomChange(map.getZoom());
  }, [map, onZoomChange]);

  useEffect(() => {
    if (!flyTarget) return;
    map.flyTo([flyTarget.lat, flyTarget.lng], flyTarget.zoom, { duration: 0.85 });
    onFlyHandled();
  }, [flyTarget, map, onFlyHandled]);

  return null;
}

const TILE_PROVIDERS = {
  dark: {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    subdomains: '',
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    className: 'map-tiles-dark',
    label: 'Dark',
  },
  streets: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    subdomains: '',
    attribution:
      'Tiles &copy; Esri &mdash; OpenStreetMap contributors',
    className: '',
    label: 'Streets',
  },
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    subdomains: '',
    attribution:
      'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics',
    className: '',
    label: 'Satellite',
  },
} as const;

type TileStyle = keyof typeof TILE_PROVIDERS;

export default function LeafletMap({
  center,
  interactive = true,
  routePath = [],
  username,
  currentUserId,
  capturedTerritories = [],
  mapTerritories = [],
  bountyTerritories = [],
  trackColor = '#2dd4bf',
  accuracy = 25,
  fitRouteBounds = false,
}: LeafletMapProps) {
  const [tileStyle, setTileStyle] = useState<TileStyle>('dark');
  const [followUser, setFollowUser] = useState(true);
  const [tileErrorCount, setTileErrorCount] = useState(0);
  const [zoom, setZoom] = useState(16);
  const [showPlayersPanel, setShowPlayersPanel] = useState(false);
  const [flyTarget, setFlyTarget] = useState<{ lat: number; lng: number; zoom: number; key: number } | null>(null);

  const handleZoomChange = useCallback((nextZoom: number) => {
    setZoom(nextZoom);
  }, []);

  const handleFlyHandled = useCallback(() => {
    setFlyTarget(null);
  }, []);

  const flyToLocation = useCallback((lat: number, lng: number, targetZoom = 13) => {
    setFollowUser(false);
    setFlyTarget({ lat, lng, zoom: targetZoom, key: Date.now() });
    setShowPlayersPanel(false);
  }, []);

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
  if (tileErrorCount >= 4) {
    setTileErrorCount(0);
    setTileStyle((previous) =>
      previous === 'dark' ? 'streets' : previous === 'streets' ? 'satellite' : 'dark',
    );
  }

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

  const bountyGridSet = useMemo(
    () => new Set(bountyTerritories.map((b) => b.gridId)),
    [bountyTerritories],
  );

  // Merge global territories + personal territories into a single deduplicated list
  const mergedTerritories = useMemo(() => {
    const rawItems: Array<{
      gridId: string;
      ownerKey: string;
      ownerId: string;
      username: string;
      isMine: boolean;
    }> = [];
    const seenGrids = new Set<string>();
    const rivalKeys = new Set<string>();

    for (const t of mapTerritories) {
      if (!t.gridId || !isValidCell(t.gridId) || getResolution(t.gridId) !== 10 || bountyGridSet.has(t.gridId) || seenGrids.has(t.gridId)) continue;
      seenGrids.add(t.gridId);
      const isMine =
        (Boolean(currentUserId) && t.ownerId === currentUserId) ||
        (!currentUserId && Boolean(username) && t.owner?.username === username);
      const ownerLabel = isMine ? username || 'You' : t.owner?.username || 'Rival';
      const ownerKey = t.ownerId || t.owner?.id || ownerLabel;
      if (!isMine) rivalKeys.add(ownerKey);
      rawItems.push({
        gridId: t.gridId,
        ownerKey,
        ownerId: t.ownerId || ownerKey,
        username: ownerLabel,
        isMine,
      });
    }

    const selfOwnerId = currentUserId || 'self';
    for (const gridId of capturedTerritories) {
      if (!gridId || !isValidCell(gridId) || getResolution(gridId) !== 10 || bountyGridSet.has(gridId) || seenGrids.has(gridId)) continue;
      seenGrids.add(gridId);
      rawItems.push({
        gridId,
        ownerKey: selfOwnerId,
        ownerId: selfOwnerId,
        username: username || 'You',
        isMine: true,
      });
    }

    const rivalColorMap = buildPlayerColorMap(rivalKeys);

    return rawItems.map((item) => ({
      gridId: item.gridId,
      ownerId: item.ownerId,
      username: item.username,
      isMine: item.isMine,
      color: item.isMine
        ? SELF_HEX_COLOR
        : rivalColorMap.get(item.ownerKey) ?? SELF_HEX_COLOR,
    }));
  }, [mapTerritories, capturedTerritories, currentUserId, username, bountyGridSet]);

  // Group territories by owner & ~10km spatial bucket so zoomed-out views display clickable player beacons
  const ownerClusters = useMemo(() => {
    const buckets = new Map<
      string,
      {
        key: string;
        ownerId: string;
        username: string;
        isMine: boolean;
        color: string;
        latSum: number;
        lngSum: number;
        count: number;
      }
    >();

    for (const item of mergedTerritories) {
      try {
        const [cellLat, cellLng] = cellToLatLng(item.gridId);
        const bucketKey = `${item.ownerId}:${Math.round(cellLat * 10)}:${Math.round(cellLng * 10)}`;
        const existing = buckets.get(bucketKey);
        if (!existing) {
          buckets.set(bucketKey, {
            key: bucketKey,
            ownerId: item.ownerId,
            username: item.username,
            isMine: item.isMine,
            color: item.color,
            latSum: cellLat,
            lngSum: cellLng,
            count: 1,
          });
        } else {
          existing.latSum += cellLat;
          existing.lngSum += cellLng;
          existing.count += 1;
        }
      } catch {
        // ignore invalid H3 cell
      }
    }

    return Array.from(buckets.values())
      .map((b) => ({
        key: b.key,
        ownerId: b.ownerId,
        username: b.username,
        isMine: b.isMine,
        color: b.color,
        lat: b.latSum / b.count,
        lng: b.lngSum / b.count,
        count: b.count,
      }))
      .sort((a, b) => Number(b.isMine) - Number(a.isMine) || b.count - a.count);
  }, [mergedTerritories]);

  const myHexCount = useMemo(
    () => mergedTerritories.filter((t) => t.isMine).length,
    [mergedTerritories],
  );
  const rivalHexCount = mergedTerritories.length - myHexCount;
  const rivalClusters = useMemo(
    () => ownerClusters.filter((c) => !c.isMine),
    [ownerClusters],
  );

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
        <MapViewportBridge
          onZoomChange={handleZoomChange}
          flyTarget={flyTarget}
          onFlyHandled={handleFlyHandled}
        />

        <TileLayer
          key={effectiveUrl}
          url={effectiveUrl}
          {...(provider.subdomains ? { subdomains: provider.subdomains } : {})}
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

        {/* All Players' Captured Territories (color-coded by player) */}
        {mergedTerritories.map((territory) => {
          try {
            const boundary = cellToBoundary(territory.gridId);
            const zoomedOut = zoom <= 12;
            return (
              <Polygon
                key={territory.gridId}
                positions={boundary}
                pathOptions={{
                  color: territory.color,
                  weight: zoomedOut ? 2.6 : 1.5,
                  fillColor: territory.color,
                  fillOpacity: zoomedOut ? 0.55 : territory.isMine ? 0.28 : 0.34,
                  opacity: zoomedOut ? 0.95 : 0.85,
                }}
              >
                <Tooltip sticky>
                  <span className="font-semibold">
                    {territory.isMine ? 'Your Turf' : `@${territory.username} • Rival Turf`}
                  </span>
                </Tooltip>
              </Polygon>
            );
          } catch {
            return null;
          }
        })}

        {/* Regional Zone Beacons when zoomed out so rival clusters (e.g. Nadia vs Kolkata) remain clearly visible */}
        {zoom <= 13 &&
          ownerClusters.map((cluster) => (
            <CircleMarker
              key={`beacon-${cluster.key}`}
              center={[cluster.lat, cluster.lng]}
              radius={cluster.isMine ? 9 : 11}
              pathOptions={{
                color: '#ffffff',
                weight: 2,
                fillColor: cluster.color,
                fillOpacity: 0.92,
              }}
              eventHandlers={{
                click: () => flyToLocation(cluster.lat, cluster.lng, 13),
              }}
            >
              <Tooltip permanent direction="top" offset={[0, -8]} interactive>
                <span className="font-bold text-[11px]">
                  {cluster.isMine ? 'You' : `@${cluster.username}`} · {cluster.count} hexes
                </span>
              </Tooltip>
            </CircleMarker>
          ))}

        {/* Stolen home hexes (2x XP Reclaim Bounties) */}
        {bountyTerritories.map((bounty) => {
          try {
            if (!isValidCell(bounty.gridId) || getResolution(bounty.gridId) !== 10) return null;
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

      {/* Bottom-left Combat Turf Summary & Jump-to-Territory Panel */}
      {interactive && !fitRouteBounds && mergedTerritories.length > 0 && (
        <div className="absolute bottom-3 left-3 z-[400] max-w-[58%] flex flex-col items-start gap-1.5">
          {showPlayersPanel && (
            <div className="w-60 max-w-full max-h-48 overflow-y-auto rounded-xl border border-white/15 bg-black/90 p-2 text-[11px] text-gray-200 shadow-2xl backdrop-blur-md space-y-1">
              <div className="px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-gray-400">
                Active Turf on Map
              </div>
              {ownerClusters.map((cluster) => (
                <button
                  key={`legend-${cluster.key}`}
                  type="button"
                  onClick={() => flyToLocation(cluster.lat, cluster.lng, 13)}
                  className="w-full flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-white/10 transition-colors"
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: cluster.color }}
                    />
                    <span className="truncate font-semibold">
                      {cluster.isMine ? 'You' : `@${cluster.username}`}
                    </span>
                  </span>
                  <span className="shrink-0 font-mono text-[10px] text-gray-400">
                    {cluster.count} hex
                  </span>
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowPlayersPanel((v) => !v)}
            className="flex items-center gap-1.5 rounded-full bg-black/85 border border-white/15 px-2.5 py-1.5 text-[11px] font-semibold text-gray-200 shadow-lg backdrop-blur-md hover:bg-black"
            title="Inspect and jump to players' territories on the map"
          >
            <Swords className="w-3.5 h-3.5 text-[#fb7185] shrink-0" />
            <span className="truncate">
              You: {myHexCount}
              {rivalClusters.length > 0 ? ` • Rivals: ${rivalHexCount}` : ''}
            </span>
            {rivalClusters.length > 0 && (
              <span className="flex items-center -space-x-1 pl-0.5" aria-hidden="true">
                {Array.from(new Map(rivalClusters.map((c) => [c.ownerId, c.color])).values())
                  .slice(0, 4)
                  .map((color) => (
                    <span
                      key={color}
                      className="w-2.5 h-2.5 rounded-full border border-black"
                      style={{ backgroundColor: color }}
                    />
                  ))}
              </span>
            )}
            {showPlayersPanel ? (
              <ChevronDown className="w-3 h-3 text-gray-400 shrink-0" />
            ) : (
              <ChevronUp className="w-3 h-3 text-gray-400 shrink-0" />
            )}
          </button>
        </div>
      )}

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
                prev === 'dark' ? 'streets' : prev === 'streets' ? 'satellite' : 'dark',
              )
            }
            className="flex items-center gap-1 rounded-full bg-black/85 border border-white/15 px-2.5 py-1.5 text-[11px] font-semibold text-gray-200 shadow-lg backdrop-blur-md hover:bg-black"
            title="Switch map layer style"
          >
            <Layers className="w-3.5 h-3.5 text-[#2dd4bf]" />
            {provider.label}
          </button>
        </div>
      )}
    </div>
  );
}
