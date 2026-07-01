/** Template checkout discount % per progress badge key (game progress tiers). */
export const BADGE_TEMPLATE_DISCOUNT_PERCENT: Readonly<Record<string, number>> = {
  progress_hardcore: 5,
  progress_score_starter: 10,
  progress_high_scorer: 15,
  progress_legend: 20,
  /** Legacy mint key */
  legend: 20,
};

export function discountPercentForBadgeKey(badgeKey: string): number | null {
  const k = String(badgeKey || '').trim();
  if (!k) return null;
  const p = BADGE_TEMPLATE_DISCOUNT_PERCENT[k];
  return typeof p === 'number' && p > 0 ? p : null;
}

/** Resolves which badge key to use for discount (explicit or Legend legacy flag). */
export function resolveTemplateDiscountBadgeKey(params: {
  badgeKey?: string;
  useLegendBadge?: boolean;
}): string {
  const raw = String(params.badgeKey || '').trim();
  if (raw) return raw;
  if (params.useLegendBadge === true) return 'progress_legend';
  return '';
}

/** Fallback when Stripe metadata has percent but not badgeKey (legacy intents). */
export function badgeKeyFromDiscountPercent(p: number): string | null {
  if (p === 5) return 'progress_hardcore';
  if (p === 10) return 'progress_score_starter';
  if (p === 15) return 'progress_high_scorer';
  if (p === 20) return 'progress_legend';
  return null;
}
