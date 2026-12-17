'use client';

import Link from 'next/link';
import { Code2, ExternalLink, Hexagon, Info, Mail, MapPin } from 'lucide-react';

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
              <Hexagon className="h-3.5 w-3.5 text-[#2dd4bf]" />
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
    <footer className="border-t border-white/10 bg-[#080b0d] text-[#a4b1b3]">
      <div className="mx-auto max-w-6xl px-5 py-12 sm:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          {/* Brand */}
          <div className="space-y-3 md:col-span-2">
            <Link href="/" className="inline-flex items-center gap-2.5 font-black tracking-tight text-white">
              <span className="flex h-8 w-8 items-center justify-center bg-[#2dd4bf] text-[#071011] [clip-path:polygon(25%_6%,75%_6%,100%_50%,75%_94%,25%_94%,0_50%)]">
                <Hexagon className="h-4 w-4" />
              </span>
              <span className="text-lg">StepClaim</span>
            </Link>
            <p className="max-w-sm text-sm leading-relaxed text-[#949494]">
              Movement makes the map. Turn everyday walks, runs, and rides into real-world hexagonal territory conquest.
            </p>
          </div>

          {/* Explore & About */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-1.5">
              <Info className="h-3.5 w-3.5 text-[#2dd4bf]" />
              About
            </h3>
            <ul className="space-y-2 text-sm">
              <li>
                <Link href="/about" className="hover:text-white transition-colors">
                  About StepClaim
                </Link>
              </li>
              <li>
                <Link href="/demo" className="hover:text-white transition-colors">
                  Interactive Demo
                </Link>
              </li>
              <li>
                <Link href="/run" className="inline-flex items-center gap-1.5 hover:text-white transition-colors">
                  <MapPin className="h-3.5 w-3.5 text-[#2dd4bf]" />
                  Live Map
                </Link>
              </li>
            </ul>
          </div>

          {/* Developer */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-1.5">
              <Code2 className="h-3.5 w-3.5 text-[#2dd4bf]" />
              Developer
            </h3>
            <ul className="space-y-2 text-sm">
              <li>
                <Link href="/developer" className="font-semibold text-[#2dd4bf] hover:underline">
                  Rishiraj (Creator)
                </Link>
              </li>
              <li>
                <a
                  href="https://github.com/13507-IN"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 hover:text-white transition-colors"
                >
                  <GitHubIcon className="h-3.5 w-3.5" />
                  github.com/13507-IN
                </a>
              </li>
              <li>
                <a
                  href="mailto:rishirajnatj@gmail.com"
                  className="inline-flex items-center gap-1.5 hover:text-white transition-colors"
                >
                  <Mail className="h-3.5 w-3.5" />
                  rishirajnatj@gmail.com
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-3 border-t border-white/10 pt-6 text-xs text-[#6f7b7d] sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} StepClaim. Built with passion by Rishiraj.</p>
          <div className="flex items-center gap-4">
            <Link href="/about" className="hover:text-white transition-colors">
              About
            </Link>
            <Link href="/developer" className="hover:text-white transition-colors">
              Developer
            </Link>
            <Link href="/login" className="hover:text-white transition-colors">
              Log in
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
export default SiteFooter;
