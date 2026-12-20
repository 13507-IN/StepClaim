'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  ArrowUpRight,
  BellRing,
  Bike,
  Compass,
  Film,
  Footprints,
  Hexagon,
  Layers,
  Play,
  RotateCcw,
  Route,
  ShieldCheck,
  Smartphone,
  Target,
  Volume2,
  Zap,
} from 'lucide-react';
import { TerritoryShader } from '@/components/landing/territory-shader';

type ActivityModeKey = 'walk' | 'run' | 'cycle';

interface ActivityMode {
  key: ActivityModeKey;
  label: string;
  xpRate: string;
  speedRange: string;
  summary: string;
  highlight: string;
  loopIndices: number[];
  pathPoints: string;
}

const ACTIVITY_MODES: ActivityMode[] = [
  {
    key: 'walk',
    label: 'Walk',
    xpRate: '5 XP / 100m',
    speedRange: 'Calibrated stride',
    summary:
      'Turn daily neighborhood walks into steady territory holds. Every ~76m H3 hex flips as you cross it, and closed park loops sweep the interior automatically.',
    highlight: 'Ideal for dense residential blocks & daily streak maintenance',
    loopIndices: [2, 3, 7, 11, 10, 6],
    pathPoints: '34,26 52,26 68,46 58,72 34,72 24,46 34,26',
  },
  {
    key: 'run',
    label: 'Run',
    xpRate: '10 XP / 100m',
    speedRange: 'Maximum XP multiplier',
    summary:
      'Claim contested territory at full pace. Runs earn double distance XP over walks and trigger instant 1 km voice & vibration milestones without checking your screen.',
    highlight: 'Best for fast loop captures & 2x XP rival reclaims',
    loopIndices: [1, 2, 3, 8, 12, 11, 10, 5, 6, 7],
    pathPoints: '22,26 50,22 76,34 80,62 56,78 28,74 18,48 22,26',
  },
  {
    key: 'cycle',
    label: 'Cycle',
    xpRate: '7 XP / 100m',
    speedRange: 'Anti-spoof speed guard',
    summary:
      'Cover long greenways and waterfront corridors in a single ride. Kalman GPS smoothing keeps fast turns locked accurately onto resolution-10 hex corridors.',
    highlight: 'Built for multi-kilometer routes & cross-district chains',
    loopIndices: [0, 1, 2, 3, 4, 9, 13, 12, 8, 7, 6],
    pathPoints: '14,24 44,20 78,24 88,52 72,78 44,74 28,50 14,24',
  },
];

// Coordinates (%) for a clean 14-cell H3-inspired cluster inside the loop simulator
const SIM_HEXES: Array<{ id: number; x: number; y: number; interior?: boolean }> = [
  { id: 0, x: 18, y: 26 },
  { id: 1, x: 34, y: 22 },
  { id: 2, x: 50, y: 26 },
  { id: 3, x: 66, y: 22 },
  { id: 4, x: 82, y: 28 },
  { id: 5, x: 24, y: 49 },
  { id: 6, x: 42, y: 49, interior: true },
  { id: 7, x: 58, y: 49, interior: true },
  { id: 8, x: 76, y: 52 },
  { id: 9, x: 84, y: 74 },
  { id: 10, x: 34, y: 74 },
  { id: 11, x: 52, y: 74 },
  { id: 12, x: 68, y: 76 },
  { id: 13, x: 78, y: 64 },
];

