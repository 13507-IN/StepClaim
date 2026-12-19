'use client';

import React, { useEffect, useState } from 'react';
import { Activity, Hexagon, Users, Zap } from 'lucide-react';

export interface CommunityMetrics {
  signedUpUsers: number;
  onlineNow: number;
  activeToday: number;
  totalTerritoriesClaimed: number;
  totalRunsCompleted: number;
  updatedAt?: string;
}

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:5000';

export function CommunityStats({ variant = 'landing' }: { variant?: 'landing' | 'dashboard' }) {
  const [stats, setStats] = useState<CommunityMetrics | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const res = await fetch(`${BACKEND_URL}/api/v1/stats/community`, {
          cache: 'no-store',
        });
        if (!res.ok) return;
        const json = (await res.json()) as { success?: boolean; data?: CommunityMetrics };
        if (!cancelled && json.success && json.data) {
          setStats(json.data);
        }
      } catch {
        // Keep silent if backend is waking up from cold start
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    const interval = setInterval(() => {
      void load();
    }, 30_000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  const formatMetric = (value?: number) => {
    if (loading && value === undefined) return '—';
    if (value === undefined) return '0';
    return value.toLocaleString('en-US');
  };

  if (variant === 'dashboard') {
    return (
      <div className="rounded-2xl border border-[#20282b] bg-[#121719] px-4 py-3.5 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-xs font-semibold uppercase tracking-wider text-[#b4b4b4]">
              Live StepClaim Community
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-4 sm:gap-6 text-xs">
            <div className="flex items-center gap-1.5">
              <Zap className="h-3.5 w-3.5 text-emerald-400" />
              <span className="font-bold text-white font-mono">{formatMetric(stats?.onlineNow)}</span>
              <span className="text-[#949494]">online now</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-[#2dd4bf]" />
              <span className="font-bold text-white font-mono">{formatMetric(stats?.signedUpUsers)}</span>
              <span className="text-[#949494]">signed up</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Activity className="h-3.5 w-3.5 text-amber-400" />
              <span className="font-bold text-white font-mono">{formatMetric(stats?.activeToday)}</span>
              <span className="text-[#949494]">active (24h)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Hexagon className="h-3.5 w-3.5 text-sky-400" />
              <span className="font-bold text-white font-mono">{formatMetric(stats?.totalTerritoriesClaimed)}</span>
              <span className="text-[#949494]">hexes claimed</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <section className="community-pulse-band" aria-label="Live StepClaim community stats">
      <div className="site-wrap community-pulse-inner">
        <div className="community-pulse-head">
          <span className="community-live-pill">
            <span className="community-live-dot" aria-hidden="true" />
            Live Network
          </span>
          <p>Real-time players on the grid right now.</p>
        </div>

        <div className="community-pulse-grid">
          <div className="community-stat-item">
            <span className="community-stat-label">
              <Zap aria-hidden="true" /> Active Now
            </span>
            <strong className="community-stat-value">{formatMetric(stats?.onlineNow)}</strong>
          </div>

          <div className="community-stat-item">
            <span className="community-stat-label">
              <Users aria-hidden="true" /> Signed-Up Users
            </span>
            <strong className="community-stat-value">{formatMetric(stats?.signedUpUsers)}</strong>
          </div>

          <div className="community-stat-item">
            <span className="community-stat-label">
              <Activity aria-hidden="true" /> Active Today (24h)
            </span>
            <strong className="community-stat-value">{formatMetric(stats?.activeToday)}</strong>
          </div>

          <div className="community-stat-item">
            <span className="community-stat-label">
              <Hexagon aria-hidden="true" /> Hexes Claimed
            </span>
            <strong className="community-stat-value">{formatMetric(stats?.totalTerritoriesClaimed)}</strong>
          </div>
        </div>
      </div>
    </section>
  );
}
