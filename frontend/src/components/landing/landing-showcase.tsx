'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { useInView } from 'framer-motion';
import { ArrowRight, Bike, Check, Footprints, Hexagon, Route, RotateCcw, Zap } from 'lucide-react';

const stages = [
  {
    title: 'Track your route',
    detail: 'Start GPS tracking on your phone. Each new hexagon you cross turns yours and earns you 40 XP.',
    result: 'Route recorded',
  },
  {
    title: 'Close the loop',
    detail: 'Circle a park or a city block and return to your starting point. You capture the hexagons inside, too.',
    result: 'Loop captured',
  },
  {
    title: 'Take it back',
    detail: 'A rival can cross your territory and take it. Turn on alerts and head back to reclaim a lost hex for 80 XP.',
    result: 'Hex reclaimed · +80 XP',
  },
];

const perimeter = [
  [156, 300], [192, 237], [228, 174], [300, 174], [372, 174], [408, 237],
  [444, 300], [408, 363], [372, 426], [300, 426], [228, 426], [192, 363],
];
const interior = [
  [228, 300], [264, 237], [336, 237], [372, 300], [336, 363], [264, 363], [300, 300],
];

function LoopPreview({ stage }: { stage: number }) {
  const map = useRef<HTMLDivElement>(null);
  const visible = useInView(map, { once: true, amount: 0.35 });
  const [replay, setReplay] = useState(0);
  const route = stage === 0 ? perimeter.slice(0, 8) : [...perimeter, perimeter[0]];

  return (
    <div ref={map} className="loop-preview" data-visible={visible}>
      {/* The square crop needs the full height of a 16:9 source. */}
      <Image fill src="/images/city.webp" sizes="(max-width: 640px) 165vw, (orientation: portrait) 1080px, (max-width: 1440px) 90vw, 1280px"
        alt="An aerial view of city blocks at dusk" />
      <div className="loop-animation" key={stage + '-' + replay} data-stage={stage}>
        <svg viewBox="0 0 600 600" fill="none" aria-hidden="true">
          <defs>
            <polygon id="city-hex" points="0,-41 35,-20 35,20 0,41 -35,20 -35,-20" />
            <pattern id="city-grid" width="72" height="126" x="12" y="48" patternUnits="userSpaceOnUse">
              <path d="M0 42L36 21V0M36 21L72 42M0 42V84L36 105V126M36 105L72 84V42"
                stroke="white" strokeOpacity=".34" strokeWidth="1.5" />
            </pattern>
          </defs>
          <rect width="600" height="600" fill="url(#city-grid)" />
          {route.slice(0, stage === 0 ? route.length : -1).map(([x, y], i) => (
            <use key={i} x={x} y={y} href="#city-hex" className="city-cell"
              style={{ animationDelay: `${i * 150}ms` }} />
          ))}
          {stage !== 0 && interior.map(([x, y], i) => (
            <use key={i} x={x} y={y} href="#city-hex" className="city-cell inside-cell"
              style={{ animationDelay: `${1800 + i * 60}ms` }} />
          ))}
          <polyline points={route.join(' ')} className="city-route" pathLength="1"
            style={{ animationDuration: `${(route.length - 1) * 150}ms` }} />
          <circle cx="156" cy="300" r="9" fill="currentColor" stroke="white" strokeWidth="3" />
          {stage === 2 && <use href="#city-hex" x="300" y="300" className="rival-cell" />}
        </svg>
        <span className="loop-result"><Check aria-hidden="true" /> {stages[stage].result}</span>
      </div>
      <button type="button" className="loop-replay" onClick={() => setReplay(replay + 1)}>
        <RotateCcw aria-hidden="true" /> Replay
      </button>
    </div>
  );
}

const activities = [
  { label: 'Running', image: 'stride', rate: 10, icon: Route },
  { label: 'Walking', image: 'walk', rate: 5, icon: Footprints },
  { label: 'Cycling', image: 'cycle', rate: 7, icon: Bike },
];

function ActivityPicker() {
  const [selected, setSelected] = useState(0);
  const [distance, setDistance] = useState(3);
  const activity = activities[selected];

  return (
    <section className="home-activities" aria-labelledby="activities-title" id="activities">
      <div className="site-wrap">
        <p className="landing-label"><Zap aria-hidden="true" /> Distance XP</p>
        <h2 id="activities-title">Pick your pace.</h2>
        <div className="activity-options" role="group" aria-label="Choose an activity">
          {activities.map(({ label, image, rate, icon: Icon }, index) => (
            <button type="button" key={label} aria-pressed={selected === index}
              onClick={() => setSelected(index)}>
              <Image src={`/images/${image}.webp`} alt="" fill
                sizes="(max-width: 640px) 100vw, (max-width: 1400px) max(33vw, 42svh), 430px" />
              <span className="activity-icon"><Icon aria-hidden="true" /></span>
              <span className="activity-info">{label}<small>{rate} XP per 100 m</small></span>
              <Check className="activity-check" aria-hidden="true" />
            </button>
          ))}
        </div>
        <div className="distance-control">
          <label htmlFor="distance">Route length <b>{distance} km</b></label>
          <input id="distance" type="range" min="1" max="20" value={distance}
            aria-valuetext={`${distance} kilometers`}
            onChange={(event) => setDistance(Number(event.target.value))} />
          <output htmlFor="distance">
            {activity.label} <strong key={selected}>+{activity.rate * distance * 10} XP</strong>
          </output>
        </div>
      </div>
    </section>
  );
}

export function LandingShowcase() {
  const [stage, setStage] = useState(1);

  return (
    <>
      <section className="home-how" id="how-it-works" tabIndex={-1} aria-labelledby="how-title">
        <div className="site-wrap">
          <div>
            <p className="landing-label"><Hexagon aria-hidden="true" /> How it works</p>
            <h2 id="how-title">From route to territory.</h2>
            <div className="stage-options" role="group" aria-label="Explore territory capture">
              {stages.map(({ title, detail }, index) => (
                <button type="button" key={title} onClick={() => setStage(index)}
                  aria-pressed={stage === index}>
                  <span>0{index + 1}</span>
                  <span>{title}<small>{detail}</small></span>
                </button>
              ))}
            </div>
            <Link href="/demo" className="map-link">
              Explore the demo map <ArrowRight aria-hidden="true" />
            </Link>
          </div>
          <LoopPreview stage={stage} />
        </div>
      </section>
      <ActivityPicker />
    </>
  );
}
