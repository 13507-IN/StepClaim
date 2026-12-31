import { apiClient } from '@/lib/apiClient';

export interface RunSession {
  id: string;
  userId: string;
  startTime: string;
  endTime: string | null;
  distance: number;
  duration: number;
  averageSpeed: number;
  xpGained: number;
}

export interface RunEndResult {
  run: RunHistoryItem;
  xpGained: number;
  distanceXpGained?: number;
  captureXpGained?: number;
  reclaimedCount?: number;
  leveledUp: boolean;
  previousLevel: number;
  newLevel: number;
  streakMilestone: boolean;
  capturedTerritories?: string[];
  unlockedBadges?: Array<{
    id: string;
    name: string;
    description: string;
    icon: string;
  }>;
}

export interface RunLocation {
  id: string;
  userId: string;
  runId: string | null;
  latitude: number;
  longitude: number;
  speed: number;
  timestamp: string;
}

export interface RunDetailItem extends RunHistoryItem {
  averageSpeed: number;
  capturedHexes?: string[];
  locations: RunLocation[];
}

export interface PublicRunDetailItem {
  id: string;
  startTime: string;
  endTime: string | null;
  distance: number;
  duration: number;
  averageSpeed: number;
  xpGained: number;
  capturedHexes?: string[];
  username: string;
  userLevel: number;
  userHeight?: number | null;
  userWeight?: number | null;
  locations: {
    id: string;
    latitude: number;
    longitude: number;
    speed: number;
    timestamp: string;
  }[];
}

export interface RunHistoryItem {
  id: string;
  userId: string;
  startTime: string;
  endTime: string | null;
  distance: number;
  duration: number;
  averageSpeed: number;
  xpGained: number;
  createdAt: string;
}

export interface RunHistoryResponse {
  success: boolean;
  message?: string;
  data: {
    runs: RunHistoryItem[];
    page: number;
    limit: number;
  };
}

export const runService = {
  startRun: async (): Promise<RunSession> => {
    const response = await apiClient.post('/runs/start');
    return response.data.data;
  },

  endRun: async (runId: string, activityType: 'WALKING' | 'RUNNING' | 'CYCLING'): Promise<RunEndResult> => {
    const response = await apiClient.post('/runs/end', { runId, activityType });
    return response.data.data;
  },

  getHistory: async (page = 1, limit = 10): Promise<RunHistoryItem[]> => {
    const response = await apiClient.get<RunHistoryResponse>(`/runs/history?page=${page}&limit=${limit}`);
    return response.data?.data?.runs || [];
  },

  getRunDetails: async (runId: string): Promise<RunDetailItem> => {
    const response = await apiClient.get<{ success: boolean; data: RunDetailItem }>(`/runs/${runId}`);
    return response.data.data;
  },

  getPublicRunDetails: async (runId: string): Promise<PublicRunDetailItem> => {
    const response = await apiClient.get<{ success: boolean; data: PublicRunDetailItem }>(`/runs/public/${runId}`);
    return response.data.data;
  },

  sendLocation: async (payload: {
    latitude: number;
    longitude: number;
    accuracy: number;
    speed?: number;
    activityType?: 'WALKING' | 'RUNNING' | 'CYCLING';
    runId: string;
  }) => {
    const response = await apiClient.post('/runs/location', payload);
    return response.data.data;
  },
};
