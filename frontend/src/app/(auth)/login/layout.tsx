import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { createPageMetadata } from '@/lib/seo';

export const metadata: Metadata = createPageMetadata({
  title: 'Log In',
  description: 'Sign in to your StepClaim account to resume claiming territory.',
  path: '/login',
  noIndex: true,
  noFollow: false,
});

export default function LoginLayout({ children }: { children: ReactNode }) {
  return children;
}
