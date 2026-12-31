import type { Metadata } from 'next';
import { SharedRunClient } from '@/app/share/[id]/shared-run-client';
import { JsonLd } from '@/components/seo/json-ld';
import {
  fetchPublicRun,
  formatDurationCompact,
  formatRunTitle,
} from '@/lib/public-run';
import { createPageMetadata, SITE_URL } from '@/lib/seo';

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const run = await fetchPublicRun(id);

  if (!run) {
    return createPageMetadata({
      title: 'Shared Territory Route',
      description:
        'View a shared StepClaim territory capture replay, distance splits, and H3 hex map.',
      path: `/share/${id}`,
      type: 'article',
      includeDefaultOgImage: false,
    });
  }

  const runTitle = formatRunTitle(run.startTime);
  const hexCount = run.capturedHexes?.length || 0;
  const durationText = formatDurationCompact(run.duration);

  return createPageMetadata({
    title: `@${run.username} — ${runTitle} (${run.distance.toFixed(2)} km)`,
    description: `@${run.username} covered ${run.distance.toFixed(2)} km in ${durationText}, claimed ${hexCount} H3 territory hexes, and earned +${run.xpGained} XP on StepClaim.`,
    path: `/share/${id}`,
    type: 'article',
    includeDefaultOgImage: false,
  });
}

export default async function PublicSharedRunPage({ params }: PageProps) {
  const { id } = await params;
  const initialRun = await fetchPublicRun(id);

  const structuredData = initialRun
    ? {
        '@context': 'https://schema.org',
        '@type': 'ExerciseAction',
        name: `${formatRunTitle(initialRun.startTime)} by @${initialRun.username}`,
        url: `${SITE_URL}/share/${id}`,
        agent: {
          '@type': 'Person',
          name: `@${initialRun.username}`,
        },
        distance: {
          '@type': 'QuantitativeValue',
          value: Number(initialRun.distance.toFixed(2)),
          unitCode: 'KMT',
        },
      }
    : null;

  return (
    <>
      {structuredData && <JsonLd data={structuredData} />}
      <SharedRunClient runId={id} initialRun={initialRun} />
    </>
  );
}