const TECH_PILLARS = [
  {
    icon: Hexagon,
    eyebrow: 'Spatial Grid',
    title: 'Uber H3 Resolution 10',
    description:
      'Street-scale ~76m hex edges (~15,048 m² per cell) turn individual parks, campuses, and intersections into contested turf.',
  },
  {
    icon: Target,
    eyebrow: 'Perimeter Logic',
    title: 'Enclosed Loop Flood-Fill',
    description:
      'Close a loop around any block or trail and StepClaim automatically fills and claims every interior hex inside your polygon.',
  },
  {
    icon: ShieldCheck,
    eyebrow: 'Signal Integrity',
    title: '2D Kalman GPS & Strict Lock',
    description:
      'Smooths urban GPS drift in real time while verifying precise location accuracy and realistic movement velocity.',
  },
  {
    icon: BellRing,
    eyebrow: 'Rivalry Alerts',
    title: '2x XP Reclaim Notifications',
    description:
      'Receive targeted Web Push alerts when a rival steals your home hex, with a +80 XP bounty waiting if you take it back.',
  },
  {
    icon: Film,
    eyebrow: 'Shareable Proof',
    title: 'Animated Capture Replays',
    description:
      'Generate 4:5 Feed and 9:16 Story route + hex-flip video cards straight from your run summary for WhatsApp or Instagram.',
  },
  {
    icon: Smartphone,
    eyebrow: 'Mobile First',
    title: 'Installable PWA & Audio Cues',
    description:
      'Add to your home screen to launch directly on the live map with spoken 1 km distance splits and haptic hex-capture pulses.',
  },
];

const SESSION_TIMELINE = [
  {
    time: '00:00',
    title: 'Acquire exact GPS lock',
    detail:
      'StepClaim verifies high-accuracy geolocation and loads nearby H3 resolution-10 claims over the live dark or satellite map.',
    badge: 'Live Socket Sync',
  },
  {
    time: '07:45',
    title: 'Cross tiles & seal the loop',
    detail:
      'Every fresh hex grants +40 XP (+80 XP for reclaiming a rival tile). Closing your path sweeps every enclosed interior hex in one burst.',
    badge: 'Loop Fill +80 XP',
  },
  {
    time: '19:20',
    title: 'Save & share your Capture Replay',
    detail:
      'Finish your route to store steps, calories, streaks, and an animated hex-flip video replay ready to share with friends.',
    badge: '4:5 & 9:16 Export',
  },
];

const REPLAY_FRAMES = [
  { step: '01', label: 'Trailhead entered', xp: '+40 XP', hexes: 3 },
  { step: '02', label: 'Rival hex flipped (2x)', xp: '+120 XP', hexes: 7 },
  { step: '03', label: 'Closed loop swept', xp: '+280 XP', hexes: 12 },
];

