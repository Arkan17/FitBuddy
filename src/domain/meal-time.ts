import type { MealSlot } from '@/catalog/types';

import type { MealPlanItem } from './meal-plan';

/** A meal's eating window, in minutes after midnight. */
export interface MealWindow {
  slot: MealSlot;
  start: number;
  end: number;
}

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

export const minutesOf = (d: Date) => d.getHours() * 60 + d.getMinutes();

export function formatMinutes(total: number): string {
  const t = ((total % 1440) + 1440) % 1440;
  const h = Math.floor(t / 60);
  const m = t % 60;
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'pm' : 'am'}`;
}

/**
 * Typical Indian meal times, nudged by the user's wake and sleep times. Breakfast follows waking;
 * dinner ends an hour before bed. Lunch and the evening snack sit at their usual times.
 */
export function mealWindows(wakeTime: string, sleepTime: string): MealWindow[] {
  const wake = toMinutes(wakeTime);
  let sleep = toMinutes(sleepTime);
  // Bedtime after midnight belongs to the same day.
  if (sleep < wake) sleep += 1440;

  const breakfastStart = wake + 30;
  const breakfastEnd = Math.max(breakfastStart + 120, Math.min(wake + 240, 11 * 60 + 30));
  const lunchStart = Math.max(12 * 60, breakfastEnd);
  const lunchEnd = Math.max(lunchStart + 120, 15 * 60);
  const snackStart = Math.max(16 * 60, lunchEnd + 30);
  const snackEnd = snackStart + 150;
  const dinnerStart = Math.max(19 * 60, snackEnd);
  const dinnerEnd = Math.max(dinnerStart + 90, Math.min(sleep - 60, 23 * 60));

  return [
    { slot: 'breakfast', start: breakfastStart, end: breakfastEnd },
    { slot: 'lunch', start: lunchStart, end: lunchEnd },
    { slot: 'snack', start: snackStart, end: snackEnd },
    { slot: 'dinner', start: dinnerStart, end: dinnerEnd },
  ];
}

export type MealMoment =
  /** Inside a meal's window. */
  | { kind: 'now'; window: MealWindow }
  /** Between meals: the next one coming up today. */
  | { kind: 'next'; window: MealWindow }
  /** After the last meal of the day. */
  | { kind: 'done' };

/** What meal it is right now, considering only meals that are on today's plan. */
export function mealMoment(now: number, windows: MealWindow[], plannedSlots: Iterable<MealSlot>): MealMoment {
  const planned = new Set(plannedSlots);
  const relevant = windows.filter((w) => planned.has(w.slot));
  const current = relevant.find((w) => now >= w.start && now < w.end);
  if (current) return { kind: 'now', window: current };
  const next = relevant.find((w) => now < w.start);
  return next ? { kind: 'next', window: next } : { kind: 'done' };
}

/** True when nothing in the meal has been marked eaten or skipped yet. */
export const isUnlogged = (slot: MealSlot, items: MealPlanItem[]) => {
  const inSlot = items.filter((i) => i.slot === slot);
  return inSlot.length > 0 && inSlot.every((i) => i.status === 'pending');
};

/** Meals whose window has closed without the user logging anything. */
export function overdueMeals(now: number, windows: MealWindow[], items: MealPlanItem[]): MealSlot[] {
  return windows.filter((w) => now >= w.end && isUnlogged(w.slot, items)).map((w) => w.slot);
}
