import { apiClient } from '@/lib/apiClient';
import type { User } from '@/store/useUserStore';
import type { RunHistoryItem } from '@/services/run.api';

export interface UnlockedBadgeItem {
  id: string;
  name: string;
  description: string;
  icon: string;
  unlockedAt: string;
}

export interface CatalogBadgeItem {
  id: string;
  name: string;
  description: string;
  icon: string;
  unlocked: boolean;
  unlockedAt: string | null;
}

export interface ProfileData {
  user: User;
  badges: UnlockedBadgeItem[];
  allBadges?: CatalogBadgeItem[];
  runs: RunHistoryItem[];
  territoriesCount: number;
}

export const profileService = {
  getMyProfile: async (): Promise<ProfileData> => {
    const response = await apiClient.get<{ success: boolean; data: ProfileData }>('/profile/me');
    return response.data.data;
  },
};
