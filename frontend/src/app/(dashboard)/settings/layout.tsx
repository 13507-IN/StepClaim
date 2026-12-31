import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { createPageMetadata } from '@/lib/seo';

export const metadata: Metadata = createPageMetadata({
  title: 'Settings',
  path: '/settings',
  noIndex: true,
  noFollow: true,
});

export default function SettingsLayout({ children }: { children: ReactNode }) {
  return children;
}
