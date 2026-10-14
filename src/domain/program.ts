import { z } from 'zod';

import { addDays, type ISODate } from './streaks';

/**
 * Programs are what the user signs up for ("lose belly fat in 12 weeks"). Each one sets the
 * calorie goal and the workout focus, so picking a program shapes the whole app.
 */
export const PROGRAM_KEYS = ['lose_belly', 'lose_weight', 'slim_face', 'slim_lower', 'build_muscle', 'tone_up'] as const;
export type ProgramKey = (typeof PROGRAM_KEYS)[number];

type Goal = 'fat_loss' | 'muscle_gain' | 'recomposition';

export interface ProgramDef {
  key: ProgramKey;
  title: string;
  /** Short Hinglish line, the way users describe the goal themselves. */
  tagline: string;
  icon: 'body-outline' | 'trending-down' | 'happy-outline' | 'walk-outline' | 'barbell-outline' | 'sparkles-outline';
  goal: Goal;
  focusAreas: string[];
  weekOptions: number[];
  defaultWeeks: number;
  /** What a realistic result looks like, shown before the user commits. */
  expectation: string;
  /** The honest bit: how this result actually happens. */
  howItWorks: string;
}

export const PROGRAMS: Record<ProgramKey, ProgramDef> = {
  lose_belly: {
    key: 'lose_belly',
    title: 'Lose belly fat',
    tagline: 'Pet ki charbi ghatao',
    icon: 'body-outline',
    goal: 'fat_loss',
    focusAreas: ['belly'],
    weekOptions: [8, 12, 16],
    defaultWeeks: 12,
    expectation: 'At a steady 0.5 kg a week, most people see a visibly smaller waist by week 8 to 12.',
    howItWorks: 'A small daily calorie deficit burns fat from your whole body, belly included. Extra core work firms the muscle underneath.',
  },
  lose_weight: {
    key: 'lose_weight',
    title: 'Lose weight overall',
    tagline: 'Vazan kam karo',
    icon: 'trending-down',
    goal: 'fat_loss',
    focusAreas: ['full_body'],
    weekOptions: [8, 12, 16, 24],
    defaultWeeks: 12,
    expectation: 'A safe pace is 0.25 to 0.75 kg a week. Over 12 weeks that is roughly 3 to 8 kg.',
    howItWorks: 'Home-food meals sized to a gentle deficit, full-body training to keep your muscle, and daily habits that make it stick.',
  },
  slim_face: {
    key: 'slim_face',
    title: 'Slimmer face',
    tagline: 'Face fat ghatao',
    icon: 'happy-outline',
    goal: 'fat_loss',
    focusAreas: ['full_body'],
    weekOptions: [6, 8, 12],
    defaultWeeks: 8,
    expectation: 'Puffiness often eases within 2 weeks. A leaner jaw and cheeks follow as overall body fat drops.',
    howItWorks: 'Face fat goes with overall fat loss. Less salt, enough water and 7 to 8 hours of sleep cut the puffiness on top.',
  },
  slim_lower: {
    key: 'slim_lower',
    title: 'Slimmer thighs & hips',
    tagline: 'Thighs aur hips tone karo',
    icon: 'walk-outline',
    goal: 'fat_loss',
    focusAreas: ['thighs', 'hips_glutes'],
    weekOptions: [8, 12, 16],
    defaultWeeks: 12,
    expectation: 'Lower-body fat is usually the last to go. Expect a firmer shape by week 8 and slimmer measurements by week 12 to 16.',
    howItWorks: 'An overall calorie deficit for fat loss, plus extra leg and glute work so the area looks firmer as it slims.',
  },
  build_muscle: {
    key: 'build_muscle',
    title: 'Build muscle',
    tagline: 'Muscles banao',
    icon: 'barbell-outline',
    goal: 'muscle_gain',
    focusAreas: ['full_body'],
    weekOptions: [8, 12, 16, 24],
    defaultWeeks: 12,
    expectation: 'Beginners can gain about 0.5 to 1 kg of muscle a month with steady training and enough protein.',
    howItWorks: 'A small calorie surplus, protein at every meal from home foods, and workouts that get slightly harder each week.',
  },
  tone_up: {
    key: 'tone_up',
    title: 'Get toned & fit',
    tagline: 'Fit aur toned dikho',
    icon: 'sparkles-outline',
    goal: 'recomposition',
    focusAreas: ['full_body'],
    weekOptions: [8, 12],
    defaultWeeks: 8,
    expectation: 'Your weight may barely move, but clothes fit better and strength climbs within 6 to 8 weeks.',
    howItWorks: 'Eating around maintenance with high protein while training builds muscle and trims fat at the same time.',
  },
};

