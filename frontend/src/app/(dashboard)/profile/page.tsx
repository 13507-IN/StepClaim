'use client';

import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  User as UserIcon,
  Mail,
  Shield,
  Trophy,
  Footprints,
  Ruler,
  Weight,
  Lock,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useRouter } from 'next/navigation';
import { useUserStore, calculateStepLength } from '@/store/useUserStore';
import { authService } from '@/services/auth.api';
import {
  profileService,
  type CatalogBadgeItem,
  type UnlockedBadgeItem,
} from '@/services/profile.api';
import { BodyProfileModal } from '@/components/profile/body-profile-modal';
import { getLevelProgress } from '@/lib/gamification';

export default function ProfilePage() {
  const router = useRouter();
  const user = useUserStore((state) => state.user);
  const setUser = useUserStore((state) => state.setUser);
  const clearAuth = useUserStore((state) => state.clearAuth);
  const [isBodyModalOpen, setIsBodyModalOpen] = useState(false);
  const [badgeCatalog, setBadgeCatalog] = useState<CatalogBadgeItem[]>([]);
  const [unlockedBadges, setUnlockedBadges] = useState<UnlockedBadgeItem[]>([]);
  const [badgesLoading, setBadgesLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    profileService
      .getMyProfile()
      .then((profile) => {
        if (cancelled) return;
        if (profile.user) {
          setUser(profile.user);
        }
        setUnlockedBadges(profile.badges || []);
        if (profile.allBadges && profile.allBadges.length > 0) {
          setBadgeCatalog(profile.allBadges);
        } else {
          setBadgeCatalog(
            (profile.badges || []).map((b) => ({
              ...b,
              unlocked: true,
            })),
          );
        }
      })
      .catch(() => {
        // Keep cached user stats if profile endpoint is temporarily unreachable
      })
      .finally(() => {
        if (!cancelled) setBadgesLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [setUser]);

  const handleLogout = async () => {
    try {
      await authService.logout();
    } catch {
      // Ignore network errors on logout
    } finally {
      clearAuth();
      router.push('/login');
    }
  };

  if (!user) {
    return <div className="p-6 text-center">Loading profile...</div>;
  }

  const height = user.height || 175;
  const weight = user.weight || 70;
  const strideMeters = calculateStepLength(height, 'WALKING');
  const strideCm = Math.round(strideMeters * 100);
  const stepsPerKm = Math.round(1000 / strideMeters);
  const levelInfo = getLevelProgress(user.xp || 0);
  const displayLevel = Math.max(user.level || 1, levelInfo.level);
  const unlockedCount =
    badgeCatalog.length > 0
      ? badgeCatalog.filter((b) => b.unlocked).length
      : unlockedBadges.length;

  return (
    <div className="p-4 sm:p-6 md:p-10 space-y-6 sm:space-y-10 max-w-4xl mx-auto relative z-10">
      <h1 className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight mb-2 text-transparent bg-clip-text bg-gradient-to-r from-white to-white/70">
        Profile
      </h1>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Profile Card */}
        <Card className="bg-white/5 backdrop-blur-xl border-white/10 md:col-span-1 border-t-4 border-t-[var(--color-primary)] h-fit shadow-xl shadow-black/20">
          <CardContent className="flex flex-col items-center pt-8 text-center">
            <div className="h-24 w-24 rounded-full bg-[var(--color-surface-muted)] flex items-center justify-center mb-4 border-4 border-[var(--color-background)] shadow-sm">
              <UserIcon className="h-12 w-12 text-[var(--color-foreground)]/40" />
            </div>
            <h2 className="text-2xl font-black mt-2">{user.username}</h2>
            <p className="text-sm text-[#dcfa79] mb-4 font-semibold uppercase tracking-wider">
              Level {displayLevel} &middot; {levelInfo.title}
            </p>

            {/* Real XP Threshold Progress */}
            <div className="w-full rounded-xl border border-white/10 bg-black/25 p-3 mb-5 text-left space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white flex items-center gap-1">
                  <Sparkles className="h-3.5 w-3.5 text-[#dcfa79]" />
                  {(user.xp || 0).toLocaleString('en-US')} XP
                </span>
                <span className="text-[#949494]">{levelInfo.progressPercent}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-[#dcfa79] transition-all"
                  style={{ width: `${levelInfo.progressPercent}%` }}
                />
              </div>
              <p className="text-[11px] text-[#949494]">
                {levelInfo.nextLevelTitle
                  ? `${levelInfo.xpRemaining.toLocaleString('en-US')} XP to Level ${levelInfo.nextLevel} (${levelInfo.nextLevelTitle})`
                  : 'Legend rank unlocked'}
              </p>
            </div>

            <div className="w-full space-y-3">
              <Button
                onClick={() => setIsBodyModalOpen(true)}
                className="w-full border-white/10 hover:bg-white/10 flex items-center justify-center gap-2"
                variant="outline"
              >
                <Footprints className="w-4 h-4 text-amber-400" />
                Calibrate Stride
              </Button>
              <Button
                onClick={handleLogout}
                className="w-full text-red-400 hover:text-red-300 hover:bg-red-500/20 transition-all font-semibold"
                variant="ghost"
              >
                Logout
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Details List */}
        <div className="md:col-span-2 space-y-6">
          {/* Body & Stride Card */}
          <Card className="bg-white/5 backdrop-blur-xl border-white/10 shadow-xl shadow-black/20">
            <CardHeader className="border-b border-white/5 pb-4 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-xl font-bold flex items-center gap-2">
                  <Footprints className="w-5 h-5 text-amber-400" />
                  Body &amp; Footstep Stride
                </CardTitle>
                <p className="text-xs text-gray-400 mt-1">
                  Calibrated to your height &amp; weight for live step counting.
                </p>
              </div>
              <Button
                onClick={() => setIsBodyModalOpen(true)}
                variant="ghost"
                size="sm"
                className="hover:bg-white/10 text-xs text-[var(--color-primary)] font-bold"
              >
                Edit
              </Button>
            </CardHeader>
            <CardContent className="p-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                <div className="bg-white/5 p-3 rounded-xl border border-white/5 flex flex-col items-center">
                  <span className="text-[10px] uppercase font-semibold text-gray-400 flex items-center gap-1">
                    <Ruler className="w-3 h-3 text-sky-400" /> Height
                  </span>
                  <span className="text-base font-bold text-white mt-0.5">{height} cm</span>
                </div>
                <div className="bg-white/5 p-3 rounded-xl border border-white/5 flex flex-col items-center">
                  <span className="text-[10px] uppercase font-semibold text-gray-400 flex items-center gap-1">
                    <Weight className="w-3 h-3 text-amber-400" /> Weight
                  </span>
                  <span className="text-base font-bold text-white mt-0.5">{weight} kg</span>
                </div>
                <div className="bg-white/5 p-3 rounded-xl border border-white/5 flex flex-col items-center">
                  <span className="text-[10px] uppercase font-semibold text-gray-400">Step Size</span>
                  <span className="text-base font-bold text-[var(--color-primary)] mt-0.5">{strideCm} cm</span>
                </div>
                <div className="bg-white/5 p-3 rounded-xl border border-white/5 flex flex-col items-center">
                  <span className="text-[10px] uppercase font-semibold text-gray-400">1 km Walking</span>
                  <span className="text-base font-bold text-white mt-0.5">~{stepsPerKm.toLocaleString('en-US')}</span>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-white/5 backdrop-blur-xl border-white/10 shadow-xl shadow-black/20">
            <CardHeader className="border-b border-white/5 pb-4">
              <CardTitle className="text-xl font-bold">Account Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-0 p-0">
              <div className="flex items-center justify-between border-b border-white/5 p-5 hover:bg-white/5 transition-colors">
                <div className="flex items-center gap-4">
                  <div className="p-3 bg-white/5 rounded-xl border border-white/10">
                    <Mail className="h-5 w-5 text-slate-300" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold uppercase tracking-wider text-[var(--color-foreground)]/60">
                      Email Address
                    </p>
                    <p className="text-base font-bold text-white mt-0.5">{user.email}</p>
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between border-b border-white/5 p-5 hover:bg-white/5 transition-colors">
                <div className="flex items-center gap-4">
                  <div className="p-3 bg-white/5 rounded-xl border border-white/10">
                    <Shield className="h-5 w-5 text-slate-300" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold uppercase tracking-wider text-[var(--color-foreground)]/60">
                      Password
                    </p>
                    <p className="text-base font-bold text-white mt-0.5">••••••••••</p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Real Backend Badges Showcase */}
          <Card className="bg-white/5 backdrop-blur-xl border-white/10 shadow-xl shadow-black/20">
            <CardHeader className="border-b border-white/5 pb-4 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-xl font-bold flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-yellow-400" />
                  Achievement Badges
                </CardTitle>
                <p className="text-xs text-gray-400 mt-1">
                  Earned from real territory captures, streaks, speed, and run timing.
                </p>
              </div>
              <span className="rounded-full border border-[#dcfa79]/30 bg-[#dcfa79]/10 px-2.5 py-1 text-xs font-bold text-[#dcfa79]">
                {unlockedCount} / {badgeCatalog.length || 9}
              </span>
            </CardHeader>
            <CardContent className="p-5">
              {badgesLoading ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="h-28 rounded-2xl bg-white/[0.04] animate-pulse"
                    />
                  ))}
                </div>
              ) : badgeCatalog.length === 0 ? (
                <p className="text-sm text-[#949494]">
                  Complete your first run or capture a territory hex to start unlocking badges.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {badgeCatalog.map((badge) => (
                    <div
                      key={badge.id}
                      className={`flex flex-col justify-between gap-2.5 p-4 rounded-2xl border transition-all ${
                        badge.unlocked
                          ? 'border-yellow-500/35 bg-gradient-to-br from-yellow-500/12 to-amber-500/5 shadow-lg shadow-black/20'
                          : 'border-white/8 bg-white/[0.02] opacity-65'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-3xl leading-none" aria-hidden="true">
                          {badge.icon}
                        </span>
                        {badge.unlocked ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" />
                            Unlocked
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-white/5 border border-white/10 px-2 py-0.5 text-[10px] font-semibold text-[#949494]">
                            <Lock className="h-3 w-3" />
                            Locked
                          </span>
                        )}
                      </div>

                      <div>
                        <p className="text-sm font-bold text-white">{badge.name}</p>
                        <p className="mt-0.5 text-xs text-[#a4b1b3] leading-snug">
                          {badge.description}
                        </p>
                      </div>

                      {badge.unlocked && badge.unlockedAt && (
                        <p className="text-[10px] font-medium text-yellow-200/80">
                          Unlocked{' '}
                          {new Date(badge.unlockedAt).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <BodyProfileModal
        isOpen={isBodyModalOpen}
        onClose={() => setIsBodyModalOpen(false)}
      />
    </div>
  );
}
