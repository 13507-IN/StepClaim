import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteHeader } from '@/components/layout/site-header';
import {
  ArrowRight,
  Code2,
  Cpu,
  Database,
  ExternalLink,
  Globe,
  Mail,
  MapPin,
  Smartphone,
} from 'lucide-react';
import { SiteFooter, GitHubIcon } from '@/components/layout/footer';
import { JsonLd } from '@/components/seo/json-ld';
import { createPageMetadata, SITE_URL } from '@/lib/seo';

export const metadata: Metadata = createPageMetadata({
  title: 'Rishiraj — Developer & Architecture',
  description:
    'Meet Rishiraj, the creator of StepClaim, and explore the full-stack architecture powering Uber H3 spatial indexing, real-time Socket.IO battles, PostGIS, Redis, and Next.js PWA.',
  path: '/developer',
  type: 'profile',
  keywords: [
    'Rishiraj',
    'StepClaim developer',
    'Next.js PostGIS Uber H3 architecture',
    'Fastify Socket.IO geospatial app',
  ],
});

const developerStructuredData = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'ProfilePage',
      '@id': `${SITE_URL}/developer#webpage`,
      url: `${SITE_URL}/developer`,
      name: 'Rishiraj — Developer & Architecture | StepClaim',
      mainEntity: {
        '@type': 'Person',
        name: 'Rishiraj',
        url: `${SITE_URL}/developer`,
        email: 'rishirajnatj@gmail.com',
        sameAs: ['https://github.com/13507-IN'],
        jobTitle: 'Creator & Full-Stack Developer',
      },
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: SITE_URL },
        { '@type': 'ListItem', position: 2, name: 'Developer', item: `${SITE_URL}/developer` },
      ],
    },
  ],
};

export default function DeveloperPage() {
  const stack = [
    {
      icon: Globe,
      label: 'Frontend & PWA',
      items: 'Next.js 16 (Turbopack), React 19, TypeScript, Tailwind CSS, Service Worker + Web Push API',
    },
    {
      icon: MapPin,
      label: 'Geospatial Engine',
      items: 'Leaflet, Uber H3 Resolution-10 Grids, Custom 2D Kalman GPS Smoother & Canvas Video Replay',
    },
    {
      icon: Cpu,
      label: 'Realtime Backend',
      items: 'Fastify, Socket.IO spatial H3 rooms, Web Push VAPID Alerts & Automated Race Scheduler',
    },
    {
      icon: Database,
      label: 'Data & Spatial Storage',
      items: 'PostgreSQL + PostGIS (Supabase), Prisma ORM, Redis Geo & Distributed Capture Locks',
    },
  ];

  return (
    <div className="public-page min-h-svh flex flex-col">
      <JsonLd data={developerStructuredData} />
      <SiteHeader />

      <main id="main-content" tabIndex={-1} className="site-wrap flex-1 py-10 sm:py-16 space-y-12">
        {/* Developer Profile Hero */}
        <section className="rounded-3xl border border-[var(--site-line)] bg-[var(--site-surface)] p-6 sm:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
          <div className="space-y-4 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#dcfa79]/30 bg-[#dcfa79]/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#dcfa79]">
              <Code2 className="h-3.5 w-3.5" />
              Creator &amp; Full-Stack Developer
            </span>
            <h1 className="text-[clamp(2.1rem,6vw,4.5rem)] font-semibold tracking-tight text-white">
              Rishiraj
            </h1>
            <p className="text-sm sm:text-base text-[#a4b1b3] leading-relaxed">
              Hey! I&apos;m Rishiraj, the developer behind <span className="text-white font-semibold">StepClaim</span>. I designed and engineered this platform from the ground up—combining real-time GPS smoothing, Uber H3 spatial indexing, Socket.IO territory battles, Web Push alerts, and a mobile-first PWA experience so outdoor movement feels genuinely fun.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <a href="https://github.com/13507-IN" target="_blank" rel="noreferrer" className="site-button site-button-primary">
                <GitHubIcon />
                GitHub (@13507-IN)
                <ExternalLink aria-hidden="true" />
              </a>
              <a href="https://github.com/13507-IN/StepClaim" target="_blank" rel="noreferrer" className="site-button site-button-secondary">
                View source
              </a>
              <a href="mailto:rishirajnatj@gmail.com" className="site-button site-button-secondary max-w-full">
                <Mail aria-hidden="true" />
                <span className="min-w-0 break-all">rishirajnatj@gmail.com</span>
              </a>
            </div>
          </div>

          <div className="flex flex-col items-center justify-center rounded-2xl border border-[#dcfa79]/25 bg-[#0b1214] p-6 w-full md:w-56 shrink-0 text-center space-y-2">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#dcfa79]/15 border border-[#dcfa79]/40 text-2xl font-black text-[#dcfa79]">
              R
            </div>
            <p className="text-base font-bold text-white">Rishiraj</p>
            <p className="text-xs text-[#949494]">Builder • StepClaim</p>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
              <Smartphone className="h-3 w-3" />
              PWA + Geospatial
            </span>
          </div>
        </section>

        {/* Architecture & Stack Built */}
        <section className="space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-bold tracking-tight text-white">
              How StepClaim Is Built
            </h2>
            <Link href="/about" className="text-xs font-semibold text-[#dcfa79] hover:underline flex items-center gap-1">
              About StepClaim <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {stack.map(({ icon: Icon, label, items }) => (
              <div
                key={label}
                className="rounded-2xl border border-[var(--site-line)] bg-[var(--site-surface)] p-5 space-y-2.5"
              >
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Icon className="h-4 w-4 text-[#dcfa79]" />
                  {label}
                </div>
                <p className="text-xs sm:text-sm text-[#a4b1b3] leading-relaxed">{items}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
