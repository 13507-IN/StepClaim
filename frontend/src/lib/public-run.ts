import { cache } from 'react';
import { BACKEND_URL } from '@/lib/seo';
import type { PublicRunDetailItem } from '@/services/run.api';

export const fetchPublicRun = cache(
  async (id: string): Promise<PublicRunDetailItem | null> => {
    if (!id) return null;
    try {
      const response = await fetch(
        `${BACKEND_URL}/api/v1/runs/public/${encodeURIComponent(id)}`,
        {
          next: { revalidate: 60 },
          signal: AbortSignal.timeout(2500),
        },
      );
      if (!response.ok) return null;
      const json = (await response.json()) as {
        success?: boolean;
        data?: PublicRunDetailItem;
      };
      return json?.success && json.data ? json.data : null;
    } catch {
      return null;
    }
  },
);

export function formatRunTitle(startTime: string): string {
  const hour = new Date(startTime).getHours();
  if (hour >= 5 && hour < 12) return 'Morning Run';
  if (hour >= 12 && hour < 17) return 'Afternoon Activity';
  if (hour >= 17 && hour < 21) return 'Evening Run';
  return 'Night Run';
}

export function formatDurationCompact(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}
