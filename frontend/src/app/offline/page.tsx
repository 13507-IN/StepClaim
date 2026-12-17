'use client';

import { Hexagon, RefreshCw, WifiOff } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function OfflinePage() {
  return (
    <div className="min-h-dvh bg-[#0a0d0f] text-white flex flex-col items-center justify-center p-6 text-center">
      <div className="max-w-sm w-full space-y-6 border border-[#20282b] bg-[#101518] p-8 rounded-2xl">
        <div className="mx-auto flex h-14 w-14 items-center justify-center bg-[var(--color-primary)] text-[#071011] [clip-path:polygon(25%_6%,75%_6%,100%_50%,75%_94%,25%_94%,0_50%)]">
          <Hexagon className="h-7 w-7" />
        </div>

        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs font-semibold">
            <WifiOff className="h-3.5 w-3.5" />
            Offline Mode
          </div>
          <h1 className="text-2xl font-black tracking-tight">No Internet Connection</h1>
          <p className="text-sm text-[#a4b1b3]">
            StepClaim needs an active connection to sync GPS coordinates and claim territories. Reconnect and try again.
          </p>
        </div>

        <Button
          onClick={() => window.location.reload()}
          className="w-full bg-[var(--color-primary)] text-[#071011] font-bold hover:opacity-90"
        >
          <RefreshCw className="h-4 w-4 mr-2" />
          Retry Connection
        </Button>
      </div>
    </div>
  );
}
