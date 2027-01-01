'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowUpRight, Crosshair, Hexagon, Play, RotateCcw } from 'lucide-react';
import { useUserStore } from '@/store/useUserStore';
import { SiteHeader } from '@/components/layout/site-header';
import { SiteFooter } from '@/components/layout/footer';
import { CommunityStats } from '@/components/shared/community-stats';
import { InstallPrompt } from '@/components/pwa/install-prompt';
import { LandingShowcase } from './landing-showcase';
import { TerritoryShader } from './territory-shader';
import './landing.css';

// Project the cells onto the ground independently of the runner’s path.
const route = [
  [40, 426], [100, 363], [220, 363], [280, 300], [400, 300],
  [460, 237], [580, 237], [640, 174], [760, 174],
];

function CaptureTrail() {
  const [replay, setReplay] = useState(0);

  return (
    <div className="capture-trail">
      <svg key={replay} viewBox="0 0 1000 400" fill="none" aria-hidden="true">
        <defs>
          <polygon id="road-hex" points="0,-42 60,-21 60,21 0,42 -60,21 -60,-21" />
          <pattern id="road-grid" width="120" height="126" x="40" y="48" patternUnits="userSpaceOnUse">
            <path d="M0 42L60 21V0M60 21L120 42M0 42V84L60 105V126M60 105L120 84V42"
              stroke="currentColor" strokeOpacity=".4" />
          </pattern>
        </defs>
        <rect className="road-grid" width="100%" height="100%" fill="url(#road-grid)" />
        {route.map(([x, y], index) => (
          <use href="#road-hex" x={x} y={y} key={x} className="road-cell"
            style={{ animationDelay: `${450 + index * 280}ms` }} />
        ))}
        <path className="road-line" pathLength="1"
          d="M40 426 C87 323 170 391 238 345 S290 277 378 296 S433 221 521 232 S602 214 652 186 S717 185 760 174" />
        {[[238, 345], [378, 296], [521, 232], [652, 186]].map(([x, y], index) => (
          <circle key={x} cx={x} cy={y} r="5" className="road-stop"
            style={{ animationDelay: `${1040 + index * 410}ms` }} />
        ))}
        <g transform="translate(760 174)" className="road-finish">
          <circle r="22" className="road-ring" />
          <circle r="10" fill="currentColor" stroke="#152008" strokeWidth="4" />
        </g>
      </svg>
      <button type="button" className="capture-reward" onClick={() => setReplay(replay + 1)}
        aria-label="Replay territory capture for 40 XP">
        <span key={replay} className="reward-content">
          <span className="reward-icon">
            <Hexagon aria-hidden="true" />
            <RotateCcw aria-hidden="true" />
          </span>
          <span>Territory claimed</span><strong>+40 XP</strong>
        </span>
      </button>
    </div>
  );
}

export function HomeLandingClient() {
  const router = useRouter();
  const isAuthenticated = useUserStore((state) => state.isAuthenticated);
  const destination = isAuthenticated ? '/run' : '/register';
  const action = isAuthenticated ? 'Open live map' : 'Start playing';

  useEffect(() => {
    if (!isAuthenticated) return;
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (isStandalone) router.replace('/run');
  }, [isAuthenticated, router]);

  return (
    <div className="stepclaim-site">
      <SiteHeader />
      <main id="main-content" tabIndex={-1}>
        <section className="home-hero" data-enter aria-labelledby="hero-title">
          <div className="hero-scene" data-visual>
            <Image src="/images/run.webp" alt="Runner sprinting past a city skyline at sunset"
              fill preload unoptimized />
            <CaptureTrail />
          </div>
          <div className="site-wrap hero-content">
            <div className="hero-copy">
              <p className="landing-label"><Crosshair aria-hidden="true" /> GPS territory game</p>
              <h1 id="hero-title">
                <span>Claim your</span>{' '}
                <span>territory.</span>
              </h1>
              <p className="hero-intro">
                Run, walk, or cycle to claim real streets on a shared map. Close a loop to capture the whole block.
              </p>
              <div className="hero-actions">
                <Link href={destination} className="site-button site-button-primary">
                  {action} <ArrowUpRight aria-hidden="true" />
                </Link>
                <Link href="/demo" className="site-button site-button-secondary">
                  <Play aria-hidden="true" fill="currentColor" /> Try demo
                </Link>
              </div>
            </div>
            <a className="hero-scroll" href="#how-it-works">
              <span><ArrowDown aria-hidden="true" /></span> Scroll to explore
            </a>
          </div>
        </section>

        <LandingShowcase />

        <section className="home-close" aria-labelledby="close-title">
          <TerritoryShader />
          <div className="site-wrap">
            <CommunityStats variant="landing" />
            <div className="close-copy">
              <h2 id="close-title">Where will you <em>start?</em></h2>
              <p>Open StepClaim on your phone and take a lap around your block.</p>
              <div className="close-actions">
                <Link href={destination} className="site-button site-button-primary">
                  {action} <ArrowUpRight aria-hidden="true" />
                </Link>
                <InstallPrompt inline />
              </div>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
