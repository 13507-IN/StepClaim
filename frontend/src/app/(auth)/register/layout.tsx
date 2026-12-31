import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { createPageMetadata } from '@/lib/seo';

export const metadata: Metadata = createPageMetadata({
  title: 'Create Account',
  description: 'Create your free StepClaim account and turn walks, runs, and rides into hex territory.',
  path: '/register',
  noIndex: true,
  noFollow: false,
});

export default function RegisterLayout({ children }: { children: ReactNode }) {
  return children;
}
