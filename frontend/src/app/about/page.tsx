import Link from 'next/link';
import {
  ArrowRight,
  Compass,
  Film,
  Hexagon,
  MapPin,
  ShieldCheck,
  Swords,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SiteFooter } from '@/components/layout/footer';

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
            <Link href="/about" className="text-white font-semibold">
              About
            </Link>
            <Link href="/developer" className="hover:text-white transition-colors">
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

      <main className="flex-1 mx-auto w-full max-w-5xl px-5 py-14 space-y-14">
        <section className="space-y-5 text-center max-w-3xl mx-auto">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#2dd4bf]/30 bg-[#2dd4bf]/10 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#2dd4bf]">
            <Compass className="h-3.5 w-3.5" />
            About StepClaim
          </span>
          <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-tight">
            Turning real-world movement into a live territory game.
          </h1>
          <p className="text-base text-[#a4b1b3] leading-relaxed">
            StepClaim was built to make walking, running, and cycling feel like an adventure. Instead of just counting kilometers in a spreadsheet, every step claims real ground on a shared city grid, sparks turf battles with nearby runners, and turns your routes into shareable replays.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link href="/run">
              <Button className="rounded-full bg-[#2dd4bf] text-[#071011] font-bold px-6 hover:bg-[#14b8a6]">
                <MapPin className="h-4 w-4 mr-2" />
                Launch Live Map
              </Button>
            </Link>
            <Link href="/developer">
              <Button variant="outline" className="rounded-full border-white/15 bg-white/5 text-white hover:bg-white/10 px-6">
                Meet the Developer
                <ArrowRight className="h-4 w-4 ml-2" />
              </Button>
            </Link>
          </div>
        </section>

        <section className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          {pillars.map(({ icon: Icon, title, desc }) => (
            <div
              key={title}
              className="rounded-2xl border border-[#20282b] bg-[#121719] p-6 space-y-3"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2dd4bf]/15 border border-[#2dd4bf]/30 text-[#2dd4bf]">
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
