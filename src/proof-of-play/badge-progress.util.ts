/** Badges unlocked from game progress % (0–100), not raw score. */

export type ProgressTier = {
  min: number;
  max: number;
  badgeKey: string;
  title: string;
  tokenIndex: number;
};

export const PROGRESS_BADGE_TIERS: readonly ProgressTier[] = [
  {
    min: 85,
    max: 89,
    badgeKey: 'progress_hardcore',
    title: 'Hardcore Grinder',
    tokenIndex: 0,
  },
  {
    min: 90,
    max: 92,
    badgeKey: 'progress_score_starter',
    title: 'Score Starter',
    tokenIndex: 1,
  },
  {
    min: 93,
    max: 95,
    badgeKey: 'progress_high_scorer',
    title: 'High Scorer',
    tokenIndex: 2,
  },
  {
    min: 96,
    max: 100,
    badgeKey: 'progress_legend',
    title: 'Legend',
    tokenIndex: 3,
  },
] as const;

const TITLE_BY_KEY: Record<string, string> = Object.fromEntries(
  PROGRESS_BADGE_TIERS.map((t) => [t.badgeKey, t.title]),
);

/** Legacy badge keys from older games/score rules (display only). */
const LEGACY_TITLE_BY_KEY: Record<string, string> = {
  games_1: 'First Run',
  games_5: 'Regular Player',
  games_10: 'Hardcore Grinder',
  score_1000: 'Score Starter',
  score_5000: 'High Scorer',
  score_10000: 'Legend',
};

export function resolveProgressTier(gameProgress: number): ProgressTier | null {
  const p = Number(gameProgress);
  if (!Number.isFinite(p)) return null;
  const x = Math.min(100, Math.max(0, p));
  return PROGRESS_BADGE_TIERS.find((t) => x >= t.min && x <= t.max) ?? null;
}

export function resolveTitleFromBadgeKey(badgeKey: string): string | undefined {
  return TITLE_BY_KEY[badgeKey] ?? LEGACY_TITLE_BY_KEY[badgeKey];
}

/** Human-readable progress tier for API when exact % was not stored. */
export function progressRangeLabelForBadgeKey(badgeKey: string): string | null {
  const t = PROGRESS_BADGE_TIERS.find((x) => x.badgeKey === badgeKey);
  if (!t) return null;
  return `${t.min}%–${t.max}%`;
}

// Keep a stable named export shape for old compiled callers.
export const progressRangeLabelForBadgeKeyCompat = progressRangeLabelForBadgeKey;
