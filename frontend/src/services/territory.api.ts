import { apiClient } from '../lib/apiClient';

export interface TerritoryOwner {
  id: string;
  username: string;
  avatarUrl?: string | null;
  level?: number;
}

export interface Territory {
  id: string;
  gridId: string;
  ownerId: string;
  capturedAt: string;
  lastActivity: string;
  capturePoints: number;
  owner?: TerritoryOwner | null;
}

export interface TerritoriesResponse {
  success: boolean;
  message?: string;
  data: Territory[];
}

export interface BattleActor {
  id: string;
  username: string;
  avatarUrl: string | null;
  level: number;
}

export interface TerritoryBattleItem {
  id: string;
  gridId: string;
  action: 'CLAIMED' | 'STOLEN' | 'RECLAIMED';
  xpAwarded: number;
  bountyActive: boolean;
  reclaimedAt: string | null;
  sectorName: string;
  createdAt: string;
  attacker: BattleActor;
  defender: BattleActor | null;
  center: [number, number] | null;
  boundary: [number, number][];
}

export interface ReclaimBountyItem {
  id: string;
  gridId: string;
  sectorName: string;
  stolenAt: string;
  stolenBy: BattleActor;
  xpMultiplier: number;
  center: [number, number] | null;
  boundary: [number, number][];
}

export const territoryService = {
  getMyTerritories: async (): Promise<Territory[]> => {
    const response = await apiClient.get<TerritoriesResponse>('/territories/mine');
    return response.data?.data || [];
  },

  getMapTerritories: async (limit = 3000): Promise<Territory[]> => {
    try {
      const response = await apiClient.get<TerritoriesResponse>(`/territories/map?limit=${limit}`);
      return response.data?.data || [];
    } catch {
      const fallback = await apiClient.get<TerritoriesResponse>('/territories/mine');
      return fallback.data?.data || [];
    }
  },

  getBattleFeed: async (
    filter: 'all' | 'mine' | 'bounties' = 'all',
    limit = 30,
  ): Promise<TerritoryBattleItem[]> => {
    const response = await apiClient.get<{ success: boolean; data: TerritoryBattleItem[] }>(
      `/territories/battles?filter=${filter}&limit=${limit}`,
    );
    return response.data?.data || [];
  },

  getActiveBounties: async (): Promise<ReclaimBountyItem[]> => {
    const response = await apiClient.get<{ success: boolean; data: ReclaimBountyItem[] }>(
      '/territories/bounties',
    );
    return response.data?.data || [];
  },
};