export const PROGRAM_LIST = PROGRAM_KEYS.map((k) => PROGRAMS[k]);

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');

/** The program the user is enrolled in. */
export const ProgramEnrollmentSchema = z.object({
  key: z.enum(PROGRAM_KEYS),
  weeks: z.number().int().min(2).max(52),
  startDate: isoDate,
});
export type ProgramEnrollment = z.infer<typeof ProgramEnrollmentSchema>;

/** Identifies one run of a program, so the same program can be repeated and celebrated again. */
export const enrollmentId = (p: ProgramEnrollment) => `${p.key}:${p.startDate}:${p.weeks}`;

export function programEndDate(p: ProgramEnrollment): ISODate {
  return addDays(p.startDate, p.weeks * 7 - 1);
}

function daysBetween(from: ISODate, to: ISODate): number {
  const [y1, m1, d1] = from.split('-').map(Number);
  const [y2, m2, d2] = to.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000);
}

export interface ProgramProgress {
  /** 1-based day of the program, clamped to the program length. */
  day: number;
  totalDays: number;
  /** 1-based week. */
  week: number;
  totalWeeks: number;
  /** 0–1 share of the program elapsed. */
  fraction: number;
  daysLeft: number;
  endDate: ISODate;
  /** True once the final day is over. */
  complete: boolean;
}

export function programProgress(p: ProgramEnrollment, today: ISODate): ProgramProgress {
  const totalDays = p.weeks * 7;
  const elapsed = daysBetween(p.startDate, today);
  const day = Math.min(totalDays, Math.max(1, elapsed + 1));
  const complete = elapsed >= totalDays;
  return {
    day,
    totalDays,
    week: Math.ceil(day / 7),
    totalWeeks: p.weeks,
    fraction: complete ? 1 : Math.max(0, elapsed) / totalDays,
    daysLeft: Math.max(0, totalDays - Math.max(0, elapsed)),
    endDate: programEndDate(p),
    complete,
  };
}

/** A short, encouraging line for where the user is in their program. */
export function programPhase(progress: ProgramProgress): string {
  if (progress.complete) return 'Program complete. Time to see how far you’ve come.';
  const f = progress.fraction;
  if (progress.day <= 3) return 'The first days are about rhythm, not results. Just log every meal.';
  if (f < 0.25) return 'Habits are forming. Keep logging, it is what makes the plan work.';
  if (f < 0.5) return 'This is where most people quit. You are not most people.';
  if (f < 0.75) return 'Past halfway. The changes add up faster from here.';
  if (progress.daysLeft <= 7) return 'Final week. Finish strong.';
  return 'The home stretch. Stay consistent.';
}

/** The share of program days so far with any logged activity. */
export function adherence(activeDates: Iterable<ISODate>, p: ProgramEnrollment, today: ISODate): number {
  const end = programEndDate(p);
  const last = today < end ? today : end;
  const span = daysBetween(p.startDate, last) + 1;
  if (span <= 0) return 0;
  let hits = 0;
  for (const d of new Set(activeDates)) if (d >= p.startDate && d <= last) hits += 1;
  return Math.min(1, hits / span);
}
