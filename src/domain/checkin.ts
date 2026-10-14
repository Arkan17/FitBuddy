import { MAX_CALORIE_OFFSET_KCAL, type Goal } from './profile';
import { addDays, type ISODate } from './streaks';

export const ENERGY_LEVELS = ['low', 'ok', 'good'] as const;
export const HUNGER_LEVELS = ['often', 'sometimes', 'rarely'] as const;
export type EnergyLevel = (typeof ENERGY_LEVELS)[number];
export type HungerLevel = (typeof HUNGER_LEVELS)[number];

export interface WeeklyCheckin {
  date: ISODate;
  weightKg: number;
  energy: EnergyLevel;
  hunger: HungerLevel;
  /** Calorie change the user accepted at this check-in (0 if they kept the plan). */
  appliedDeltaKcal: number;
}

export interface WeightPoint {
  date: ISODate;
  weightKg: number;
}

export const CHECKIN_INTERVAL_DAYS = 7;
/** Weigh-ins considered for the trend. */
export const TREND_WINDOW_DAYS = 28;
/** The trend needs weigh-ins at least this far apart; day-to-day water swings hide anything shorter. */
export const MIN_TREND_SPAN_DAYS = 10;
const STEP_KCAL = 100;

const dayIndex = (date: ISODate) => {
  const [y, m, d] = date.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 86_400_000;
};

/** True when a week has passed since the last check-in (or since the plan started). */
export function isCheckinDue(checkins: WeeklyCheckin[], planStartedOn: ISODate, today: ISODate): boolean {
  const last = checkins.map((c) => c.date).sort().at(-1) ?? planStartedOn;
  return last <= addDays(today, -CHECKIN_INTERVAL_DAYS);
}

/**
 * Weight change in kg per week, from a least-squares line through recent weigh-ins.
 * Null when there is not enough data to say anything honest.
 */
export function weeklyWeightRate(logs: WeightPoint[], today: ISODate): { kgPerWeek: number; spanDays: number; points: number } | null {
  const from = addDays(today, -TREND_WINDOW_DAYS);
  const recent = logs.filter((l) => l.date >= from && l.date <= today);
  if (recent.length < 2) return null;
  const xs = recent.map((l) => dayIndex(l.date));
  const spanDays = Math.max(...xs) - Math.min(...xs);
  if (spanDays < MIN_TREND_SPAN_DAYS) return null;

  const n = recent.length;
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = recent.reduce((a, l) => a + l.weightKg, 0) / n;
  let num = 0;
  let den = 0;
  recent.forEach((l, i) => {
    num += (xs[i] - meanX) * (l.weightKg - meanY);
    den += (xs[i] - meanX) ** 2;
  });
  return { kgPerWeek: Math.round((num / den) * 7 * 100) / 100, spanDays, points: n };
}

/** Healthy weekly change as % of body weight, per goal. */
export const TARGET_RATE_PCT: Record<Goal, [number, number]> = {
  fat_loss: [-1.0, -0.25],
  muscle_gain: [0.1, 0.5],
  recomposition: [-0.5, 0.25],
};

export interface CheckinRecommendation {
  deltaKcal: number;
  headline: string;
  detail: string;
}

interface RecommendInput {
  goal: Goal;
  weightKg: number;
  kgPerWeek: number | null;
  energy: EnergyLevel;
  hunger: HungerLevel;
  currentOffsetKcal: number;
  /** From the safety screening: never suggest eating less. */
  noDeficit: boolean;
}

/** Turns the trend and how the week felt into one small, explained calorie change. */
export function recommendAdjustment(input: RecommendInput): CheckinRecommendation {
  const { goal, kgPerWeek, energy, hunger } = input;
  const struggling = energy === 'low' && hunger === 'often';

  if (kgPerWeek === null) {
    return {
      deltaKcal: 0,
      headline: 'Keep going as planned',
      detail: 'We need weigh-ins spread over about two weeks to read your trend. Weigh yourself once or twice a week, same time, before breakfast.',
    };
  }

  const pct = (kgPerWeek / input.weightKg) * 100;
  const [low, high] = TARGET_RATE_PCT[goal];
  const rate = `${kgPerWeek > 0 ? '+' : ''}${kgPerWeek} kg/week`;
  let delta = 0;
  let headline: string;
  let detail: string;

  if (pct < low) {
    delta = goal === 'fat_loss' ? 150 : STEP_KCAL;
    headline = goal === 'fat_loss' ? 'You’re losing a bit fast' : 'Weight is dropping more than planned';
    detail = `Your trend is ${rate}. A little more food protects muscle and energy, and makes this easier to keep up.`;
  } else if (pct > high) {
    if (goal === 'fat_loss' && struggling) {
      headline = 'Let’s hold steady this week';
      detail = `Your trend is ${rate}, but you’re tired and hungry. Eating less now would backfire, so focus on sleep, protein at each meal and your daily walk first.`;
    } else {
      delta = -STEP_KCAL;
      headline = goal === 'muscle_gain' ? 'Gaining a bit fast' : 'Progress has slowed';
      detail =
        goal === 'muscle_gain'
          ? `Your trend is ${rate}. Slightly less food keeps the gain mostly muscle.`
          : `Your trend is ${rate}. A small trim of about one roti a day should get things moving again.`;
    }
  } else if (struggling && goal !== 'muscle_gain') {
    delta = STEP_KCAL;
    headline = 'On track, but running on empty';
    detail = `Your trend of ${rate} is right where it should be. Since you’re tired and often hungry, a little more food will help you stick with it.`;
  } else {
    headline = 'Right on track 🎯';
    detail = `Your trend of ${rate} is right in the healthy range for your goal. No change needed.`;
  }

  if (delta < 0 && input.noDeficit) {
    return {
      deltaKcal: 0,
      headline: 'Keep your current plan',
      detail: `${detail.split('.')[0]}. Based on your health answers we don’t reduce calories for you — please discuss any change with a doctor or dietitian.`,
    };
  }

  const next = Math.max(-MAX_CALORIE_OFFSET_KCAL, Math.min(MAX_CALORIE_OFFSET_KCAL, input.currentOffsetKcal + delta));
  const applied = next - input.currentOffsetKcal;
  if (applied !== delta) {
    return {
      deltaKcal: applied,
      headline,
      detail: `${detail} ${applied === 0 ? 'Your plan has already been adjusted as far as we safely go, so it stays as it is.' : 'This is the last step we’ll make from check-ins alone.'}`,
    };
  }
  return { deltaKcal: delta, headline, detail };
}
