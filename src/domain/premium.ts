/**
 * FitBuddy Pro: what it unlocks and who has it. The core plan (daily meals, workouts, habits,
 * streaks, the coach) stays free for everyone; Pro adds the tools a beginner grows into.
 */

export type ProFeature =
  | 'family_kitchen'
  | 'shopping_list'
  | 'custom_workouts'
  | 'full_history'
  | 'health_sync'
  | 'data_export';

export const PRO_FEATURES: Record<ProFeature, { title: string; text: string; icon: string }> = {
  family_kitchen: { title: 'Family kitchen', text: 'Cooking amounts for everyone who eats from your kitchen.', icon: 'people' },
  shopping_list: { title: 'Mandi list', text: 'A weekly shopping list from your meal plan, ready to send on WhatsApp.', icon: 'basket' },
  custom_workouts: { title: 'Your own workouts', text: 'Build and save workouts with the moves you like.', icon: 'construct' },
  full_history: { title: 'Full history & charts', text: 'Every day you’ve logged, plus long-term weight and habit charts.', icon: 'stats-chart' },
  health_sync: { title: 'Health sync', text: 'Bring in steps, calories and sleep from your phone or watch.', icon: 'heart' },
  data_export: { title: 'Export your data', text: 'Download your logs as a spreadsheet or backup file.', icon: 'download' },
};

export const PRO_FEATURE_ORDER = Object.keys(PRO_FEATURES) as ProFeature[];

/** Free users still see this many days back in History, so the screen is useful before upgrading. */
export const FREE_HISTORY_DAYS = 14;

/** Plans sold in the app. Prices are never kept here: they come from the server (store_prices). */
export type PlanItem = 'pro_month' | 'pro_year';

export const PLAN_ITEMS: { id: PlanItem; title: string; note: string }[] = [
  { id: 'pro_year', title: 'Yearly', note: 'Best value' },
  { id: 'pro_month', title: 'Monthly', note: 'Cancel anytime: it simply ends after the month' },
];

export interface Entitlement {
  premium: boolean;
  /** ISO date; null = lifetime. */
  expiresAt: string | null;
  source: 'purchase' | 'code' | null;
  item: string | null;
}

/** Pro counts only while it hasn't run out: the server never flips `premium` back to false. */
export function isProActive(e: Entitlement | null | undefined, now: Date = new Date()): boolean {
  if (!e?.premium) return false;
  return e.expiresAt === null || new Date(e.expiresAt).getTime() > now.getTime();
}

/** Whole days of Pro left, or null for lifetime / no Pro. */
export function proDaysLeft(e: Entitlement | null | undefined, now: Date = new Date()): number | null {
  if (!isProActive(e, now) || !e?.expiresAt) return null;
  return Math.max(0, Math.ceil((new Date(e.expiresAt).getTime() - now.getTime()) / 86_400_000));
}

/** 9900 → "₹99", 79900 → "₹799", 150 → "₹1.50". */
export function paiseLabel(paise: number): string {
  const rupees = paise / 100;
  return `₹${Number.isInteger(rupees) ? rupees.toLocaleString('en-IN') : rupees.toFixed(2)}`;
}

/** "₹799 / year", "₹99 / month", "₹49 / 14 days". */
export function priceLabel(amountPaise: number, premiumDays: number | null): string {
  const amount = paiseLabel(amountPaise);
  if (premiumDays === null) return `${amount} once`;
  if (premiumDays === 30) return `${amount} / month`;
  if (premiumDays === 365) return `${amount} / year`;
  return `${amount} / ${premiumDays} days`;
}

/** What the yearly plan costs per month, to show the saving: "₹67 a month". */
export function perMonthLabel(amountPaise: number, premiumDays: number | null): string | null {
  if (!premiumDays || premiumDays < 60) return null;
  return `${paiseLabel(Math.round((amountPaise / premiumDays) * 30 / 100) * 100)} a month`;
}
