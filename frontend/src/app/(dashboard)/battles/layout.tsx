import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { createPageMetadata } from '@/lib/seo';

export const metadata: Metadata = createPageMetadata({
  title: 'Territory Battles',
  path: '/battles',
  noIndex: true,
  noFollow: true,
});

export default function BattlesLayout({ children }: { children: ReactNode }) {
  return children;
}
