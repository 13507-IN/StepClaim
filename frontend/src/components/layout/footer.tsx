'use client';

import Link from 'next/link';
import { ArrowUpRight, ExternalLink, Hexagon, Mail } from 'lucide-react';
import { Brand } from '@/components/layout/site-header';
import { StepClaimMark } from '@/components/brand/stepclaim-logo';

export function GitHubIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M12 0.3C5.37 0.3 0 5.67 0 12.3c0 5.3 3.44 9.8 8.21 11.39.6.11.82-.26.82-.58 0-.29-.01-1.04-.02-2.04-3.34.73-4.04-1.61-4.04-1.61-.55-1.39-1.34-1.76-1.34-1.76-1.09-.75.08-.73.08-.73 1.2.09 1.84 1.24 1.84 1.24 1.07 1.83 2.81 1.3 3.5.99.11-.78.42-1.3.76-1.6-2.67-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.12-.3-.54-1.52.12-3.18 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.29-1.55 3.3-1.23 3.3-1.23.66 1.66.24 2.88.12 3.18.77.84 1.24 1.91 1.24 3.22 0 4.61-2.81 5.63-5.48 5.92.43.37.81 1.1.81 2.22 0 1.61-.01 2.9-.01 3.29 0 .32.22.7.82.58C20.57 22.1 24 17.6 24 12.3 24 5.67 18.63 0.3 12 0.3Z" />
    </svg>
  );
}

interface SiteFooterProps {
  compact?: boolean;
}

export function SiteFooter({ compact = false }: SiteFooterProps) {
  if (compact) {
    return (
      <footer className="mt-8 border-t border-[#20282b] px-4 py-5 sm:px-6 md:px-10 text-xs text-[#949494]">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-white">
              <StepClaimMark size={18} />
              StepClaim
            </span>
            <span>•</span>
            <span>
              Developed by{' '}
              <Link
                href="/developer"
                className="font-semibold text-[#2dd4bf] hover:underline"
              >
                Rishiraj
              </Link>
            </span>
          </div>

          <nav aria-label="Footer links" className="flex flex-wrap items-center gap-4">
            <Link href="/about" className="hover:text-white transition-colors">
              About
            </Link>
            <Link href="/developer" className="hover:text-white transition-colors">
              Developer
            </Link>
            <a
              href="https://github.com/13507-IN/StepClaim"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 hover:text-white transition-colors"
            >
              <GitHubIcon className="h-3.5 w-3.5" />
              GitHub
              <ExternalLink className="h-3 w-3 opacity-60" />
            </a>
          </nav>
        </div>
      </footer>
    );
  }

  return (
    <footer className="site-footer">
      <div className="site-wrap site-footer-main">
        <div className="site-footer-brand-col">
          <Brand />
          <p className="site-footer-tagline">
            Turn every outdoor run, walk, or ride into claimed Uber H3 resolution-10 territory.
            Track with strict GPS, close loops to sweep tiles, and defend your turf in real time.
          </p>
          <div className="site-footer-builder">
            <span>Crafted by</span>
            <Link href="/developer" className="site-footer-dev-pill">
              Rishiraj <ArrowUpRight aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className="site-footer-columns">
          <nav aria-label="Product navigation" className="site-footer-col">
            <h3>Explore</h3>
            <Link href="/#how-it-works">How it works</Link>
            <Link href="/demo">Interactive demo</Link>
            <Link href="/run">Live map</Link>
            <Link href="/battles">Territory battles</Link>
            <Link href="/leaderboard">Leaderboard</Link>
            <Link href="/dashboard">Dashboard</Link>
          </nav>

          <nav aria-label="Account navigation" className="site-footer-col">
            <h3>Get started</h3>
            <Link href="/register">Create account</Link>
            <Link href="/login">Sign in</Link>
            <Link href="/profile">Your profile</Link>
            <Link href="/settings">Settings</Link>
          </nav>

          <nav aria-label="Project and developer links" className="site-footer-col">
            <h3>Project</h3>
            <Link href="/about">About StepClaim</Link>
            <Link href="/developer">Developer (Rishiraj)</Link>
            <a href="https://github.com/13507-IN/StepClaim" target="_blank" rel="noreferrer">
              <GitHubIcon /> GitHub <ExternalLink className="site-footer-ext" aria-hidden="true" />
            </a>
            <a href="mailto:rishirajnatj@gmail.com">
              <Mail aria-hidden="true" /> Contact
            </a>
          </nav>
        </div>
      </div>

      <div className="site-footer-bottom">
        <div className="site-wrap site-footer-bottom-inner">
          <p>&copy; {new Date().getFullYear()} StepClaim. All rights reserved.</p>
          <p className="site-footer-meta">
            <Hexagon aria-hidden="true" /> Uber H3 Res-10 &middot; GPS Territory Game
          </p>
        </div>
      </div>
    </footer>
  );
}

export default SiteFooter;
