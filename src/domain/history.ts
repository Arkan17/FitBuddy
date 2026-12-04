import type { FoodIndex } from './foods';
import { dayTotals, type MealPlanItem } from './meal-plan';
import type { DatedValue } from './progress';
import { sessionVolume, summarizeSets, type ExerciseLog } from './progression';
import { toISODate, type ISODate } from './streaks';
import type { WorkoutLogEntry } from './workouts';

/** Calendar and day-by-day history for the History screen. */

export interface HistoryData {
  mealPlans: Record<ISODate, MealPlanItem[]>;
  habitChecks: Record<ISODate, string[]>;
  workoutLog: WorkoutLogEntry[];
  weightLogs: { date: ISODate; weightKg: number }[];
  sleepLogs: Record<ISODate, number>;
  waterLogs: Record<ISODate, number>;
  exerciseLogs: ExerciseLog[];
}

/**
 * The days of a month laid out in weeks starting on Monday. `null` pads the first and last
 * week. `month` is 0-based, as in Date.
 */
export function monthGrid(year: number, month: number): (ISODate | null)[][] {
  const first = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const lead = (first.getDay() + 6) % 7;
  const cells: (ISODate | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => toISODate(new Date(year, month, i + 1))),
  ];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}

export interface DayMarks {
  workout: boolean;
  food: boolean;
  habits: boolean;
}

/** What to dot on a calendar day: a workout done, any food logged as eaten, any habit ticked. */
export function dayMarks(date: ISODate, data: HistoryData): DayMarks {
  return {
    workout: data.workoutLog.some((w) => w.date === date && w.status === 'done'),
    food: (data.mealPlans[date] ?? []).some((i) => i.status === 'eaten'),
    habits: (data.habitChecks[date] ?? []).length > 0,
  };
}

export interface DaySummary {
  date: ISODate;
  eaten: { kcal: number; proteinG: number; items: number } | null;
  weightKg?: number;
  sleepHours?: number;
  waterGlasses?: number;
  workout?: WorkoutLogEntry['status'];
  habitsDone: number;
  exercises: { exerciseId: string; summary: string }[];
}

export function daySummary(date: ISODate, data: HistoryData, foods: FoodIndex): DaySummary {
  const items = (data.mealPlans[date] ?? []).filter((i) => foods[i.foodKey]);
  const eatenItems = items.filter((i) => i.status === 'eaten');
  const totals = eatenItems.length ? dayTotals(items, foods).eaten : null;
  const workouts = data.workoutLog.filter((w) => w.date === date);
  return {
    date,
    eaten: totals ? { kcal: totals.kcal.mid, proteinG: Math.round(totals.proteinG.mid), items: eatenItems.length } : null,
    weightKg: data.weightLogs.find((w) => w.date === date)?.weightKg,
    sleepHours: data.sleepLogs[date],
    waterGlasses: data.waterLogs[date],
    workout: workouts.some((w) => w.status === 'done') ? 'done' : workouts.length ? 'skipped' : undefined,
    habitsDone: (data.habitChecks[date] ?? []).length,
    exercises: data.exerciseLogs.filter((l) => l.date === date).map((l) => ({ exerciseId: l.exerciseId, summary: summarizeSets(l.sets) })),
  };
}

/** Workouts done in a month: the headline number above the calendar. */
export function workoutsInMonth(log: WorkoutLogEntry[], year: number, month: number): number {
  const prefix = toISODate(new Date(year, month, 1)).slice(0, 7);
  return new Set(log.filter((w) => w.status === 'done' && w.date.startsWith(prefix)).map((w) => w.date)).size;
}

/** Exercises logged most often, most frequent first: the ones worth charting. */
export function frequentExercises(logs: ExerciseLog[], limit = 5): string[] {
  const counts = new Map<string, number>();
  for (const l of logs) counts.set(l.exerciseId, (counts.get(l.exerciseId) ?? 0) + 1);
  return [...counts.entries()]
    .filter(([, n]) => n >= 2)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([id]) => id);
}

/** Total work per session for one exercise, oldest first (see `sessionVolume`). */
export function exerciseVolumeHistory(logs: ExerciseLog[], exerciseId: string): DatedValue[] {
  return logs
    .filter((l) => l.exerciseId === exerciseId && l.sets.length)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((l) => ({ date: l.date, value: Math.round(sessionVolume(l.sets)) }));
}
