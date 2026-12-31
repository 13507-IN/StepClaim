import { ImageResponse } from 'next/og';
import {
  fetchPublicRun,
  formatDurationCompact,
  formatRunTitle,
} from '@/lib/public-run';

export const alt = 'StepClaim Shared Territory Capture Replay';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default async function SharedRunOpenGraphImage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const run = await fetchPublicRun(id);

  const title = run ? formatRunTitle(run.startTime) : 'Shared Territory Route';
  const username = run ? `@${run.username}` : 'StepClaim Runner';
  const distance = run ? `${run.distance.toFixed(2)} km` : 'GPS Route';
  const hexes = run ? `${run.capturedHexes?.length || 0} hexes` : 'H3 Res-10';
  const duration = run ? formatDurationCompact(run.duration) : 'Capture Replay';
  const xp = run ? `+${run.xpGained} XP` : 'Live Grid';

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          backgroundColor: '#0a0d0f',
          backgroundImage:
            'radial-gradient(circle at 85% 20%, rgba(45, 212, 191, 0.2), transparent 46%), radial-gradient(circle at 15% 85%, rgba(220, 250, 121, 0.14), transparent 44%)',
          color: '#f5f6ec',
          padding: '60px 72px',
          fontFamily: 'system-ui, -apple-system, sans-serif',
        }}
      >
        {/* Brand Row */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <svg width="52" height="52" viewBox="0 0 40 40" fill="none">
              <path
                d="M18.3 3.05a3.4 3.4 0 0 1 3.4 0l12.12 7a3.4 3.4 0 0 1 1.7 2.94v14.02a3.4 3.4 0 0 1-1.7 2.94l-12.12 7a3.4 3.4 0 0 1-3.4 0l-12.12-7a3.4 3.4 0 0 1-1.7-2.94V12.99a3.4 3.4 0 0 1 1.7-2.94l12.12-7Z"
                fill="#dcfa79"
              />
              <path
                d="M20 9.0L28.8 14.08V17.95L20 12.87L15.6 15.41L28.8 23.03V25.92L20 31.0L11.2 25.92V22.05L20 27.13L24.4 24.59L11.2 16.97V14.08L20 9.0Z"
                fill="#101613"
              />
            </svg>
            <span style={{ fontSize: '32px', fontWeight: 700, letterSpacing: '-0.04em' }}>
              StepClaim
            </span>
          </div>
          <div
            style={{
              display: 'flex',
              padding: '10px 20px',
              borderRadius: '999px',
              border: '1px solid rgba(45, 212, 191, 0.35)',
              backgroundColor: 'rgba(45, 212, 191, 0.12)',
              color: '#2dd4bf',
              fontSize: '22px',
              fontWeight: 700,
            }}
          >
            {username}
          </div>
        </div>

        {/* Route Title */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div
            style={{
              display: 'flex',
              fontSize: '68px',
              fontWeight: 800,
              letterSpacing: '-0.04em',
              lineHeight: 1.06,
            }}
          >
            {title}
          </div>
          <div style={{ display: 'flex', fontSize: '26px', color: '#94a3b8' }}>
            Captured on the shared Uber H3 Res-10 territory map
          </div>
        </div>

        {/* Metrics Bar */}
        <div style={{ display: 'flex', gap: '20px' }}>
          {[
            { label: 'Distance', value: distance, accent: '#2dd4bf' },
            { label: 'Territory', value: hexes, accent: '#dcfa79' },
            { label: 'Duration', value: duration, accent: '#38bdf8' },
            { label: 'Reward', value: xp, accent: '#34d399' },
          ].map((stat) => (
            <div
              key={stat.label}
              style={{
                display: 'flex',
                flexDirection: 'column',
                flex: 1,
                padding: '20px 24px',
                borderRadius: '18px',
                backgroundColor: '#131b1e',
                border: '1px solid rgba(255,255,255,0.1)',
                gap: '6px',
              }}
            >
              <span style={{ fontSize: '18px', color: '#94a3b8', fontWeight: 600 }}>
                {stat.label}
              </span>
              <span style={{ fontSize: '32px', color: stat.accent, fontWeight: 800 }}>
                {stat.value}
              </span>
            </div>
          ))}
        </div>
      </div>
    ),
    size,
  );
}
