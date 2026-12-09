'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Crosshair,
  Footprints,
  Hexagon,
  Play,
  Shield,
  Swords,
  Trophy,
  Users,
} from 'lucide-react';

type Player = {
  id: string;
  name: string;
  initials: string;
  color: string;
  startingTerritories: number;
  distance: number;
  status: string;
};

const players: Player[] = [
  { id: 'arjun', name: 'Arjun Mehta', initials: 'AM', color: '#c6f24e', startingTerritories: 7, distance: 6.8, status: 'Defending Lodhi Gardens' },
  { id: 'maya', name: 'Maya Singh', initials: 'MS', color: '#63d8ff', startingTerritories: 6, distance: 5.9, status: 'Pushing toward Khan Market' },
  { id: 'kabir', name: 'Kabir Rao', initials: 'KR', color: '#ffb86b', startingTerritories: 5, distance: 5.2, status: 'Holding the east gate' },
  { id: 'zoya', name: 'Zoya Khan', initials: 'ZK', color: '#f598c4', startingTerritories: 5, distance: 4.7, status: 'On a sunset walk' },
  { id: 'dev', name: 'Dev Shah', initials: 'DS', color: '#b5a6ff', startingTerritories: 4, distance: 4.4, status: 'Taking a river route' },
  { id: 'neha', name: 'Neha Iyer', initials: 'NI', color: '#ff8079', startingTerritories: 3, distance: 3.8, status: 'Claiming a fresh block' },
  { id: 'rohan', name: 'Rohan Das', initials: 'RD', color: '#74d49b', startingTerritories: 3, distance: 3.3, status: 'Building a streak' },
  { id: 'tara', name: 'Tara Bose', initials: 'TB', color: '#efdc72', startingTerritories: 2, distance: 2.9, status: 'Walking the museum loop' },
];

const battleMoments = [
  { time: '18:10', text: 'Maya took one of Arjun’s hexes near Lodhi Road.', winner: 'Maya Singh', swing: '+1 hex', owner: 'maya', previousOwner: 'arjun', hexId: 0 },
  { time: '18:18', text: 'Arjun completed a loop and reclaimed the border hex.', winner: 'Arjun Mehta', swing: '+1 hex', owner: 'arjun', previousOwner: 'maya', hexId: 0 },
  { time: '18:27', text: 'Kabir took a Dev-held place across the eastern path.', winner: 'Kabir Rao', swing: '+1 hex', owner: 'kabir', previousOwner: 'dev', hexId: 4 },
  { time: '18:36', text: 'Zoya captured a contested hex from Tara at the garden edge.', winner: 'Zoya Khan', swing: '+1 hex', owner: 'zoya', previousOwner: 'tara', hexId: 7 },
];

const initialOwnerIds = Array.from(
  { length: Math.max(...players.map((player) => player.startingTerritories)) },
  (_, round) => players
    .filter((player) => player.startingTerritories > round)
    .map((player) => player.id),
).flat();

const hexes = initialOwnerIds.map((owner, index) => ({
  id: index,
  col: index % 7,
  row: Math.floor(index / 7),
  owner,
}));

function playerFor(id: string) {
  return players.find((player) => player.id === id) ?? players[0];
}

