'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowUpRight, Menu, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useUserStore } from '@/store/useUserStore';
import { StepClaimMark } from '@/components/brand/stepclaim-logo';

const links = [
  { href: '/#how-it-works', label: 'How it works' },
  { href: '/demo', label: 'Explore demo' },
  { href: '/about', label: 'About' },
];

export function Brand({ className = '' }: { className?: string }) {
  return (
    <Link href="/" className={`site-brand ${className}`} aria-label="StepClaim home">
      <span className="site-mark"><StepClaimMark size={32} /></span>
      <span>StepClaim</span>
    </Link>
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  const isAuthenticated = useUserStore((state) => state.isAuthenticated);
  const [expanded, setExpanded] = useState(false);
  const menu = useRef<HTMLButtonElement>(null);
  const destination = isAuthenticated ? '/run' : '/register';
  const action = isAuthenticated ? 'Open live map' : 'Get started';

  useEffect(() => {
    if (!expanded) return;
    const desktop = window.matchMedia('(min-width: 801px)');
    const closeOnDesktop = () => { if (desktop.matches) setExpanded(false); };
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, [expanded]);

  return (
    <header className="public-header" onKeyDown={(event) => {
      if (event.key === 'Escape' && expanded) {
        setExpanded(false);
        menu.current?.focus();
      }
    }}>
      <a href="#main-content" className="skip-link">Skip to content</a>
      <div className="public-header-inner site-wrap">
        <Brand />
        <button
          ref={menu}
          className="public-menu-toggle"
          type="button"
          aria-expanded={expanded}
          aria-controls="public-navigation"
          aria-label={expanded ? 'Close menu' : 'Open menu'}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        </button>
        <nav id="public-navigation" className="public-nav" data-open={expanded} aria-label="Main navigation">
          <div className="public-nav-links">
            {links.map(({ href, label }) => (
              <Link key={href} href={href} aria-current={pathname === href ? 'page' : undefined} onClick={() => setExpanded(false)}>
                {label}
              </Link>
            ))}
          </div>
          <div className="public-nav-actions">
            {!isAuthenticated && <Link href="/login" onClick={() => setExpanded(false)}>Log in</Link>}
            <Link href={destination} className="site-button site-button-primary" onClick={() => setExpanded(false)}>
              {action} <ArrowUpRight aria-hidden="true" />
            </Link>
          </div>
        </nav>
      </div>
    </header>
  );
}
