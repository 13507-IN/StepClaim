import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { createPageMetadata } from '@/lib/seo';

export const metadata: Metadata = createPageMetadata({
  title: 'Run Summary',
  noIndex: true,
  noFollow: true,
});

export default function RunDetailLayout({ children }: { children: ReactNode }) {
  return children;
}
