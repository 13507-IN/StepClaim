import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { createPageMetadata } from '@/lib/seo';

export const metadata: Metadata = createPageMetadata({
  title: 'Live Map',
  path: '/run',
  noIndex: true,
  noFollow: true,
});

export default function RunLayout({ children }: { children: ReactNode }) {
  return children;
}
