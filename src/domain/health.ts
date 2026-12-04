import { toISODate, type ISODate } from './streaks';

/** Daily numbers read from Health Connect (Android) or Apple Health (iOS). */
export interface HealthDay {
  steps?: number;
  activeKcal?: number;
  sleepHours?: number;
}

export interface Interval {
  start: Date;
  end: Date;
}

/**
 * Hours asleep per day, credited to the day you woke up. A phone and a watch often record the
 * same night, so overlapping intervals are merged before adding up.
 */
export function sleepHoursByWakeDate(intervals: Interval[]): Record<ISODate, number> {
  const sorted = intervals.filter((i) => i.end > i.start).sort((a, b) => a.start.getTime() - b.start.getTime());
  const merged: Interval[] = [];
  for (const i of sorted) {
    const last = merged[merged.length - 1];
    if (last && i.start <= last.end) last.end = new Date(Math.max(last.end.getTime(), i.end.getTime()));
    else merged.push({ start: i.start, end: i.end });
  }
  const out: Record<ISODate, number> = {};
  for (const m of merged) {
    const date = toISODate(m.end);
    out[date] = (out[date] ?? 0) + (m.end.getTime() - m.start.getTime()) / 3_600_000;
  }
  for (const d of Object.keys(out)) out[d] = Math.round(out[d] * 10) / 10;
  return out;
}

/** A daily step goal most people can build towards; shown on the Today tile. */
export const STEP_GOAL = 8000;
