import type { Range } from './energy';
import type { FoodIndex } from './foods';
import { dayTotals, type MealPlanItem } from './meal-plan';
import { addDays, type ISODate } from './streaks';

/** Charts for the Habits tab: weight trend and how often the day's targets were met. */

export interface DatedValue {
  date: ISODate;
  value: number;
}

/** Entries from the last `days` days (all of them when `days` is null), oldest first. */
export function inWindow(entries: DatedValue[], today: ISODate, days: number | null): DatedValue[] {
  const from = days === null ? '' : addDays(today, -(days - 1));
  return entries.filter((e) => e.date >= from && e.date <= today).sort((a, b) => a.date.localeCompare(b.date));
}

/** Weight smoothed over this many days, so one salty dinner doesn't look like a trend. */
export const TREND_DAYS = 14;

/** For each entry, the average of all entries in the `TREND_DAYS` days up to and including it. */
export function movingAverage(entries: DatedValue[], windowDays = TREND_DAYS): DatedValue[] {
  return entries.map((e) => {
    const from = addDays(e.date, -(windowDays - 1));
    const inRange = entries.filter((x) => x.date >= from && x.date <= e.date);
    const avg = inRange.reduce((sum, x) => sum + x.value, 0) / inRange.length;
    return { date: e.date, value: Math.round(avg * 10) / 10 };
  });
}

export interface DayIntake {
  date: ISODate;
  /** Null when nothing was ticked as eaten that day. */
  proteinG: number | null;
  kcal: number | null;
  proteinHit: boolean;
  kcalInRange: boolean;
}

/** The last `days` days of eaten protein and calories against the targets, oldest first. */
export function intakeHistory(
  mealPlans: Record<ISODate, MealPlanItem[]>,
  foods: FoodIndex,
  targets: { protein: Range; calories: Range },
  today: ISODate,
  days = 7,
): DayIntake[] {
  return Array.from({ length: days }, (_, i) => {
    const date = addDays(today, i - (days - 1));
    const items = (mealPlans[date] ?? []).filter((it) => foods[it.foodKey]);
    if (!items.some((it) => it.status === 'eaten')) return { date, proteinG: null, kcal: null, proteinHit: false, kcalInRange: false };
    const { eaten } = dayTotals(items, foods);
    const proteinG = eaten.proteinG.mid;
    const kcal = eaten.kcal.mid;
    return {
      date,
      proteinG,
      kcal,
      proteinHit: proteinG >= targets.protein.low,
      kcalInRange: kcal >= targets.calories.low && kcal <= targets.calories.high,
    };
  });
}
