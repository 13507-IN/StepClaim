import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { createPageMetadata } from '@/lib/seo';

export const metadata: Metadata = createPageMetadata({
  title: 'Leaderboard',
  path: '/leaderboard',
  noIndex: true,
  noFollow: true,
});

export default function LeaderboardLayout({ children }: { children: ReactNode }) {
  return children;
}
