import Image from 'next/image';
import type { ReactNode } from 'react';
import { Brand } from '@/components/layout/site-header';

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="auth-shell">
      <div className="auth-content">
        <Brand />
        <div className="auth-form">{children}</div>
      </div>
      <div className="auth-photo">
        <Image src="/images/morning-trail.jpg" alt="Sunlit trail through trees" fill sizes="50vw" />
      </div>
    </main>
  );
}
