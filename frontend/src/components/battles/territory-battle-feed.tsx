'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Bell,
  BellRing,
  Flame,
  Hexagon,
  Navigation,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Swords,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { territoryService, TerritoryBattleItem } from '@/services/territory.api';
import { useUserStore } from '@/store/useUserStore';
import { usePushNotifications } from '@/hooks/usePushNotifications';
import { useSocket } from '@/hooks/useSocket';
import { buildPlayerColorMap, SELF_HEX_COLOR } from '@/lib/player-colors';

interface TerritoryBattleFeedProps {
  compact?: boolean;
  limit?: number;
}

function formatTimeAgo(dateStr: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export function TerritoryBattleFeed({ compact = false, limit = 25 }: TerritoryBattleFeedProps) {
  const currentUser = useUserStore((state) => state.user);
  const { socket } = useSocket();
  const {
    isSupported: pushSupported,
    isSubscribed: pushSubscribed,
    permission: pushPermission,
    loading: pushLoading,
    error: pushError,
    subscribe: subscribePush,
    sendTestPush,
  } = usePushNotifications();

  const [filter, setFilter] = useState<'all' | 'mine' | 'bounties'>('all');
  const [battles, setBattles] = useState<TerritoryBattleItem[]>([]);
  const [bountyCount, setBountyCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [testSent, setTestSent] = useState(false);

  const loadBattles = useCallback(() => {
    return Promise.all([
      territoryService.getBattleFeed(filter, limit),
      territoryService.getActiveBounties().catch(() => []),
    ]).then(([items, bounties]) => {
      setBattles(items);
      setBountyCount(bounties.length);
    }).catch((error) => {
      console.error('Failed to load battle feed:', error);
    }).finally(() => setLoading(false));
  }, [filter, limit]);

  useEffect(() => {
    if (currentUser) {
      void loadBattles();
    }
  }, [currentUser, loadBattles]);

  // Refresh live when any territory battle happens over Socket.IO
  useEffect(() => {
    if (!socket) return;
    const onBattleEvent = () => {
      void loadBattles();
    };
    socket.on('TERRITORY_STOLEN', onBattleEvent);
    socket.on('TERRITORY_CAPTURED', onBattleEvent);
    return () => {
      socket.off('TERRITORY_STOLEN', onBattleEvent);
      socket.off('TERRITORY_CAPTURED', onBattleEvent);
    };
  }, [socket, loadBattles]);

  const handleEnablePush = async () => {
    const ok = await subscribePush();
    if (ok) {
      setTestSent(false);
    }
  };

  const handleTestPush = async () => {
    const ok = await sendTestPush();
    if (ok) {
      setTestSent(true);
      setTimeout(() => setTestSent(false), 3000);
    }
  };

  return (
    <Card className="border-[#20282b] bg-[#121719]">
      <CardHeader className="space-y-3 border-b border-[#20282b] pb-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400">
              <Swords className="h-4.5 w-4.5" />
            </div>
            <div>
              <CardTitle className="text-base font-semibold text-white flex items-center gap-2">
                Territory Battle Feed
                {bountyCount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 border border-rose-500/40 px-2 py-0.5 text-[10px] font-bold text-rose-300">
                    <Flame className="h-3 w-3" />
                    {bountyCount} 2x Reclaim
                  </span>
                )}
              </CardTitle>
              <p className="mt-0.5 text-xs text-[#949494]">
                Live turf steals, 2x XP revenge bounties, and sector captures
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {pushSupported && !pushSubscribed && (
              <Button
                size="sm"
                onClick={() => void handleEnablePush()}
                disabled={pushLoading}
                className="h-8 rounded-full bg-[#2dd4bf] text-[#071011] font-bold text-xs hover:bg-[#14b8a6]"
              >
                <Bell className="h-3.5 w-3.5 mr-1.5" />
                {pushLoading ? 'Enabling…' : 'Enable Steal Alerts'}
              </Button>
            )}
            {pushSupported && pushSubscribed && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => void handleTestPush()}
                disabled={pushLoading}
                className="h-8 rounded-full border-emerald-500/30 bg-emerald-500/10 text-emerald-300 text-xs font-semibold hover:bg-emerald-500/20"
              >
                <BellRing className="h-3.5 w-3.5 mr-1.5" />
                {testSent ? 'Alert Sent!' : 'Alerts On'}
              </Button>
            )}
            {compact && (
              <Link
                href="/battles"
                className="text-xs font-medium text-[var(--color-primary)] hover:text-white transition"
              >
                View all
              </Link>
            )}
          </div>
        </div>

        {pushError && (
          <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg px-3 py-1.5">
            {pushError}
            {pushPermission === 'denied' && ' (Enable notifications in browser site settings.)'}
          </p>
        )}

        {/* Filter Tabs */}
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex rounded-xl bg-black/40 p-1 border border-white/10">
            {(
              [
                { id: 'all', label: 'All Turf' },
                { id: 'mine', label: 'My Battles' },
                { id: 'bounties', label: `2x Bounties (${bountyCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  filter === tab.id
                    ? 'bg-[#1a2224] text-white border border-white/10'
                    : 'text-[#949494] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => { setLoading(true); void loadBattles(); }}
            aria-label="Refresh battle feed"
            className="p-2 rounded-lg text-[#949494] hover:text-white hover:bg-white/5 transition"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </CardHeader>

      <CardContent className="p-3 sm:p-4">
        {loading && battles.length === 0 ? (
          <div className="py-8 text-center text-sm text-[#949494]">
            Loading territory battle feed…
          </div>
        ) : battles.length === 0 ? (
          <div className="py-8 text-center space-y-3">
            <Hexagon className="h-9 w-9 text-[#2dd4bf]/50 mx-auto" />
            <p className="text-sm text-[#a4b1b3]">
              {filter === 'bounties'
                ? 'No stolen home hexes right now — your turf is secure!'
                : 'No territory battles logged yet. Hit Live Run to claim your first sector!'}
            </p>
            <Link href="/run">
              <Button size="sm" className="rounded-full bg-[#2dd4bf] text-[#071011] font-bold">
                Start Live Run
              </Button>
            </Link>
          </div>
        ) : (
          <div className="space-y-2.5">
            {(() => {
              const rivalIds = battles.flatMap((item) => [
                ...(item.attacker.id !== currentUser?.id ? [item.attacker.id] : []),
                ...(item.defender && item.defender.id !== currentUser?.id ? [item.defender.id] : []),
              ]);
              const rivalColors = buildPlayerColorMap(rivalIds);

              return battles.map((b) => {
                const isUserVictim = b.defender?.id === currentUser?.id;
                const isUserAttacker = b.attacker.id === currentUser?.id;
                const isReclaimable = b.action === 'STOLEN' && isUserVictim && b.bountyActive;
                const attackerColor = isUserAttacker
                  ? SELF_HEX_COLOR
                  : rivalColors.get(b.attacker.id) ?? '#a855f7';

              const iconBoxClass =
                isReclaimable
                  ? 'bg-rose-500/15 border-rose-500/40 text-rose-400'
                  : b.action === 'RECLAIMED'
                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-400'
                    : b.action === 'STOLEN'
                      ? 'bg-purple-500/15 border-purple-500/40 text-purple-300'
                      : 'bg-[#2dd4bf]/15 border-[#2dd4bf]/30 text-[#2dd4bf]';

              return (
                <div
                  key={b.id}
                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border p-3.5 transition ${
                    isReclaimable
                      ? 'border-rose-500/40 bg-rose-950/20'
                      : 'border-[#20282b] bg-[#0e1315] hover:border-white/15'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${iconBoxClass}`}
                    >
                      {isReclaimable ? (
                        <ShieldAlert className="h-4.5 w-4.5" />
                      ) : b.action === 'RECLAIMED' ? (
                        <Sparkles className="h-4.5 w-4.5" />
                      ) : b.action === 'STOLEN' ? (
                        <Swords className="h-4.5 w-4.5" />
                      ) : (
                        <Hexagon className="h-4.5 w-4.5" />
                      )}
                    </div>

                    <div className="min-w-0 space-y-1">
                      <p className="text-sm font-semibold text-white leading-snug">
                        {isReclaimable ? (
                          <>
                            <span className="text-rose-300 font-bold">{b.attacker.username}</span>{' '}
                            just took your{' '}
                            <span className="text-white font-bold">{b.sectorName}</span> hex — reclaim it for{' '}
                            <span className="text-amber-300 font-extrabold">2x XP!</span>
                          </>
                        ) : b.action === 'RECLAIMED' ? (
                          <>
                            <span className="text-amber-300 font-bold">
                              {isUserAttacker ? 'You' : b.attacker.username}
                            </span>{' '}
                            reclaimed{' '}
                            <span className="text-white font-bold">{b.sectorName}</span>
                            {b.defender ? ` from ${isUserVictim ? 'you' : b.defender.username}` : ''}{' '}
                            for 2x XP!
                          </>
                        ) : b.action === 'STOLEN' ? (
                          <>
                            <span className="text-purple-300 font-bold">
                              {isUserAttacker ? 'You' : b.attacker.username}
                            </span>{' '}
                            captured{' '}
                            <span className="text-white font-bold">{b.sectorName}</span> from{' '}
                            <span className="font-semibold text-gray-200">
                              {isUserVictim ? 'you' : b.defender?.username || 'a rival'}
                            </span>
                          </>
                        ) : (
                          <>
                            <span className="text-[#2dd4bf] font-bold">
                              {isUserAttacker ? 'You' : b.attacker.username}
                            </span>{' '}
                            claimed neutral{' '}
                            <span className="text-white font-bold">{b.sectorName}</span>
                          </>
                        )}
                      </p>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#949494]">
                        <span>{formatTimeAgo(b.createdAt)}</span>
                        <span>•</span>
                        <span className="font-mono text-[10px] text-gray-500">
                          {b.gridId.slice(0, 10)}…
                        </span>
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                          style={{
                            backgroundColor: isReclaimable
                              ? 'rgba(244, 63, 94, 0.16)'
                              : `${attackerColor}22`,
                            color: isReclaimable ? '#fda4af' : attackerColor,
                          }}
                        >
                          +{b.xpAwarded} XP
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    {isReclaimable ? (
                      <Link href={`/run?reclaim=${encodeURIComponent(b.gridId)}`}>
                        <Button
                          size="sm"
                          className="h-8 rounded-full bg-gradient-to-r from-rose-500 to-amber-500 text-white font-bold text-xs hover:opacity-95"
                        >
                          <Navigation className="h-3.5 w-3.5 mr-1.5" />
                          Reclaim (2x XP)
                        </Button>
                      </Link>
                    ) : (
                      b.center && (
                        <Link href={`/run?reclaim=${encodeURIComponent(b.gridId)}`}>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 rounded-full border-white/10 bg-white/5 text-xs text-gray-300 hover:text-white"
                          >
                            Scout Hex
                          </Button>
                        </Link>
                      )
                    )}
                  </div>
                </div>
              );
            });
            })()}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
