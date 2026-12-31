import type { Metadata } from 'next';
import { WifiOff } from 'lucide-react';
import { StepClaimMark } from '@/components/brand/stepclaim-logo';
import { OfflineRetryButton } from '@/app/offline/offline-retry-button';
import { createPageMetadata } from '@/lib/seo';

export const metadata: Metadata = createPageMetadata({
  title: 'Offline',
  description: 'StepClaim requires an internet connection to sync GPS coordinates and claim territories.',
  path: '/offline',
  noIndex: true,
  noFollow: true,
});

export default function OfflinePage() {
  return (
    <div className="min-h-dvh bg-[#0a0d0f] text-white flex flex-col items-center justify-center p-6 text-center">
      <div className="max-w-sm w-full space-y-6 border border-[#20282b] bg-[#101518] p-8 rounded-2xl">
        <StepClaimMark size={56} className="mx-auto block" />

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

        <OfflineRetryButton />
      </div>
    </div>
  );
}
