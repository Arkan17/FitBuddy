import type { HabitDef } from '@/catalog/types';

/** Daily water target, in glasses. */
export const WATER_GOAL = 8;

export interface HabitContext {
  sleepTime: string;
  wakeTime: string;
  workoutTime: string;
}

/** Fills {sleepTime}-style placeholders in catalogue habit text. */
export function renderHabitText(text: string, ctx: HabitContext): string {
  return text.replace(/\{(\w+)\}/g, (match, key: string) => (key in ctx ? ctx[key as keyof HabitContext] : match));
}

export const renderHabit = (h: HabitDef, ctx: HabitContext) => ({
  key: h.key,
  title: renderHabitText(h.title, ctx),
  hint: renderHabitText(h.hint, ctx),
});
