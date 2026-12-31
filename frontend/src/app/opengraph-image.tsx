import { ImageResponse } from 'next/og';
import { SITE_URL } from '@/lib/seo';

export const alt =
  'StepClaim — Claim real-world Uber H3 hex territory as you walk, run, or cycle';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const HEX_CLUSTER = [
  { x: 760, y: 120, claimed: false },
  { x: 870, y: 120, claimed: true },
  { x: 980, y: 120, claimed: true },
  { x: 705, y: 215, claimed: true },
  { x: 815, y: 215, claimed: true },
  { x: 925, y: 215, claimed: true },
  { x: 1035, y: 215, claimed: false },
  { x: 760, y: 310, claimed: true },
  { x: 870, y: 310, claimed: true },
  { x: 980, y: 310, claimed: true },
  { x: 815, y: 405, claimed: false },
  { x: 925, y: 405, claimed: true },
];

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          backgroundColor: '#101613',
          backgroundImage:
            'radial-gradient(circle at 82% 38%, rgba(220, 250, 121, 0.16), transparent 48%), radial-gradient(circle at 18% 85%, rgba(45, 212, 191, 0.12), transparent 45%)',
          color: '#f5f6ec',
          padding: '64px 72px',
          fontFamily: 'system-ui, -apple-system, sans-serif',
          position: 'relative',
        }}
      >
        {/* Decorative H3 Hex Grid */}
        <svg
          width="1200"
          height="630"
          viewBox="0 0 1200 630"
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '1200px',
            height: '630px',
          }}
        >
          {HEX_CLUSTER.map((hex, i) => (
            <polygon
              key={i}
              points={`${hex.x},${hex.y - 54} ${hex.x + 47},${hex.y - 27} ${hex.x + 47},${hex.y + 27} ${hex.x},${hex.y + 54} ${hex.x - 47},${hex.y + 27} ${hex.x - 47},${hex.y - 27}`}
              fill={hex.claimed ? 'rgba(220, 250, 121, 0.15)' : 'rgba(27, 36, 30, 0.7)'}
              stroke={hex.claimed ? 'rgba(220, 250, 121, 0.7)' : 'rgba(56, 68, 58, 0.85)'}
              strokeWidth="2.5"
            />
          ))}
        </svg>

        {/* Top Brand Row */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '18px',
          }}
        >
          <svg width="56" height="56" viewBox="0 0 40 40" fill="none">
            <path
              d="M18.3 3.05a3.4 3.4 0 0 1 3.4 0l12.12 7a3.4 3.4 0 0 1 1.7 2.94v14.02a3.4 3.4 0 0 1-1.7 2.94l-12.12 7a3.4 3.4 0 0 1-3.4 0l-12.12-7a3.4 3.4 0 0 1-1.7-2.94V12.99a3.4 3.4 0 0 1 1.7-2.94l12.12-7Z"
              fill="#dcfa79"
            />
            <path
              d="M20 9.0L28.8 14.08V17.95L20 12.87L15.6 15.41L28.8 23.03V25.92L20 31.0L11.2 25.92V22.05L20 27.13L24.4 24.59L11.2 16.97V14.08L20 9.0Z"
              fill="#101613"
            />
          </svg>
          <span
            style={{
              fontSize: '36px',
              fontWeight: 700,
              letterSpacing: '-0.04em',
              color: '#f5f6ec',
            }}
          >
            StepClaim
          </span>
        </div>

        {/* Center Headline */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '20px',
            maxWidth: '640px',
          }}
        >
          <div
            style={{
              display: 'flex',
              fontSize: '72px',
              fontWeight: 700,
              lineHeight: 1.02,
              letterSpacing: '-0.05em',
              color: '#f5f6ec',
            }}
          >
            Claim your neighborhood.
          </div>
          <div
            style={{
              display: 'flex',
              fontSize: '27px',
              lineHeight: 1.4,
              color: '#acb8ae',
            }}
          >
            Turn real-world runs, walks, and rides into live Uber H3 hex territory.
          </div>
        </div>

        {/* Bottom Feature Pills */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '16px',
          }}
        >
          <div
            style={{
              display: 'flex',
              padding: '12px 22px',
              borderRadius: '999px',
              backgroundColor: '#dcfa79',
              color: '#101613',
              fontSize: '20px',
              fontWeight: 700,
            }}
          >
            Uber H3 Res-10 Grid
          </div>
          <div
            style={{
              display: 'flex',
              padding: '12px 22px',
              borderRadius: '999px',
              border: '1px solid #38443a',
              backgroundColor: '#1b241e',
              color: '#f5f6ec',
              fontSize: '20px',
              fontWeight: 600,
            }}
          >
            2x XP Territory Battles
          </div>
          <div
            style={{
              display: 'flex',
              padding: '12px 22px',
              borderRadius: '999px',
              border: '1px solid #38443a',
              backgroundColor: '#1b241e',
              color: '#f5f6ec',
              fontSize: '20px',
              fontWeight: 600,
            }}
          >
            {new URL(SITE_URL).hostname}
          </div>
        </div>
      </div>
    ),
    size,
  );
}
