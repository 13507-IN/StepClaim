'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Bike,
  Footprints,
  Hexagon,
  MapPin,
  Route,
  TrendingUp,
} from 'lucide-react';
import { useUserStore } from '@/store/useUserStore';
import { SiteHeader } from '@/components/layout/site-header';
import { SiteFooter } from '@/components/layout/footer';
import { CommunityStats } from '@/components/shared/community-stats';
import { LandingShowcase } from '@/components/landing/landing-showcase';

const stages = [
  {
    name: 'Track',
    title: 'Record your route',
    description:
      'Choose a run, walk, or ride and use the live map to record your route with GPS.',
    icon: Route,
  },
  {
    name: 'Claim',
    title: 'Capture territory',
    description:
      'Cross a hex on the map to claim it. Other players can take it back on their own routes.',
    icon: Hexagon,
  },
  {
    name: 'Return',
    title: 'Build your streak',
    description:
      'Earn XP as you move and capture hexes. Head out again to keep your streak going.',
    icon: TrendingUp,
  },
];

const mapCells = [
  [13, 64],
  [24, 53],
  [24, 75],
  [35, 42],
  [35, 64],
  [35, 86],
  [46, 31],
  [46, 53],
  [46, 75],
  [57, 42],
  [57, 64],
  [68, 31],
  [68, 53],
  [79, 20],
  [79, 42],
  [90, 31],
];

export function HomeLandingClient() {
  const router = useRouter();
  const isAuthenticated = useUserStore((state) => state.isAuthenticated);
  const [stageIndex, setStageIndex] = useState(1);
  const stage = stages[stageIndex];
  const StageIcon = stage.icon;
  const destination = isAuthenticated ? '/run' : '/register';
  const action = isAuthenticated ? 'Open live map' : 'Create an account';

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
        <section className="home-hero site-wrap" data-enter aria-labelledby="hero-title">
          <div className="home-hero-copy">
            <p className="site-kicker">
              <MapPin aria-hidden="true" /> The GPS territory game
            </p>
            <h1 id="hero-title">
              Claim your
              <br /> <span>neighborhood.</span>
            </h1>
            <p className="home-intro">
              Run, walk, or ride to capture territory on a shared map. Track your routes and see how
              much ground you can hold.
            </p>
            <div className="home-actions">
              <Link href={destination} className="site-button site-button-primary">
                {action} <ArrowUpRight aria-hidden="true" />
              </Link>
              <Link href="#how-it-works" className="site-button site-button-secondary">
                How it works <ArrowDown aria-hidden="true" />
              </Link>
            </div>
            <ul className="home-activities" aria-label="Supported activities">
              <li>
                <Route aria-hidden="true" /> Running
              </li>
              <li>
                <Footprints aria-hidden="true" /> Walking
              </li>
              <li>
                <Bike aria-hidden="true" /> Cycling
              </li>
            </ul>
          </div>
          <div className="hero-photo" data-visual>
            <Image
              src="/images/runner-action.jpg"
              alt="Runner training on an outdoor path"
              fill
              preload
              sizes="(max-width: 800px) 100vw, 50vw"
            />
            <div className="hero-photo-shade" />
            <div className="hero-map-overlay" aria-hidden="true">
              {mapCells.slice(2, 14).map(([x, y], index) => (
                <span
                  key={x + ':' + y}
                  style={{ left: `${x}%`, top: `${y}%` }}
                  data-claimed={index > 2 && index < 9}
                />
              ))}
            </div>
            <Link href="/demo" className="hero-demo-link">
              <span className="hero-demo-icon">
                <Hexagon aria-hidden="true" />
              </span>
              <span>
                <strong>Explore the map</strong>
                <small>Play the interactive demo</small>
              </span>
              <ArrowUpRight aria-hidden="true" />
            </Link>
          </div>
        </section>

        <CommunityStats variant="landing" />

        <section className="home-how" id="how-it-works" tabIndex={-1} aria-labelledby="how-title">
          <div className="site-wrap home-how-grid">
            <div className="home-how-copy">
              <h2 id="how-title">How territory works</h2>
              <div className="stage-switcher" role="group" aria-label="Explore the stages">
                {stages.map(({ name }, index) => (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={stageIndex === index}
                    onClick={() => setStageIndex(index)}
                  >
                    {name}
                  </button>
                ))}
              </div>
              <div aria-live="polite" className="stage-description">
                <h3>{stage.title}</h3>
                <p>{stage.description}</p>
              </div>
              <Link href="/demo" className="site-text-link">
                Try the demo <ArrowRight aria-hidden="true" />
              </Link>
            </div>

            <div className="home-map-preview" data-moment="territory-stages">
              <div className="home-map-header">
                <span>
                  <StageIcon aria-hidden="true" /> {stage.title}
                </span>
                <small>Map preview</small>
              </div>
              <div className="preview-map-grid" aria-hidden="true">
                {mapCells.map(([x, y], index) => (
                  <span
                    key={x + ':' + y}
                    className="preview-hex"
                    style={{ left: `${x}%`, top: `${y}%` }}
                    data-claimed={
                      stageIndex > 0 &&
                      [
                        0,
                        1,
                        4,
                        7,
                        9,
                        11,
                        ...(stageIndex === 2 ? [3, 6, 12, 14] : []),
                      ].includes(index)
                    }
                    data-route={[0, 1, 4, 7, 9, 11].includes(index)}
                  />
                ))}
              </div>
              <div className="map-legend">
                <span /> {stageIndex === 0 ? 'Tracked route' : 'Claimed territory'}
              </div>
            </div>
          </div>
        </section>

        <LandingShowcase destination={destination} />

        <section className="home-close site-wrap" aria-labelledby="close-title">
          <div className="home-close-photo">
            <Image
              src="/images/morning-trail.jpg"
              alt="A sunlit trail through trees"
              fill
              sizes="(max-width: 800px) 100vw, 50vw"
            />
          </div>
          <div className="home-close-copy">
            <h2 id="close-title">Your first route</h2>
            <p>
              Pick a familiar loop or take a new path. Open StepClaim on your phone when you’re
              ready to move.
            </p>
            <Link href={destination} className="site-button site-button-primary">
              {action} <ArrowUpRight aria-hidden="true" />
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
