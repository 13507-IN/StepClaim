import Link from 'next/link';
import {
  ArrowRight,
  Code2,
  Cpu,
  Database,
  ExternalLink,
  Globe,
  Hexagon,
  Mail,
  MapPin,
  Smartphone,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SiteFooter, GitHubIcon } from '@/components/layout/footer';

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
    <div className="min-h-screen bg-[#0a0d0f] text-white flex flex-col">
      <header className="border-b border-white/10 bg-[#0a0d0f]/95 backdrop-blur sticky top-0 z-40">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <Link href="/" className="flex items-center gap-2.5 font-black tracking-tight text-white">
            <span className="flex h-8 w-8 items-center justify-center bg-[#2dd4bf] text-[#071011] [clip-path:polygon(25%_6%,75%_6%,100%_50%,75%_94%,25%_94%,0_50%)]">
              <Hexagon className="h-4 w-4" />
            </span>
            <span className="text-lg">StepClaim</span>
          </Link>

          <nav className="flex items-center gap-4 text-sm font-medium text-[#a4b1b3]">
            <Link href="/about" className="hover:text-white transition-colors">
              About
            </Link>
            <Link href="/developer" className="text-white font-semibold">
              Developer
            </Link>
            <Link href="/run">
              <Button size="sm" className="rounded-full bg-[#2dd4bf] text-[#071011] font-bold hover:bg-[#14b8a6]">
                Open Map
              </Button>
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-5xl px-5 py-14 space-y-12">
        {/* Developer Profile Hero */}
        <section className="rounded-3xl border border-[#20282b] bg-[#121719] p-6 sm:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
          <div className="space-y-4 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#2dd4bf]/30 bg-[#2dd4bf]/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#2dd4bf]">
              <Code2 className="h-3.5 w-3.5" />
              Creator &amp; Full-Stack Developer
            </span>
            <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white">
              Rishiraj
            </h1>
            <p className="text-sm sm:text-base text-[#a4b1b3] leading-relaxed">
              Hey! I&apos;m Rishiraj, the developer behind <span className="text-white font-semibold">StepClaim</span>. I designed and engineered this platform from the ground up—combining real-time GPS smoothing, Uber H3 spatial indexing, Socket.IO territory battles, Web Push alerts, and a mobile-first PWA experience so outdoor movement feels genuinely fun.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <a
                href="https://github.com/13507-IN"
                target="_blank"
                rel="noreferrer"
              >
                <Button className="rounded-full bg-[#2dd4bf] text-[#071011] font-bold hover:bg-[#14b8a6]">
                  <GitHubIcon className="h-4 w-4 mr-2" />
                  GitHub (@13507-IN)
                  <ExternalLink className="h-3.5 w-3.5 ml-1.5" />
                </Button>
              </a>
              <a
                href="https://github.com/13507-IN/StepClaim"
                target="_blank"
                rel="noreferrer"
              >
                <Button variant="outline" className="rounded-full border-white/15 bg-white/5 text-white hover:bg-white/10">
                  View Source Repo
                </Button>
              </a>
              <a href="mailto:rishirajnatj@gmail.com">
                <Button variant="ghost" className="rounded-full text-[#a4b1b3] hover:text-white">
                  <Mail className="h-4 w-4 mr-2" />
                  rishirajnatj@gmail.com
                </Button>
              </a>
            </div>
          </div>

          <div className="flex flex-col items-center justify-center rounded-2xl border border-[#2dd4bf]/25 bg-[#0b1214] p-6 w-full md:w-56 shrink-0 text-center space-y-2">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#2dd4bf]/15 border border-[#2dd4bf]/40 text-2xl font-black text-[#2dd4bf]">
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
            <Link href="/about" className="text-xs font-semibold text-[#2dd4bf] hover:underline flex items-center gap-1">
              About StepClaim <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {stack.map(({ icon: Icon, label, items }) => (
              <div
                key={label}
                className="rounded-2xl border border-[#20282b] bg-[#121719] p-5 space-y-2.5"
              >
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Icon className="h-4 w-4 text-[#2dd4bf]" />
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
