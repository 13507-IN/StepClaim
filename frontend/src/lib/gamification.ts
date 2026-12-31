export const LEVEL_THRESHOLDS = [
  { level: 1, xpRequired: 0, title: 'Beginner' },
  { level: 5, xpRequired: 500, title: 'Runner' },
  { level: 10, xpRequired: 2000, title: 'Explorer' },
  { level: 25, xpRequired: 10000, title: 'Champion' },
  { level: 50, xpRequired: 50000, title: 'Territory King' },
  { level: 100, xpRequired: 200000, title: 'Legend' },
] as const;

export interface LevelProgressInfo {
  level: number;
  title: string;
  currentThresholdXP: number;
  nextLevelXP: number | null;
  nextLevel: number | null;
  nextLevelTitle: string | null;
  xpIntoLevel: number;
  xpForNextLevel: number;
  xpRemaining: number;
  progressPercent: number;
}

export function getLevelProgress(xp: number): LevelProgressInfo {
  const safeXp = Math.max(0, Math.floor(xp || 0));

  for (let i = LEVEL_THRESHOLDS.length - 1; i >= 0; i--) {
    const threshold = LEVEL_THRESHOLDS[i];
    if (safeXp >= threshold.xpRequired) {
      const next = LEVEL_THRESHOLDS[i + 1] ?? null;
      if (!next) {
        return {
          level: threshold.level,
          title: threshold.title,
          currentThresholdXP: threshold.xpRequired,
          nextLevelXP: null,
          nextLevel: null,
          nextLevelTitle: null,
          xpIntoLevel: safeXp - threshold.xpRequired,
          xpForNextLevel: 0,
          xpRemaining: 0,
          progressPercent: 100,
        };
      }

      const xpIntoLevel = safeXp - threshold.xpRequired;
      const xpForNextLevel = next.xpRequired - threshold.xpRequired;
      const progressPercent = Math.min(
        100,
        Math.max(0, Math.round((xpIntoLevel / xpForNextLevel) * 100)),
      );

      return {
        level: threshold.level,
        title: threshold.title,
        currentThresholdXP: threshold.xpRequired,
        nextLevelXP: next.xpRequired,
        nextLevel: next.level,
        nextLevelTitle: next.title,
        xpIntoLevel,
        xpForNextLevel,
        xpRemaining: Math.max(0, next.xpRequired - safeXp),
        progressPercent,
      };
    }
  }

  const next = LEVEL_THRESHOLDS[1];
  return {
    level: 1,
    title: 'Beginner',
    currentThresholdXP: 0,
    nextLevelXP: next.xpRequired,
    nextLevel: next.level,
    nextLevelTitle: next.title,
    xpIntoLevel: safeXp,
    xpForNextLevel: next.xpRequired,
    xpRemaining: Math.max(0, next.xpRequired - safeXp),
    progressPercent: 0,
  };
}

export function getRankTitle(level: number): string {
  for (let i = LEVEL_THRESHOLDS.length - 1; i >= 0; i--) {
    if (level >= LEVEL_THRESHOLDS[i].level) {
      return LEVEL_THRESHOLDS[i].title;
    }
  }
  return 'Beginner';
}
