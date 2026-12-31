'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { PwaRegister } from '@/components/pwa/pwa-register';
import { InstallPrompt } from '@/components/pwa/install-prompt';

export default function Providers({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [queryClient] = useState(() => new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60 * 1000, // 1 minute
        retry: 1,
      },
    },
  }));

  return (
    <QueryClientProvider client={queryClient}>
      <PwaRegister />
      {children}
      {pathname !== '/' && <InstallPrompt />}
    </QueryClientProvider>
  );
}
