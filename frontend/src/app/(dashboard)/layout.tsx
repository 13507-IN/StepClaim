'use client';

import { Hexagon, LayoutDashboard, MapPin, User, Settings, LogOut, Swords, ShieldAlert, X, Navigation } from 'lucide-react';
import Link from 'next/link';
import { ReactNode, useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useUserStore } from '@/store/useUserStore';
import { authService } from '@/services/auth.api';
import { LocationPermissionPrompt } from '@/components/location/location-permission-prompt';
import { SiteFooter } from '@/components/layout/footer';
import { useSocket } from '@/hooks/useSocket';

const navigation = [
  { href: '/run', label: 'Live Map', icon: MapPin },
  { href: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { href: '/battles', label: 'Battles', icon: Swords },
  { href: '/profile', label: 'Profile', icon: User },
  { href: '/settings', label: 'Settings', icon: Settings },
];

export default function DashboardLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const token = useUserStore((state) => state.token);
  const refreshToken = useUserStore((state) => state.refreshToken);
  const hasHydrated = useUserStore((state) => state._hasHydrated);
  const setHasHydrated = useUserStore((state) => state.setHasHydrated);
  const setAuth = useUserStore((state) => state.setAuth);
  const setToken = useUserStore((state) => state.setToken);
  const clearAuth = useUserStore((state) => state.clearAuth);
  const [sessionReady, setSessionReady] = useState(false);
  const { socket } = useSocket();
  const [stolenAlert, setStolenAlert] = useState<{
    gridId: string;
    message: string;
    url: string;
    title?: string;
    isRaceChallenge?: boolean;
  } | null>(null);

  useEffect(() => {
    if (!socket) return;
    const onStolen = (data: { gridId: string; message: string; url?: string }) => {
      setStolenAlert({
        gridId: data.gridId,
        message: data.message,
        url: data.url || `/run?reclaim=${encodeURIComponent(data.gridId)}`,
        title: 'Territory Stolen!',
        isRaceChallenge: false,
      });
    };
    const onRaceChallenge = (data: { challengerUsername: string; message: string; url?: string }) => {
      setStolenAlert({
        gridId: `race-${data.challengerUsername}`,
        message: data.message,
        url: data.url || '/run',
        title: `Race Challenge from @${data.challengerUsername}!`,
        isRaceChallenge: true,
      });
    };
    socket.on('TERRITORY_STOLEN', onStolen);
    socket.on('RACE_CHALLENGE', onRaceChallenge);
    return () => {
      socket.off('TERRITORY_STOLEN', onStolen);
      socket.off('RACE_CHALLENGE', onRaceChallenge);
    };
  }, [socket]);

  useEffect(() => {
    if (!hasHydrated && useUserStore.persist?.hasHydrated?.()) {
      setHasHydrated(true);
    }
  }, [hasHydrated, setHasHydrated]);

  useEffect(() => {
    if (!hasHydrated) return;
    let cancelled = false;

    async function restoreSession() {
      if (token) {
        if (!cancelled) setSessionReady(true);
        return;
      }

      try {
        const refresh = await authService.refresh(refreshToken);
        const accessToken = refresh.data?.accessToken;
        if (!refresh.success || !accessToken) {
          throw new Error('Session could not be refreshed');
        }
        // Store the refreshed tokens BEFORE calling getMe() so the
        // Authorization header is attached even if third-party cookies are blocked.
        setToken(accessToken, refresh.data?.refreshToken);
        const currentUser = await authService.getMe();
        if (!currentUser.success || !currentUser.data?.user) {
          throw new Error('User session could not be restored');
        }
        if (!cancelled) {
          setAuth(currentUser.data.user, accessToken, refresh.data?.refreshToken);
        }
      } catch {
        if (!cancelled) {
          clearAuth();
          router.replace('/login');
        }
      } finally {
        if (!cancelled) setSessionReady(true);
      }
    }

    void restoreSession();
    return () => {
      cancelled = true;
    };
  }, [hasHydrated, token, refreshToken, setAuth, setToken, clearAuth, router]);

  const handleLogout = async () => {
    try {
      await authService.logout();
    } catch (err) {
      console.error('Logout failed:', err);
    } finally {
      clearAuth();
      router.push('/login');
    }
  };

  if (!sessionReady) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-300">
        Restoring your session…
      </div>
    );
  }

  return (
      <div className="relative flex h-dvh min-h-screen overflow-hidden bg-[#0a0d0f] text-[var(--color-foreground)]">
      {/* Shared shell: elevation comes from a single surface step, not glass or glow. */}
      <aside className="relative z-10 hidden w-60 shrink-0 flex-col border-r border-[#20282b] bg-[#0a0d0f] md:flex">
        <div className="flex h-16 items-center px-6">
          <Link href="/" className="group flex items-center gap-3 font-black tracking-tight text-white transition-opacity hover:opacity-85">
            <span className="flex h-9 w-9 items-center justify-center bg-[var(--color-primary)] text-[#071011] [clip-path:polygon(25%_6%,75%_6%,100%_50%,75%_94%,25%_94%,0_50%)]">
              <Hexagon className="h-5 w-5" />
            </span>
            <span className="text-xl">StepClaim</span>
          </Link>
        </div>
        <p className="px-6 pt-7 text-xs text-[#949494]">Your territory</p>
        <nav aria-label="Dashboard navigation" className="mt-3 flex flex-1 flex-col gap-1 px-4">
          {navigation.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || (href === '/run' && pathname.startsWith('/run/'));
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? 'page' : undefined}
                className={`group flex items-center gap-3 px-3 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[#1a2224] text-white'
                    : 'text-[#a4b1b3] hover:text-white'
                }`}
              >
                <Icon className={`h-[18px] w-[18px] transition-colors ${active ? 'text-white' : 'text-[#949fa2] group-hover:text-white'}`} />
                {label}
              </Link>
            );
          })}
        </nav>
        
        {/* Logout Button */}
        <div className="m-4 border-t border-[#20282b] pt-3">
          <button 
            onClick={handleLogout}
            className="flex w-full items-center gap-3 px-3 py-2.5 text-sm font-medium text-[#e86f70] transition-colors hover:bg-[#281719] hover:text-[#f29494]"
          >
            <LogOut className="h-[18px] w-[18px]" />
            Log Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="relative z-10 flex h-dvh min-w-0 flex-1 flex-col overflow-hidden">
        {/* Mobile Header */}
        <header className="flex h-16 shrink-0 items-center justify-between border-b border-[#20282b] bg-[#0a0d0f] px-4 md:hidden">
          <Link href="/" className="flex items-center gap-2.5 font-black tracking-tight text-white">
            <span className="flex h-8 w-8 items-center justify-center bg-[var(--color-primary)] text-[#071011] [clip-path:polygon(25%_6%,75%_6%,100%_50%,75%_94%,25%_94%,0_50%)]">
              <Hexagon className="h-4 w-4" />
            </span>
            <span className="text-lg">StepClaim</span>
          </Link>
          <button
            onClick={handleLogout}
            aria-label="Log out"
            className="p-2.5 text-[#a4b1b3] transition-colors hover:bg-[#281719] hover:text-[#e86f70]"
          >
            <LogOut className="h-5 w-5" />
          </button>
        </header>

        {/* Page Content */}
        <div className="min-h-0 flex-1 overflow-y-auto pb-24 md:pb-0 flex flex-col">
          <div className={pathname === '/run' ? 'flex-1 h-full min-h-0' : 'flex-1 min-h-0'}>
            {children}
          </div>
          {pathname !== '/run' && <SiteFooter compact />}
        </div>

        {/* Real-time Stolen Territory & Race Challenge Alert Toast */}
        {stolenAlert && (
          <div
            className={`fixed top-4 right-4 left-4 md:left-auto z-[900] max-w-sm rounded-2xl border p-3.5 shadow-2xl backdrop-blur-md ${
              stolenAlert.isRaceChallenge
                ? 'border-[#2dd4bf]/45 bg-[#081719]/95'
                : 'border-rose-500/40 bg-[#180d10]/95'
            }`}
          >
            <div className="flex items-start gap-3">
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                  stolenAlert.isRaceChallenge
                    ? 'bg-[#2dd4bf]/20 text-[#2dd4bf]'
                    : 'bg-rose-500/20 text-rose-400'
                }`}
              >
                <ShieldAlert className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <p
                  className={`text-xs font-extrabold uppercase tracking-wider ${
                    stolenAlert.isRaceChallenge ? 'text-[#2dd4bf]' : 'text-rose-300'
                  }`}
                >
                  {stolenAlert.title || 'Territory Stolen!'}
                </p>
                <p className="text-xs text-white leading-snug">{stolenAlert.message}</p>
                <div className="flex items-center gap-2">
                  <Link
                    href={stolenAlert.url}
                    onClick={() => setStolenAlert(null)}
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold ${
                      stolenAlert.isRaceChallenge
                        ? 'bg-[#2dd4bf] text-[#071011]'
                        : 'bg-gradient-to-r from-rose-500 to-amber-500 text-white'
                    }`}
                  >
                    <Navigation className="h-3 w-3" />
                    {stolenAlert.isRaceChallenge ? 'Accept & Race' : 'Reclaim (2x XP)'}
                  </Link>
                  <button
                    type="button"
                    onClick={() => setStolenAlert(null)}
                    className="text-[11px] text-gray-400 hover:text-white"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setStolenAlert(null)}
                aria-label="Close territory alert"
                className="p-1 text-gray-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Upfront Location Permission Prompt after sign-in */}
        <LocationPermissionPrompt />

        <nav
          aria-label="Mobile dashboard navigation"
          className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-[#20282b] bg-[#0a0d0f] px-1 pb-[max(env(safe-area-inset-bottom),0.5rem)] pt-2 md:hidden"
        >
          {navigation.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || (href === '/run' && pathname.startsWith('/run/'));
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-1 text-[10px] font-semibold transition-colors ${
                  active ? 'text-white' : 'text-[#949494] hover:text-white'
                }`}
              >
                <span className={`flex h-7 w-10 items-center justify-center ${active ? 'border-b border-[var(--color-primary)]' : ''}`}>
                  <Icon className={`h-[18px] w-[18px] ${active ? 'text-white' : ''}`} />
                </span>
                {label}
              </Link>
            );
          })}
        </nav>
      </main>
    </div>
  );
}
