/**
 * Plans. Logger launches free with ads; the paid plan is not designed yet.
 * Every feature check goes through here so a paid tier can be switched on
 * later without touching the screens.
 */
import type { AppState, Plan } from './types';
import { monthKey } from './util';

export interface PlanLimits {
  label: string;
  showAds: boolean;
  aiScansPerMonth: number;
}

export const PLANS: Record<Plan, PlanLimits> = {
  free: { label: 'Free', showAds: true, aiScansPerMonth: 3 },
  // Placeholder until the paid version is designed.
  plus: { label: 'Plus', showAds: false, aiScansPerMonth: 100 },
};

export function limits(s: AppState): PlanLimits {
  return PLANS[s.profile?.plan ?? 'free'];
}

export function scansLeft(s: AppState): number {
  const used = s.usage.month === monthKey() ? s.usage.aiScans : 0;
  return Math.max(0, limits(s).aiScansPerMonth - used);
}
