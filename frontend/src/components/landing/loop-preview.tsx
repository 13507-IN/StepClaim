'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { useInView } from 'framer-motion';
import { Check, Hexagon, Navigation, Pause, Play, RotateCcw } from 'lucide-react';
import { SELF_HEX_COLOR } from '@/lib/player-colors';
import { crossings, interior, metres, track, viewBox } from './lodhi-loop.json';

const rival = crossings[13];
const scenes = [
  { from: 0, to: Math.round(metres * .57), duration: 5100, title: 'Route recorded' },
  { from: 0, to: metres, duration: 9000, title: 'Loop captured' },
  { from: crossings[10].at, to: rival.at + 54, duration: 4000, title: 'Reclaimed · +80 XP' },
];
const fillDelay = 150;
const hold = 3200;

export function LoopPreview({ stage }: { stage: number }) {
  const map = useRef<HTMLDivElement>(null);
  const line = useRef<SVGPolylineElement>(null);
  const marker = useRef<SVGGElement>(null);
  const start = useRef<SVGCircleElement>(null);
  const elapsed = useRef(0);
  const visible = useInView(map, { amount: .3 });
  const [paused, setPaused] = useState(false);
  const [time, setTime] = useState(0);
  const { from, to, duration, title } = scenes[stage];
  const finish = duration + (stage === 1 ? interior.length * fillDelay : 0);

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const applyPreference = () => {
      if (preference.matches) {
        elapsed.current = finish;
        setTime(finish);
        setPaused(true);
      }
    };
    applyPreference();
    preference.addEventListener('change', applyPreference);
    return () => preference.removeEventListener('change', applyPreference);
  }, [finish]);

  useEffect(() => {
    const path = line.current;
    const dot = marker.current;
    const origin = start.current;
    if (!path || !dot || !origin) return;

    const unitsPerMetre = path.getTotalLength() / metres;
    const first = path.getPointAtLength(from * unitsPerMetre);
    origin.setAttribute('cx', String(first.x));
    origin.setAttribute('cy', String(first.y));

    // The stroke and position marker share one distance along the mapped footways.
    const draw = (ms: number) => {
      const travelled = (to - from) * Math.min(ms / duration, 1);
      const p = path.getPointAtLength((from + travelled) * unitsPerMetre);
      path.style.strokeDasharray = `0 ${from} ${travelled} ${metres}`;
      dot.setAttribute('transform', `translate(${p.x} ${p.y})`);
    };

    draw(elapsed.current);
    if (!visible || paused) return;
    let previous = performance.now();
    let frame: number;
    const tick = (now: number) => {
      // Discard long gaps after a tab was in the background.
      elapsed.current += Math.max(0, Math.min(now - previous, 80));
      previous = now;
      if (elapsed.current > finish + hold) elapsed.current = 0;
      if (elapsed.current <= finish + 100) {
        draw(elapsed.current);
        setTime(elapsed.current);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [visible, paused, duration, finish, from, to]);

  const replay = () => {
    elapsed.current = 0;
    setTime(0);
    setPaused(false);
  };

  const distance = (to - from) * Math.min(time / duration, 1);
  const reclaimed = from + distance >= rival.at;
  const crossed = stage === 2 ? crossings : crossings.filter(cell => cell.at <= distance);
  const filled = stage === 2 ? interior.length : stage === 1
    ? Math.max(0, Math.min(interior.length, Math.floor((time - duration) / fillDelay))) : 0;
  const count = crossed.length + filled - Number(stage === 2 && !reclaimed);
  const done = time >= finish;

  return (
    <div ref={map} className="loop-preview" role="group" aria-label="Route replay through Lodhi Gardens, New Delhi">
      <Image src="/images/lodhi-gardens.svg" alt="Light street map of Lodhi Gardens" fill unoptimized />
      <svg viewBox={viewBox} className="loop-animation" data-stage={stage} aria-hidden="true" fill="none">
        <g className="loop-cells" fill={SELF_HEX_COLOR}>
          {crossed.map(cell => (
            <polygon key={cell.points} points={cell.points}
              className={stage === 2 && cell === rival && !reclaimed ? 'rival-cell' : undefined} />
          ))}
          {interior.slice(0, filled).map(points => <polygon key={points} points={points} />)}
        </g>
        <polyline ref={line} className="loop-track" points={track} pathLength={metres}
          stroke={SELF_HEX_COLOR} strokeDasharray={`0 ${metres}`} />
        <circle ref={start} r="13" fill="#22c55e" stroke="white" strokeWidth="5" />
        <g ref={marker}>
          <circle r="34" fill="#38bdf8" fillOpacity=".24" stroke="#0284c7" strokeWidth="2" />
          <circle r="15" fill="#0284c7" stroke="#fff" strokeWidth="5" />
        </g>
      </svg>
      <div className="loop-status">
        {done ? <Check aria-hidden="true" /> : <Navigation aria-hidden="true" />}
        {done ? title : time >= duration ? 'Filling loop' : `${(distance / 1000).toFixed(2)} km`}
      </div>
      <span className="loop-count">
        <Hexagon aria-hidden="true" /> {count} {count === 1 ? 'hex' : 'hexes'}
      </span>
      <div className="loop-controls">
        <button type="button" aria-label={paused ? 'Play route' : 'Pause route'}
          onClick={() => paused && done ? replay() : setPaused(!paused)}>
          {paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
        </button>
        <button type="button" className="loop-replay" aria-label="Replay route" onClick={replay}>
          <RotateCcw aria-hidden="true" />
        </button>
      </div>
      <a className="map-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
        © OpenStreetMap contributors
      </a>
    </div>
  );
}