export function LandingShowcase({ destination }: { destination: string }) {
  const [activeModeKey, setActiveModeKey] = useState<ActivityModeKey>('run');
  const [replaySeed, setReplaySeed] = useState(0);
  const [replayStep, setReplayStep] = useState(2);

  const activeMode =
    ACTIVITY_MODES.find((mode) => mode.key === activeModeKey) ?? ACTIVITY_MODES[1];

  useEffect(() => {
    const timer = setInterval(() => {
      setReplayStep((prev) => (prev + 1) % REPLAY_FRAMES.length);
    }, 2800);
    return () => clearInterval(timer);
  }, []);

  const currentReplay = REPLAY_FRAMES[replayStep];

  return (
    <MotionConfig reducedMotion="user">
      {/* Section 1: Interactive Movement Modes + Animated Loop Capture Simulator */}
      <section className="home-engine" aria-labelledby="engine-title">
        <div className="site-wrap home-engine-grid">
          <motion.div
            className="home-engine-copy"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.45, ease: 'easeOut' }}
          >
            <p className="site-kicker">
              <Compass aria-hidden="true" /> Movement &amp; Loop Engine
            </p>
            <h2 id="engine-title" className="section-heading">
              Every pace shapes the map.
            </h2>
            <p className="section-lead">
              Choose how you move. StepClaim calibrates XP rewards, stride step counts, and Kalman
              route smoothing to your activity—then fills enclosed loops automatically.
            </p>

            <div className="mode-tabs" role="tablist" aria-label="Movement modes">
              {ACTIVITY_MODES.map((mode) => {
                const Icon =
                  mode.key === 'walk' ? Footprints : mode.key === 'run' ? Route : Bike;
                const selected = mode.key === activeModeKey;
                return (
                  <button
                    key={mode.key}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    className="mode-tab-btn"
                    data-active={selected}
                    onClick={() => {
                      setActiveModeKey(mode.key);
                      setReplaySeed((s) => s + 1);
                    }}
                  >
                    <Icon aria-hidden="true" />
                    <span>{mode.label}</span>
                  </button>
                );
              })}
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={activeMode.key}
                className="mode-detail-card"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.24 }}
              >
                <div className="mode-metrics-row">
                  <span className="mode-badge-accent">{activeMode.xpRate}</span>
                  <span className="mode-badge-muted">{activeMode.speedRange}</span>
                </div>
                <p className="mode-summary">{activeMode.summary}</p>
                <p className="mode-highlight">
                  <Zap aria-hidden="true" /> {activeMode.highlight}
                </p>
              </motion.div>
            </AnimatePresence>
          </motion.div>

          <motion.div
            className="engine-stage-card"
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.5, delay: 0.08 }}
          >
            <div className="engine-stage-bar">
              <div className="engine-stage-title">
                <Layers aria-hidden="true" />
                <span>H3 Res-10 Loop Simulator</span>
              </div>
              <button
                type="button"
                className="engine-replay-btn"
                onClick={() => setReplaySeed((s) => s + 1)}
              >
                <RotateCcw aria-hidden="true" /> Replay sweep
              </button>
            </div>

            <div className="engine-canvas" aria-hidden="true">
              <div className="engine-grid-bg" />

              {SIM_HEXES.map((hex, idx) => {
                const isClaimed = activeMode.loopIndices.includes(hex.id);
                const delay = isClaimed ? (idx % 6) * 0.14 + (hex.interior ? 0.45 : 0.1) : 0;
                return (
                  <motion.span
                    key={`${activeMode.key}-${replaySeed}-${hex.id}`}
                    className="sim-hex"
                    style={{ left: `${hex.x}%`, top: `${hex.y}%` }}
                    data-claimed={isClaimed}
                    data-interior={Boolean(hex.interior && isClaimed)}
                    initial={{ scale: 0.85, opacity: 0.45 }}
                    animate={{
                      scale: isClaimed ? [0.9, 1.07, 1] : 1,
                      opacity: isClaimed ? 1 : 0.42,
                    }}
                    transition={{
                      duration: 0.48,
                      delay,
                      ease: 'easeOut',
                    }}
                  />
                );
              })}

              <svg
                key={`path-${activeMode.key}-${replaySeed}`}
                className="engine-route-svg"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
              >
                <motion.polyline
                  points={activeMode.pathPoints}
                  fill="none"
                  stroke="#dcfa79"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={{ pathLength: 0, opacity: 0.3 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ duration: 1.45, ease: 'easeInOut' }}
                />
              </svg>
            </div>

            <div className="engine-stage-footer">
              <span>
                <i className="legend-dot legend-dot-accent" /> Tracked route + perimeter hexes
              </span>
              <span>
                <i className="legend-dot legend-dot-fill" /> Auto-filled interior (~15,048 m²/hex)
              </span>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Section 2: Topographic Territory Shader + Territory Battles + Capture Replay */}
      <section className="home-battles-band" aria-labelledby="battles-title">
        <TerritoryShader className="home-shader-canvas" />
        <div className="home-shader-scrim" aria-hidden="true" />

        <div className="site-wrap home-battles-grid">
          <motion.div
            className="home-battles-copy"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.45 }}
          >
            <p className="site-kicker">
              <BellRing aria-hidden="true" /> Live Territory Battles
            </p>
            <h2 id="battles-title" className="section-heading">
              Defend your turf. Share the flip.
            </h2>
            <p className="section-lead">
              Your neighborhood map stays alive between runs. When a nearby runner captures one of
              your hexes, StepClaim dispatches a Web Push alert with a 2× reclaim bounty—and packs
              every session into an animated Capture Replay card.
            </p>

            <div className="battle-feed-stack" aria-live="polite">
              <motion.div
                className="battle-alert-pill"
                animate={{ y: [0, -3, 0] }}
                transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
              >
                <span className="battle-alert-dot" aria-hidden="true" />
                <div>
                  <strong>Rival entered your Civic Loop</strong>
                  <small>Reclaim flipped hexes within 24h for +80 XP (2× bounty)</small>
                </div>
              </motion.div>

              <div className="replay-preview-card">
                <div className="replay-preview-head">
                  <span className="replay-chip">
                    <Play aria-hidden="true" /> Capture Replay
                  </span>
                  <small>4:5 Feed &amp; 9:16 Story</small>
                </div>
                <div className="replay-preview-body">
                  <div>
                    <span className="replay-step-code">STEP {currentReplay.step}</span>
                    <strong>{currentReplay.label}</strong>
                  </div>
                  <div className="replay-step-stats">
                    <span>{currentReplay.hexes} hexes</span>
                    <b>{currentReplay.xp}</b>
                  </div>
                </div>
                <div className="replay-progress-track" aria-hidden="true">
                  {REPLAY_FRAMES.map((frame, i) => (
                    <span key={frame.step} data-active={i <= replayStep} />
                  ))}
                </div>
              </div>
            </div>

            <div className="home-actions">
              <Link href={destination} className="site-button site-button-primary">
                Launch live map <ArrowUpRight aria-hidden="true" />
              </Link>
              <Link href="/demo" className="site-button site-button-secondary">
                Try interactive demo <ArrowUpRight aria-hidden="true" />
              </Link>
            </div>
          </motion.div>

          <motion.div
            className="home-mockup-stage"
            initial={{ opacity: 0, scale: 0.96 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
          >
            <div className="mockup-frame">
              <Image
                src="/images/phone-mockup.png"
                alt="StepClaim mobile live territory map screen"
                width={520}
                height={900}
                sizes="(max-width: 800px) 80vw, 420px"
              />
            </div>
          </motion.div>
        </div>
      </section>

      {/* Section 3: Precision Tech & Feature Architecture Bento */}
      <section className="home-tech-band" aria-labelledby="tech-title">
        <div className="site-wrap">
          <motion.div
            className="home-section-intro"
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.4 }}
          >
            <p className="site-kicker">
              <Volume2 aria-hidden="true" /> Built for the street
            </p>
            <h2 id="tech-title" className="section-heading">
              Serious spatial tech under a fast mobile shell.
            </h2>
          </motion.div>

          <div className="tech-bento-grid">
            {TECH_PILLARS.map((pillar, index) => {
              const Icon = pillar.icon;
              return (
                <motion.article
                  key={pillar.title}
                  className="tech-card"
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{ duration: 0.38, delay: index * 0.05 }}
                >
                  <div className="tech-card-top">
                    <span className="tech-card-icon">
                      <Icon aria-hidden="true" />
                    </span>
                    <span className="tech-card-eyebrow">{pillar.eyebrow}</span>
                  </div>
                  <h3>{pillar.title}</h3>
                  <p>{pillar.description}</p>
                </motion.article>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section 4: Light Contrast Session Timeline */}
      <section className="home-journey-band" aria-labelledby="journey-title">
        <div className="site-wrap home-journey-grid">
          <motion.div
            className="home-journey-copy"
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.42 }}
          >
            <p className="journey-kicker">One loop, start to share</p>
            <h2 id="journey-title" className="section-heading journey-heading">
              Out the door in one tap.
            </h2>
            <p className="journey-lead">
              Signed-in PWA users land straight onto the live map—no menus in the way when your
              shoes are already laced.
            </p>
            <Link href={destination} className="site-text-link">
              Start claiming territory <ArrowUpRight aria-hidden="true" />
            </Link>
          </motion.div>

          <ol className="journey-timeline">
            {SESSION_TIMELINE.map((item, idx) => (
              <motion.li
                key={item.time}
                className="journey-step"
                initial={{ opacity: 0, x: 16 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.38, delay: idx * 0.09 }}
              >
                <div className="journey-step-rail" aria-hidden="true">
                  <span>{item.time}</span>
                </div>
                <div className="journey-step-card">
                  <div className="journey-step-head">
                    <h3>{item.title}</h3>
                    <span className="journey-badge">{item.badge}</span>
                  </div>
                  <p>{item.detail}</p>
                </div>
              </motion.li>
            ))}
          </ol>
        </div>
      </section>
    </MotionConfig>
  );
}