export default function DemoPage() {
  const [appliedBattles, setAppliedBattles] = useState(1);
  const boardOwners = useMemo(() => {
    const owners = hexes.map((hex) => hex.owner);
    for (const battle of battleMoments.slice(0, appliedBattles)) {
      if (owners[battle.hexId] === battle.previousOwner) {
        owners[battle.hexId] = battle.owner;
      }
    }
    return owners;
  }, [appliedBattles]);
  const territoryCounts = Object.fromEntries(
    players.map((player) => [player.id, 0]),
  );
  for (const owner of boardOwners) territoryCounts[owner] += 1;

  const latestBattle = battleMoments[Math.max(0, appliedBattles - 1)];
  const nextBattle = battleMoments[appliedBattles];
  const highlightedHexes = useMemo(() => new Set([latestBattle.hexId]), [latestBattle.hexId]);

  const advanceBattle = () => {
    if (nextBattle) setAppliedBattles((current) => current + 1);
  };
  const leaders = [...players].sort((a, b) => territoryCounts[b.id] - territoryCounts[a.id]);

  return (
    <main className="min-h-[100svh] overflow-x-hidden bg-black px-4 pb-10 pt-4 text-white sm:px-6 lg:px-10">
      <div className="mx-auto min-w-0 max-w-6xl">
        <header className="flex min-h-12 items-center justify-between gap-3 border-b border-[#1a1a1a] pb-4">
          <Link href="/" className="inline-flex min-h-11 items-center gap-2 text-sm text-[#b4b4b4] transition hover:text-white">
            <ArrowLeft className="h-4 w-4" />
            Back to StepClaim
          </Link>
          <div className="flex items-center gap-2 text-sm font-semibold">
            <span className="grid h-8 w-8 place-items-center bg-[#c6f24e] text-black [clip-path:polygon(25%_5%,75%_5%,100%_50%,75%_95%,25%_95%,0_50%)]">
              <Hexagon className="h-4 w-4" />
            </span>
            <span className="hidden sm:inline">StepClaim demo</span>
          </div>
        </header>

        <section className="py-7 sm:py-10">
          <p className="text-sm text-[#b4b4b4]">Central Delhi · illustrative game day</p>
          <h1 className="mt-2 max-w-2xl text-2xl font-semibold tracking-tight sm:text-3xl">See who owns the neighbourhood, and why.</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-[#b4b4b4] sm:text-base">
            Eight runners move through the same area. Each completed route claims hexes. When two routes overlap, the newest completed claim wins the hex and starts a battle.
          </p>
        </section>

        <section className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_330px] lg:items-start">
          <div className="min-w-0 bg-[#111] p-4 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-sm font-medium">
                  <Crosshair className="h-4 w-4 text-[#c6f24e]" />
                  Territory board
                </div>
                <p className="mt-1 text-xs text-[#949494]">Each hex is a place someone has earned by moving there.</p>
              </div>
                  <span className="text-xs text-[#b4b4b4]">{hexes.length} places in play</span>
            </div>

            <div className="relative mt-5 overflow-hidden bg-[#080808] p-3 sm:p-6">
              <div className="absolute inset-x-8 top-1/2 h-px bg-[#1a1a1a]" />
              <div className="absolute bottom-8 left-1/2 top-8 w-px bg-[#1a1a1a]" />
              <svg viewBox="0 0 700 460" className="relative z-10 block h-auto min-w-0 max-w-full" role="img" aria-label="Territory map with player-owned hexes">
                <path d="M55 320C160 255 175 160 305 170S485 95 650 135" fill="none" stroke="#383838" strokeWidth="8" strokeLinecap="round" />
                <path d="M95 135C215 205 340 312 625 350" fill="none" stroke="#2a2a2a" strokeWidth="5" strokeLinecap="round" />
                <text x="53" y="105" fill="#949494" fontSize="15">Lodhi Road</text>
                <text x="548" y="405" fill="#949494" fontSize="15">Khan Market</text>
                {hexes.map((hex) => {
                  const owner = playerFor(boardOwners[hex.id]);
                  const x = 105 + hex.col * 78 + (hex.row % 2 ? 39 : 0);
                  const y = 115 + hex.row * 58;
                  const hot = highlightedHexes.has(hex.id);
                  return (
                    <g key={hex.id} transform={`translate(${x} ${y})`}>
                      <polygon
                        points="0,-34 30,-17 30,17 0,34 -30,17 -30,-17"
                        fill={owner.color}
                        fillOpacity={hot ? 0.9 : 0.48}
                        stroke={hot ? '#ffffff' : owner.color}
                        strokeWidth={hot ? 3 : 1.5}
                      />
                      {hot && <circle r="5" fill="#fff" />}
                    </g>
                  );
                })}
              </svg>
              <p className="relative z-10 mt-2 text-xs text-[#949494]">The white-edged place changed hands in the latest update.</p>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-4">
              {players.map((player) => (
                <div key={player.id} className="flex min-w-0 items-center gap-2 text-xs text-[#b4b4b4]">
                  <span className="h-2.5 w-2.5 shrink-0" style={{ backgroundColor: player.color }} />
                  <span className="truncate">{player.name.split(' ')[0]}</span>
                </div>
              ))}
            </div>
          </div>

          <aside className="space-y-4">
            <div className="bg-[#111] p-5">
              <div className="flex items-center gap-2 text-sm font-medium">
                <Swords className="h-4 w-4 text-[#e5a93b]" />
                Daily battle
              </div>
              <p className="mt-4 text-2xl font-semibold tabular-nums">{latestBattle.time}</p>
              <p className="mt-1 text-xs text-[#949494]">{appliedBattles} of {battleMoments.length} updates played today</p>
              <p className="mt-2 text-sm leading-6 text-[#b4b4b4]">{latestBattle.text}</p>
              <div className="mt-4 flex items-center justify-between bg-[#2a2a2a] px-3 py-2 text-sm">
                <span>{latestBattle.winner}</span>
                <span className="font-medium text-[#c6f24e]">{latestBattle.swing}</span>
              </div>
              <button
                type="button"
                onClick={advanceBattle}
                disabled={!nextBattle}
                className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 bg-white px-4 text-sm font-semibold text-black transition hover:bg-[#e6e6e6] active:scale-[0.99] disabled:cursor-default disabled:bg-[#333] disabled:text-[#aaa]"
              >
                <Play className="h-4 w-4" />
                {nextBattle ? `Play next battle · ${nextBattle.time}` : 'All daily updates played'}
              </button>
            </div>

            <div className="bg-[#111] p-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-medium">
                  <Trophy className="h-4 w-4 text-[#c6f24e]" />
                  Today’s leaders
                </div>
                <span className="text-xs text-[#949494]">territories</span>
              </div>
              <ol className="mt-3">
                {leaders.map((player, index) => (
                  <li key={player.id} className="flex min-h-12 items-center gap-3 border-b border-[#1a1a1a] last:border-0">
                    <span className="w-4 text-xs text-[#949494]">{index + 1}</span>
                    <span className="grid h-7 w-7 place-items-center rounded-full text-[10px] font-semibold text-black" style={{ backgroundColor: player.color }}>{player.initials}</span>
                    <span className="min-w-0 flex-1 truncate text-sm">{player.name}</span>
                    <span className="tabular-nums text-sm">{territoryCounts[player.id]}</span>
                  </li>
                ))}
              </ol>
            </div>
          </aside>
        </section>

        <section className="mt-4 grid gap-4 sm:grid-cols-3">
          <div className="bg-[#111] p-5">
            <Users className="h-4 w-4 text-[#b4b4b4]" />
            <p className="mt-4 text-2xl font-semibold tabular-nums">8 active players</p>
            <p className="mt-1 text-sm text-[#b4b4b4]">Everyone shown on the board is out moving today.</p>
          </div>
          <div className="bg-[#111] p-5">
            <Footprints className="h-4 w-4 text-[#b4b4b4]" />
            <p className="mt-4 text-2xl font-semibold tabular-nums">37.0 km moved</p>
            <p className="mt-1 text-sm text-[#b4b4b4]">The total distance of all eight players today.</p>
          </div>
          <div className="bg-[#111] p-5">
            <Shield className="h-4 w-4 text-[#b4b4b4]" />
            <p className="mt-4 text-2xl font-semibold tabular-nums">{hexes.length} hexes owned</p>
            <p className="mt-1 text-sm text-[#b4b4b4]">All places are assigned. Battles transfer a hex from one player to another, so this total stays the same.</p>
          </div>
        </section>

        <section className="mt-4 bg-[#111] p-5 sm:p-6">
          <h2 className="text-base font-semibold">How to read a game day</h2>
          <div className="mt-4 grid gap-4 text-sm leading-6 text-[#b4b4b4] sm:grid-cols-3">
            <p><span className="font-medium text-white">1. Move.</span> Start a walk, run, or ride and StepClaim records a valid route.</p>
            <p><span className="font-medium text-white">2. Claim.</span> Your route passes through hexes, which become your territory.</p>
            <p><span className="font-medium text-white">3. Battle.</span> Reach a rival’s hex later and a completed route can transfer it to you.</p>
          </div>
          <Link href="/register" className="mt-5 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-[#c6f24e] hover:text-white">
            Create an account and claim your first place <ChevronRight className="h-4 w-4" />
          </Link>
        </section>
      </div>
    </main>
  );
}
