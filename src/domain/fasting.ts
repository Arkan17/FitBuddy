import type { MealSlot } from '@/catalog/types';

import { isFoodAllowed, type FoodIndex } from './foods';
import { MAX_COST_TIER, type PlannedSlot } from './nutrition';
import type { BudgetTier, DietType, FastingMode, FastingPeriod } from './profile';
import type { SafetyAssessment } from './safety';
import { addDays, type ISODate } from './streaks';
import { estimateMinutes, type TodayWorkout, type WorkoutSession } from './workouts';

/**
 * vrat     – phalahar foods only (no grains, rice or regular dal), meals at the usual times.
 * roza     – normal foods, eaten at sehri (before dawn) and iftar (after sunset).
 * nirjala  – no food or water until moonrise, with sargi before dawn.
 */
export type FastingStyle = 'vrat' | 'roza' | 'nirjala';

export interface FastingRule {
  label: string;
  style: FastingStyle;
  /** Suggested length when switching the mode on. */
  defaultDays: number;
  description: string;
  /** Meal slots that exist on a fasting day and their share of the day's calories. */
  slotShares: Partial<Record<PlannedSlot, number>>;
  slotLabels: Partial<Record<MealSlot, string>>;
  workout: 'eased' | 'recovery';
  tips: string[];
}

export const FASTING_RULES: Record<FastingMode, FastingRule> = {
  navratri: {
    label: 'Navratri vrat',
    style: 'vrat',
    defaultDays: 9,
    description: 'Nine days of phalahar: sabudana, kuttu, samak, fruit, dahi and makhana instead of grains.',
    slotShares: { breakfast: 0.3, lunch: 0.35, dinner: 0.35 },
    slotLabels: { breakfast: 'Morning phalahar', lunch: 'Lunch (vrat)', dinner: 'Dinner (vrat)' },
    workout: 'eased',
    tips: [
      'Sabudana and aloo are filling but low in protein — add dahi, paneer or a handful of peanuts.',
      'Fried pakode and puri add up fast. Roasted makhana and shakarkandi are lighter swaps.',
      'Keep sipping water, nimbu pani or chaas through the day.',
    ],
  },
  ekadashi: {
    label: 'Ekadashi vrat',
    style: 'vrat',
    defaultDays: 1,
    description: 'One day without grains or beans. Fruit, dahi, sabudana and makhana keep you going.',
    slotShares: { breakfast: 0.3, lunch: 0.35, dinner: 0.35 },
    slotLabels: { breakfast: 'Morning phalahar', lunch: 'Lunch (vrat)', dinner: 'Dinner (vrat)' },
    workout: 'eased',
    tips: ['A light day: a walk and stretching is plenty.', 'Break the fast next morning with your normal dal-roti, not a heavy meal.'],
  },
  shravan_somvar: {
    label: 'Shravan Somvar vrat',
    style: 'vrat',
    defaultDays: 1,
    description: 'Monday vrat: phalahar meals, back to normal the next day.',
    slotShares: { breakfast: 0.3, lunch: 0.35, dinner: 0.35 },
    slotLabels: { breakfast: 'Morning phalahar', lunch: 'Lunch (vrat)', dinner: 'Evening meal (vrat)' },
    workout: 'eased',
    tips: ['Keep protein up with dahi, paneer or peanuts.', 'Plenty of water and chaas.'],
  },
  karva_chauth: {
    label: 'Karva Chauth (nirjala)',
    style: 'nirjala',
    defaultDays: 1,
    description: 'No food or water until moonrise. A good sargi and a gentle day matter most.',
    slotShares: { breakfast: 0.45, dinner: 0.55 },
    slotLabels: { breakfast: 'Sargi (before sunrise)', dinner: 'After moonrise' },
    workout: 'recovery',
    tips: [
      'Sargi: include dahi or milk, fruit, a little dry fruit and plenty of water before sunrise.',
      'No workout today — even the walk is optional. Rest in the afternoon heat.',
      'If you feel faint, dizzy or very weak, please break the fast and drink water. Your health comes first.',
      'Break the fast with water, then a light, normal meal — not straight into fried food.',
    ],
  },
  ramadan: {
    label: 'Ramadan (roza)',
    style: 'roza',
    defaultDays: 30,
    description: 'Your usual foods, eaten at sehri and iftar. Training moves to after iftar and is kept lighter.',
    slotShares: { breakfast: 0.4, dinner: 0.6 },
    slotLabels: { breakfast: 'Sehri', dinner: 'Iftar & dinner' },
    workout: 'eased',
    tips: [
      'Sehri: slow carbs and protein (oats, roti, dahi, eggs or paneer) keep you full longer.',
      'Iftar: open with water and 2–3 dates, then a normal plate. Go easy on fried snacks.',
      'Train 60–90 minutes after iftar, when you’ve eaten and had water.',
      'Aim for 8 glasses of water between iftar and sehri.',
    ],
  },
};

