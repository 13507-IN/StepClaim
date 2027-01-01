'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { LoopPreview } from './loop-preview';
import { ArrowRight, Bike, Check, Footprints, Hexagon, Route, Zap } from 'lucide-react';

const stages = [
  {
    title: 'Track your route',
    detail: 'Start GPS tracking on your phone. Each new hexagon you cross turns yours and earns you 40 XP.',
  },
  {
    title: 'Close the loop',
    detail: 'Follow this 2.1 km loop through Lodhi Gardens. Cross 20 hexes along the paths, then return to the start to claim the four inside.',
  },
  {
    title: 'Take it back',
    detail: 'A rival can cross your territory and take it. Turn on alerts and head back to reclaim a lost hex for 80 XP.',
  },
];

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
          <LoopPreview key={stage} stage={stage} />
        </div>
      </section>
      <ActivityPicker />
    </>
  );
}
