import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { createPageMetadata } from '@/lib/seo';

export const metadata: Metadata = createPageMetadata({
  title: 'Profile',
  path: '/profile',
  noIndex: true,
  noFollow: true,
});

export default function ProfileLayout({ children }: { children: ReactNode }) {
  return children;
}