/** Foods suitable for a typical vrat. Regional customs vary; users can still add anything. */
export const VRAT_FOOD_KEYS = new Set([
  'sabudana_khichdi',
  'kuttu_roti',
  'samak_rice',
  'vrat_aloo',
  'lauki_sabzi',
  'shakarkandi',
  'curd',
  'milk',
  'paneer',
  'chaas',
  'peanuts',
  'makhana',
  'banana',
  'seasonal_fruit',
  'dates',
]);

export function isFastingDay(fasting: FastingPeriod | undefined, date: ISODate): fasting is FastingPeriod {
  return !!fasting && date >= fasting.startDate && date <= fasting.endDate;
}

export function fastingDayNumber(fasting: FastingPeriod, date: ISODate): { day: number; total: number } {
  const days = (a: ISODate, b: ISODate) => {
    let n = 0;
    for (let d = a; d < b; d = addDays(d, 1)) n += 1;
    return n;
  };
  return { day: days(fasting.startDate, date) + 1, total: days(fasting.startDate, fasting.endDate) + 1 };
}

interface FoodPoolInput {
  mode: FastingMode;
  dietType: DietType;
  householdFoods: string[];
  budget: BudgetTier;
  foods: FoodIndex;
}

/**
 * Foods to plan from on a fasting day. A vrat uses vrat foods even if they weren't picked
 * at onboarding (nobody lists sabudana as a daily staple), within diet and budget.
 * Roza and nirjala days use the household's normal foods, plus dates for iftar.
 */
export function fastingFoodPool({ mode, dietType, householdFoods, budget, foods }: FoodPoolInput): string[] {
  const rule = FASTING_RULES[mode];
  const ok = (key: string) => {
    const f = foods[key];
    return !!f && isFoodAllowed(f, dietType) && (householdFoods.includes(key) || f.costTier <= MAX_COST_TIER[budget]);
  };
  if (rule.style === 'vrat') return [...VRAT_FOOD_KEYS].filter(ok);
  const extras = mode === 'ramadan' && foods.dates ? ['dates'] : [];
  return [...new Set([...householdFoods, ...extras])].filter((k) => !!foods[k]);
}

/**
 * Calorie target for a fasting day: never a deeper deficit than 300 kcal below
 * maintenance, so fasting plus dieting doesn't stack up.
 */
export function fastingCalorieTarget(normalTarget: number, maintenance: number): number {
  return Math.max(normalTarget, Math.round((maintenance - 300) / 50) * 50);
}

/** Today's workout adjusted for the fast: lighter sets, or a rest day for nirjala. */
export function applyFastingToWorkout(workout: TodayWorkout, mode: FastingMode, recovery: WorkoutSession): TodayWorkout {
  const rule = FASTING_RULES[mode];
  if (rule.workout === 'recovery' || workout.kind === 'recovery') {
    return { kind: 'recovery', session: { ...recovery, title: `Rest & stretch · ${rule.label}` }, doneToday: workout.doneToday };
  }
  const exercises = workout.session.exercises.map((e) => ({ ...e, sets: Math.max(1, e.sets - 1) }));
  return {
    ...workout,
    session: { ...workout.session, title: `${workout.session.title} · lighter for ${rule.label}`, exercises, estMinutes: estimateMinutes(exercises) },
  };
}

/** Extra caution for people whose screening says fasting needs a doctor's go-ahead. */
export function fastingSafetyNote(safety: SafetyAssessment, reasons: { diabetesOrBp: boolean; pregnant: boolean }): string | null {
  if (reasons.pregnant) return 'Fasting while pregnant or breastfeeding needs your doctor’s go-ahead. Please check before you fast.';
  if (reasons.diabetesOrBp) return 'With diabetes or BP medication, fasting can drop sugar or pressure. Ask your doctor how to time your medicines.';
  if (safety.level === 'consult') return 'Given your health answers, please check with your doctor before fasting.';
  return null;
}
