'use client';

import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function OfflineRetryButton() {
  return (
    <Button
      onClick={() => window.location.reload()}
      className="w-full bg-[var(--color-primary)] text-[#071011] font-bold hover:opacity-90"
    >
      <RefreshCw className="h-4 w-4 mr-2" />
      Retry Connection
    </Button>
  );
}
