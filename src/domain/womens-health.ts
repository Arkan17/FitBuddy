import type { CycleSettings, HealthCondition, PregnancySettings } from './profile';
import { addDays, type ISODate } from './streaks';

/** Cycle phases and condition-aware food tips. General guidance only, never a diagnosis. */

export type CyclePhase = 'period' | 'follicular' | 'ovulation' | 'luteal';

export interface CycleStatus {
  /** 1 = first day of the period. */
  day: number;
  phase: CyclePhase;
  nextPeriod: ISODate;
  daysToNextPeriod: number;
}

const dayDiff = (from: ISODate, to: ISODate) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/**
 * Where `date` falls in the cycle, assuming regular cycles from the last logged start.
 * Ovulation is taken as 14 days before the next period. Null before the logged start.
 */
export function cycleStatus(c: CycleSettings, date: ISODate): CycleStatus | null {
  const since = dayDiff(c.lastPeriodStart, date);
  if (since < 0) return null;
  const day = (since % c.cycleLength) + 1;
  const ovulationDay = c.cycleLength - 14;
  const phase: CyclePhase =
    day <= c.periodLength ? 'period' : day >= ovulationDay - 1 && day <= ovulationDay + 1 ? 'ovulation' : day < ovulationDay ? 'follicular' : 'luteal';
  const daysToNextPeriod = c.cycleLength - day + 1;
  return { day, phase, nextPeriod: addDays(date, daysToNextPeriod), daysToNextPeriod };
}

/** In the days before and during a period, the scale often reads 0.5–2 kg higher from water. */
export const waterWeightLikely = (s: CycleStatus | null) => !!s && (s.phase === 'period' || (s.phase === 'luteal' && s.daysToNextPeriod <= 5));

export interface PhaseAdvice {
  title: string;
  training: string;
  /** Lighter or recovery work is fine today; never forced. */
  goEasyOk: boolean;
}

export function phaseAdvice(s: CycleStatus): PhaseAdvice {
  switch (s.phase) {
    case 'period':
      return {
        title: `Period · day ${s.day}`,
        training: s.day <= 2 ? 'Train if you feel like it. A walk or stretching counts too.' : 'Most people can train as normal now. Go by how you feel.',
        goEasyOk: s.day <= 2,
      };
    case 'follicular':
      return { title: `Cycle day ${s.day}`, training: 'Energy is often higher this week: a good time to push a little harder.', goEasyOk: false };
    case 'ovulation':
      return { title: `Cycle day ${s.day}`, training: 'Warm up well; joints can be a bit looser around now.', goEasyOk: false };
    case 'luteal':
      return {
        title: s.daysToNextPeriod <= 5 ? `Period in about ${s.daysToNextPeriod} days` : `Cycle day ${s.day}`,
        training:
          s.daysToNextPeriod <= 5
            ? 'Feeling flat or hungrier is normal now. Keep protein up; the scale may read higher from water.'
            : 'Steady training works well this week.',
        goEasyOk: false,
      };
  }
}

/** Weeks pregnant from the due date (40 weeks), or weeks since birth. */
export function pregnancyWeeks(p: PregnancySettings, today: ISODate): number {
  return p.stage === 'pregnant' ? Math.max(0, 40 - Math.ceil(dayDiff(today, p.since) / 7)) : Math.max(0, Math.floor(dayDiff(p.since, today) / 7));
}

export function pregnancyNote(p: PregnancySettings, today: ISODate): string {
  const w = pregnancyWeeks(p, today);
  return p.stage === 'pregnant'
    ? `Week ${w} of pregnancy. Gentle, low-impact training only, nothing lying flat on your back after week 12, and no calorie deficit.`
    : w < 6
      ? `${w} weeks since birth. Rest, walk, and wait for your doctor’s OK (usually around 6 weeks) before workouts.`
      : `${w} weeks since birth. Low-impact plan with no crunches while your core recovers. Eat enough, especially if breastfeeding.`;
}

/** Catalogue foods to eat less often with a condition, and the swap to suggest. */
const LOW_GI_SWAPS: Record<string, string> = {
  rice: 'khichdi',
  paratha: 'roti',
  poha: 'besan_chilla',
  upma: 'besan_chilla',
  aloo_sabzi: 'leafy_sabzi',
  sabudana_khichdi: 'kuttu_roti',
  banana: 'seasonal_fruit',
  dates: 'roasted_chana',
};

export interface FoodSwap {
  from: string;
  to: string;
}

/** Slower-sugar swaps for foods on the plan, for diabetes and PCOS. */
export function lowGiSwaps(conditions: HealthCondition[], foodKeys: string[], available: (key: string) => boolean): FoodSwap[] {
  if (!conditions.includes('diabetes') && !conditions.includes('pcos')) return [];
  const seen = new Set<string>();
  return foodKeys
    .filter((k) => LOW_GI_SWAPS[k] && available(LOW_GI_SWAPS[k]) && !seen.has(k) && seen.add(k))
    .map((k) => ({ from: k, to: LOW_GI_SWAPS[k] }));
}

export const CONDITION_TIPS: Record<HealthCondition, string[]> = {
  diabetes: [
    'Pair every roti or rice with dal, curd or paneer: protein slows the sugar rise.',
    'Have chai without sugar, and keep sweets to small portions after a meal.',
    'A 10-minute walk after meals helps bring blood sugar down.',
  ],
  pcos: [
    'Protein at every meal and fewer refined carbs (maida, sugar) help with cravings.',
    'Strength training 2–3 times a week improves how your body handles insulin.',
  ],
  thyroid: [
    'Take thyroid medicine on an empty stomach; wait 30–60 minutes before chai or breakfast.',
    'Weight can move more slowly with hypothyroidism. Your weekly trend matters more than daily numbers.',
  ],
  high_bp: [
    'Go easy on salt, pickle, papad and packaged namkeen.',
    'Breathe out on the effort in every rep; never hold your breath while lifting.',
    'Leafy greens, dal and curd are good everyday choices.',
  ],
};
