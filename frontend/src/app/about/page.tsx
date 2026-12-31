import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteHeader } from '@/components/layout/site-header';
import {
  ArrowRight,
  Compass,
  Film,
  Hexagon,
  MapPin,
  ShieldCheck,
  Swords,
} from 'lucide-react';
import { SiteFooter } from '@/components/layout/footer';
import { JsonLd } from '@/components/seo/json-ld';
import { createPageMetadata, SITE_URL } from '@/lib/seo';

export const metadata: Metadata = createPageMetadata({
  title: 'About — H3 Hex Turf & Strict GPS Gameplay',
  description:
    'Learn how StepClaim turns walking, running, and cycling into fair real-world territory battles using Uber H3 resolution-10 grids, 2D Kalman GPS smoothing, 2x XP bounties, and animated Capture Replays.',
  path: '/about',
  keywords: [
    'About StepClaim',
    'Uber H3 resolution 10',
    '2D Kalman GPS filter',
    'fitness territory conquest',
  ],
});

const aboutStructuredData = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'AboutPage',
      '@id': `${SITE_URL}/about#webpage`,
      url: `${SITE_URL}/about`,
      name: 'About StepClaim',
      description:
        'How StepClaim maps runs, walks, and rides onto Uber H3 resolution-10 territory grids.',
      isPartOf: { '@id': `${SITE_URL}/#website` },
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: SITE_URL },
        { '@type': 'ListItem', position: 2, name: 'About', item: `${SITE_URL}/about` },
      ],
    },
    {
      '@type': 'FAQPage',
      mainEntity: [
        {
          '@type': 'Question',
          name: 'How big is a StepClaim territory hex?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'StepClaim uses Uber H3 Resolution-10 hexagonal cells with ~76 meter edges (~15,048 square meters per cell), snapping streets, parks, and trails into a clean shared grid.',
          },
        },
        {
          '@type': 'Question',
          name: 'How does StepClaim keep GPS tracking fair?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'StepClaim uses strict Precise Location gating, a 2D Kalman GPS smoother, and velocity checks so real footsteps, runs, and rides stay accurate and protected against spoofing.',
          },
        },
        {
          '@type': 'Question',
          name: 'What happens when another player steals my hex?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'StepClaim sends a Web Push battle alert and activates a 2x XP Reclaim Bounty so you earn double XP when you win your territory back.',
          },
        },
      ],
    },
  ],
};

export default function AboutPage() {
  const pillars = [
    {
      icon: Hexagon,
      title: 'H3 Hexagonal Turf',
      desc: 'Powered by Uber H3 Resolution-10 cells (~76m edges), every street, park, and trail snaps cleanly into compact territory hexes without overlapping polygons.',
    },
    {
      icon: ShieldCheck,
      title: 'Strict Precise GPS',
      desc: 'Built with a 2D Kalman GPS smoother, speed limits, and strict Precise Location gating so real footsteps and runs stay fair.',
    },
    {
      icon: Swords,
      title: 'Territory Battles & 2x XP',
      desc: 'When a rival steals your home hex, you get an instant Web Push alert and a 2x XP Reclaim Bounty to win it back.',
    },
    {
      icon: Film,
      title: 'Animated Capture Replay',
      desc: 'Turn every completed outing into an animated route + hex-flip video card you can share straight to Instagram Stories or WhatsApp.',
    },
  ];

  return (
    <div className="public-page min-h-svh flex flex-col">
      <JsonLd data={aboutStructuredData} />
      <SiteHeader />

      <main id="main-content" tabIndex={-1} className="site-wrap flex-1 py-10 sm:py-16 space-y-14">
        <section className="space-y-5 text-center max-w-3xl mx-auto">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#dcfa79]/30 bg-[#dcfa79]/10 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#dcfa79]">
            <Compass className="h-3.5 w-3.5" />
            About StepClaim
          </span>
          <h1 className="text-[clamp(2.1rem,6vw,4.5rem)] font-semibold tracking-tight leading-tight">
            Turning real-world movement into a live territory game.
          </h1>
          <p className="text-base text-[#a4b1b3] leading-relaxed">
            StepClaim was built to make walking, running, and cycling feel like an adventure. Instead of just counting kilometers in a spreadsheet, every step claims real ground on a shared city grid, sparks turf battles with nearby runners, and turns your routes into shareable replays.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link href="/run" className="site-button site-button-primary">
              <MapPin aria-hidden="true" />
              Open live map
            </Link>
            <Link href="/developer" className="site-button site-button-secondary">
              Meet the developer
              <ArrowRight aria-hidden="true" />
            </Link>
          </div>
        </section>

        <section className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          {pillars.map(({ icon: Icon, title, desc }) => (
            <div
              key={title}
              className="rounded-2xl border border-[var(--site-line)] bg-[var(--site-surface)] p-6 space-y-3"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#dcfa79]/15 border border-[#dcfa79]/30 text-[#dcfa79]">
                <Icon className="h-5 w-5" />
              </div>
              <h2 className="text-lg font-bold text-white">{title}</h2>
              <p className="text-sm text-[#a4b1b3] leading-relaxed">{desc}</p>
            </div>
          ))}
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
