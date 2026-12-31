import { apiClient } from '@/lib/apiClient';

export type LeaderboardMetric = 'XP' | 'TERRITORIES' | 'DISTANCE';
export type LeaderboardPeriod = 'GLOBAL' | 'WEEKLY' | 'MONTHLY' | 'FRIENDS';

export interface LeaderboardEntry {
  id: string;
  username: string;
  avatarUrl?: string | null;
  level: number;
  rank: number;
  xp?: number;
  totalDistance?: number;
  territoryCount?: number;
  score?: number;
}

export interface LeaderboardResponseData {
  type: LeaderboardMetric;
  period: LeaderboardPeriod;
  page: number;
  limit: number;
  rankings: LeaderboardEntry[];
}

export const leaderboardService = {
  getRankings: async (params: {
    type?: LeaderboardMetric;
    period?: LeaderboardPeriod;
    page?: number;
    limit?: number;
  } = {}): Promise<LeaderboardResponseData> => {
    const query = new URLSearchParams();
    if (params.type) query.set('type', params.type);
    if (params.period) query.set('period', params.period);
    if (params.page) query.set('page', String(params.page));
    if (params.limit) query.set('limit', String(params.limit));

    const response = await apiClient.get<{ success: boolean; data: LeaderboardResponseData }>(
      `/leaderboard?${query.toString()}`,
    );
    return response.data.data;
  },
};
