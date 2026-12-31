import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { createPageMetadata } from '@/lib/seo';

export const metadata: Metadata = createPageMetadata({
  title: 'Dashboard',
  path: '/dashboard',
  noIndex: true,
  noFollow: true,
});

export default function OverviewLayout({ children }: { children: ReactNode }) {
  return children;
}
