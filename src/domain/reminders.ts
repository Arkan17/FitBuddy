import type { MealSlot } from '@/catalog/types';

import { WATER_GOAL } from './habits';
import type { MealPlanItem } from './meal-plan';
import { mealWindows } from './meal-time';
import type { Profile } from './profile';
import { addDays, toISODate, type ISODate } from './streaks';

/**
 * Daily nudges (meals, wind-down, water) and the weekly weigh-in. Pure planning only;
 * services/reminders.ts turns these into scheduled notifications.
 */

export interface ReminderSpec {
  id: string;
  title: string;
  body: string;
  /** First time it fires; always in the future. */
  at: Date;
  repeat: 'daily' | 'weekly' | null;
}

/** Water nudges every this many minutes between waking and bedtime. */
export const WATER_INTERVAL_MIN = 120;

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

/** `minutes` after midnight on `day`'s date, rolled forward a day (or a week) until it's after `now`. */
function nextAt(minutes: number, now: Date, step: 1 | 7 = 1, day = now): Date {
  const d = new Date(day);
  d.setHours(0, 0, 0, 0);
  d.setMinutes(minutes);
  while (d.getTime() <= now.getTime()) d.setDate(d.getDate() + step);
  return d;
}

const MEAL_COPY = {
  breakfast: ['Breakfast time 🍳', 'Nashta ho gaya? Tick off what you ate.'],
  lunch: ['Lunch time 🍛', 'Tick off your lunch so your protein count stays right.'],
  dinner: ['Dinner time 🍲', 'Log dinner and see how close you got to your targets.'],
} as const;

/**
 * Water reminders are one-off and only cover today and tomorrow, so the rest of today's can be
 * dropped once the goal is met. The app re-plans them on every launch and water change.
 */
export function waterTimes(profile: Pick<Profile, 'wakeTime' | 'sleepTime'>, now: Date, glassesToday: number): Date[] {
  const wake = toMinutes(profile.wakeTime);
  let sleep = toMinutes(profile.sleepTime);
  if (sleep <= wake) sleep += 1440;
  const slots: number[] = [];
  for (let t = wake + 60; t <= sleep - 60; t += WATER_INTERVAL_MIN) slots.push(t);

  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const out: Date[] = [];
  for (const dayOffset of [0, 1]) {
    if (dayOffset === 0 && glassesToday >= WATER_GOAL) continue;
    for (const t of slots) {
      const d = new Date(today);
      d.setDate(d.getDate() + dayOffset);
      d.setMinutes(t);
      if (d.getTime() > now.getTime()) out.push(d);
    }
  }
  return out;
}

/** A meal logged on its own on this many of the last 7 days no longer needs a reminder. */
export const HABIT_FORMED_DAYS = 5;
/** Days without any activity before a single "welcome back" note. */
export const WELCOME_BACK_AFTER_DAYS = 3;

/** What the user has already done, so reminders only go out when they help. */
export interface ReminderContext {
  /** Meals already logged as eaten today. */
  loggedToday?: MealSlot[];
  /** Per meal, how many of the last 7 days it was logged before its reminder time. */
  selfLoggedDays?: Partial<Record<MealSlot, number>>;
  /** The most recent day with any activity. */
  lastActive?: ISODate | null;
}

const minutesOfDay = (iso: string) => {
  const d = new Date(iso);
  return d.getHours() * 60 + d.getMinutes();
};

/**
 * For each meal, on how many of the 7 days before `today` something was logged as eaten no
 * later than half an hour into its window: a sign the reminder isn't needed.
 */
export function selfLoggedDays(
  mealPlans: Record<ISODate, MealPlanItem[]>,
  profile: Pick<Profile, 'wakeTime' | 'sleepTime'>,
  today: ISODate,
): Partial<Record<MealSlot, number>> {
  const out: Partial<Record<MealSlot, number>> = {};
  for (const w of mealWindows(profile.wakeTime, profile.sleepTime)) {
    let days = 0;
    for (let i = 1; i <= 7; i++) {
      const date = addDays(today, -i);
      const early = (mealPlans[date] ?? []).some(
        (it) => it.slot === w.slot && it.status === 'eaten' && toISODate(new Date(it.updatedAt)) === date && minutesOfDay(it.updatedAt) <= (w.start % 1440) + 30,
      );
      if (early) days++;
    }
    out[w.slot] = days;
  }
  return out;
}

const dayGap = (from: ISODate, to: ISODate) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

export function planReminders(
  profile: Pick<Profile, 'wakeTime' | 'sleepTime' | 'reminders'>,
  now: Date,
  glassesToday: number,
  ctx: ReminderContext = {},
): ReminderSpec[] {
  const r = profile.reminders;
  const specs: ReminderSpec[] = [];
  const today = toISODate(now);

  if (r.meals) {
    for (const w of mealWindows(profile.wakeTime, profile.sleepTime)) {
      if (w.slot === 'snack') continue;
      // Already a habit: logging it unprompted most days.
      if ((ctx.selfLoggedDays?.[w.slot] ?? 0) >= HABIT_FORMED_DAYS) continue;
      const [title, body] = MEAL_COPY[w.slot];
      const tomorrow = new Date(now);
      tomorrow.setDate(tomorrow.getDate() + 1);
      // Today's is a one-off, dropped once the meal is logged; the daily one starts tomorrow.
      const todayAt = nextAt(w.start % 1440, now);
      if (toISODate(todayAt) === today && !ctx.loggedToday?.includes(w.slot)) {
        specs.push({ id: `meal-${w.slot}-today`, title, body, at: todayAt, repeat: null });
      }
      const dailyFrom = new Date(tomorrow);
      dailyFrom.setHours(0, 0, 0, 0);
      specs.push({ id: `meal-${w.slot}`, title, body, at: nextAt(w.start % 1440, dailyFrom), repeat: 'daily' });
    }
  }

  // After a few quiet days, one friendly note the next morning instead of the usual stream.
  if (ctx.lastActive && dayGap(ctx.lastActive, today) >= WELCOME_BACK_AFTER_DAYS) {
    specs.push({
      id: 'welcome-back',
      title: 'Your plan is right where you left it 👋',
      body: 'No catching up needed. A 10-minute walk or one logged meal today restarts your streak.',
      at: nextAt(toMinutes(profile.wakeTime) + 60, now),
      repeat: null,
    });
  }

  if (r.sleep) {
    specs.push({
      id: 'sleep',
      title: 'Wind down 🌙',
      body: 'Bedtime in 30 minutes. Screens down, lights low. Good sleep makes tomorrow’s workout easier.',
      at: nextAt((toMinutes(profile.sleepTime) - 30 + 1440) % 1440, now),
      repeat: 'daily',
    });
  }

  if (r.weighIn) {
    // Sunday morning, before breakfast.
    const sunday = new Date(now);
    sunday.setDate(sunday.getDate() + ((7 - sunday.getDay()) % 7));
    specs.push({
      id: 'weigh-in',
      title: 'Weekly weigh-in ⚖️',
      body: 'Step on the scale before breakfast, then do your 1-minute check-in.',
      at: nextAt(toMinutes(profile.wakeTime) + 15, now, 7, sunday),
      repeat: 'weekly',
    });
  }

  if (r.water) {
    waterTimes(profile, now, glassesToday).forEach((at, i) =>
      specs.push({ id: `water-${i}`, title: 'Paani break 💧', body: `Time for a glass of water. Target: ${WATER_GOAL} glasses today.`, at, repeat: null }),
    );
  }

  return specs;
}
