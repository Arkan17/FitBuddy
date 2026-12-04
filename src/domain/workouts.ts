import type { Exercise, ExerciseLevel, FocusArea } from '@/catalog/types';

import type { CustomWorkout, Equipment, Experience, Goal, Profile } from './profile';
import { assessProfileSafety } from './safety';
import { addDays, type ISODate } from './streaks';

export interface PlannedExercise {
  exerciseId: string;
  sets: number;
  /** "8–12" for reps or "30 s" for timed holds. */
  target: string;
  restSec: number;
}

export interface WorkoutSession {
  id: string;
  title: string;
  kind: 'strength' | 'recovery';
  exercises: PlannedExercise[];
  estMinutes: number;
}

export interface WeeklyPlan {
  /** 0 = Sunday … 6 = Saturday. */
  trainingWeekdays: number[];
  sessions: WorkoutSession[];
  recovery: WorkoutSession;
  lowImpact: boolean;
}

export interface WorkoutLogEntry {
  date: ISODate;
  sessionId: string;
  status: 'done' | 'skipped';
}

export interface ExerciseCatalog {
  exercises: Exercise[];
  focusAreas: FocusArea[];
}

const WEEKDAY_PATTERNS: Record<number, number[]> = {
  2: [1, 4],
  3: [1, 3, 5],
  4: [1, 2, 4, 5],
  5: [1, 2, 3, 5, 6],
  6: [1, 2, 3, 4, 5, 6],
};

/** Weekdays (0 = Sunday) a plan with this many training days uses. */
export const trainingWeekdays = (daysPerWeek: number) => WEEKDAY_PATTERNS[daysPerWeek] ?? WEEKDAY_PATTERNS[3];

const EXERCISES_PER_SESSION: Record<number, number> = { 20: 3, 30: 4, 45: 5, 60: 6 };

const LEVELS_FOR: Record<Experience, ExerciseLevel[]> = {
  beginner: ['beginner'],
  intermediate: ['beginner', 'intermediate'],
  advanced: ['beginner', 'intermediate', 'expert'],
};

/** Days without a completed session after which we ease back in. */
export const COMEBACK_GAP_DAYS = 10;

/** Exercise-library equipment values each owned item unlocks at home. */
const HOME_EQUIPMENT: Record<Equipment, string[]> = {
  dumbbells: ['dumbbell'],
  resistance_band: ['bands'],
  pullup_bar: [],
  yoga_mat: [],
  kettlebell: ['kettlebells'],
  full_gym: [],
};
const GYM_EQUIPMENT = ['barbell', 'dumbbell', 'cable', 'machine', 'kettlebells', 'bands', 'e-z curl bar', 'medicine ball', 'exercise ball'];
// Listed as "body only" in the library but they need a bar to hang from.
const NEEDS_BAR = /pull-?ups?\b|chin-?ups?\b|hanging/i;

interface Slot {
  label: string;
  muscles: string[];
  force?: 'push' | 'pull';
  categories?: string[];
}

const LEGS: Slot = { label: 'legs', muscles: ['quadriceps', 'glutes', 'hamstrings'] };
const PUSH: Slot = { label: 'push', muscles: ['chest', 'shoulders', 'triceps'], force: 'push' };
const PULL: Slot = { label: 'pull', muscles: ['lats', 'middle back', 'biceps'], force: 'pull' };
const CORE: Slot = { label: 'core', muscles: ['abdominals'] };
const HINGE: Slot = { label: 'hinge', muscles: ['hamstrings', 'glutes', 'lower back'] };
// Short, intense burst at the end. Walking is a recovery activity, not a finisher.
const FINISHER: Slot = { label: 'finisher', muscles: [], categories: ['plyometrics'] };

type PlanInput = Pick<
  Profile,
  'goal' | 'experience' | 'location' | 'equipment' | 'daysPerWeek' | 'sessionMinutes' | 'safety' | 'age' | 'focusAreas'
> &
  Partial<Pick<Profile, 'exerciseSwaps' | 'pregnancy' | 'conditions'>>;

interface Pool {
  usable: Exercise[];
  limit: boolean;
}

// Lying on the back after the first trimester, and crunch-style ab work after birth, are
// the moves most guidance says to avoid; planks and side planks stay in.
const SUPINE = /crunch|sit-?up|bench press|lying|supine|flutter|leg raise|dead bug|bridge/i;
const CRUNCH_LIKE = /crunch|sit-?up|v-?up|jackknife|leg raise|toes to bar|russian twist|flutter/i;

/** Whether an exercise suits pregnancy or the months after giving birth. */
export function pregnancySafe(e: Exercise, stage: NonNullable<Profile['pregnancy']>['stage']): boolean {
  if (!e.lowImpact || e.category === 'plyometrics' || e.category === 'powerlifting') return false;
  if (stage === 'pregnant') return !SUPINE.test(e.name) && !CRUNCH_LIKE.test(e.name);
  return !CRUNCH_LIKE.test(e.name);
}

function buildPool(p: PlanInput, exercises: Exercise[]): Pool {
  const { limitIntensity } = assessProfileSafety(p);
  const levels = limitIntensity ? (['beginner'] as ExerciseLevel[]) : LEVELS_FOR[p.experience];
  const gym = p.location === 'gym';
  const owned = new Set(['body only', ...(gym ? GYM_EQUIPMENT : p.equipment.flatMap((e) => HOME_EQUIPMENT[e]))]);
  const hasBar = gym || p.equipment.includes('pullup_bar');
  const categories = new Set(['strength', 'cardio', 'stretching', 'plyometrics', ...(gym && p.experience === 'advanced' ? ['powerlifting'] : [])]);

  const usable = exercises.filter(
    (e) =>
      owned.has(e.equipment) &&
      (hasBar || !NEEDS_BAR.test(e.name)) &&
      levels.includes(e.level) &&
      categories.has(e.category) &&
      (!limitIntensity || e.lowImpact) &&
      // Jumping is not a beginner's first week.
      (e.category !== 'plyometrics' || p.experience !== 'beginner') &&
      (!p.pregnancy || pregnancySafe(e, p.pregnancy.stage)),
  );
  return { usable, limit: limitIntensity };
}

/** Exercises this profile can do: their equipment, level and safety limits. */
export const usableExercises = (p: PlanInput, exercises: Exercise[]) => buildPool(p, exercises).usable;

/**
 * Other exercises for the same muscles that this profile can do, best first: for "swap this one".
 * Timed moves are swapped for timed moves, so the plan's target still makes sense.
 */
export function swapOptions(current: Exercise, p: PlanInput, exercises: Exercise[], limit = 8): Exercise[] {
  const timed = isTimed(current);
  return usableExercises(p, exercises)
    .filter(
      (e) =>
        e.id !== current.id &&
        isTimed(e) === timed &&
        e.primaryMuscles.some((m) => current.primaryMuscles.includes(m)),
    )
    .sort(
      (a, b) =>
        b.priority - a.priority ||
        Number(b.force === current.force) - Number(a.force === current.force) ||
        b.imageUrls.length - a.imageUrls.length ||
        a.name.localeCompare(b.name),
    )
    .slice(0, limit);
}

/** Applies the user's standing swaps, skipping any that no longer fit (new injury, less equipment). */
function applySwaps(exercises: PlannedExercise[], swaps: Record<string, string> | undefined, pool: Pool): PlannedExercise[] {
  if (!swaps) return exercises;
  const ok = new Set(pool.usable.map((e) => e.id));
  const seen = new Set<string>();
  return exercises.map((e) => {
    const to = swaps[e.exerciseId];
    const next = to && ok.has(to) && !seen.has(to) ? { ...e, exerciseId: to } : e;
    seen.add(next.exerciseId);
    return next;
  });
}

const LEVEL_RANK: Record<ExerciseLevel, number> = { beginner: 0, intermediate: 1, expert: 2 };

function pick(slot: Slot, pool: Pool, avoid: Set<string>, preferLevel: ExerciseLevel): Exercise | undefined {
  const fits = (e: Exercise) =>
    !avoid.has(e.id) &&
    (slot.categories ? slot.categories.includes(e.category) : e.category !== 'stretching' && e.category !== 'cardio') &&
    (!slot.muscles.length || e.primaryMuscles.some((m) => slot.muscles.includes(m))) &&
    (!slot.force || e.force === slot.force);
  const rank = (a: Exercise, b: Exercise) =>
    b.priority - a.priority ||
    (a.mechanic === 'compound' ? 0 : 1) - (b.mechanic === 'compound' ? 0 : 1) ||
    Math.abs(LEVEL_RANK[a.level] - LEVEL_RANK[preferLevel]) - Math.abs(LEVEL_RANK[b.level] - LEVEL_RANK[preferLevel]) ||
    // More photos = easier to follow.
    b.imageUrls.length - a.imageUrls.length ||
    a.name.localeCompare(b.name);
  return pool.usable.filter(fits).sort(rank)[0];
}

function isTimed(e: Exercise) {
  return e.category === 'stretching' || e.category === 'cardio' || e.force === 'static';
}

function prescription(goal: Goal, experience: Experience, minutes: number, limit: boolean, ex: Exercise): PlannedExercise {
  let sets = experience === 'beginner' ? 2 : 3;
  if (experience === 'advanced' && minutes >= 60) sets = 4;
  if (limit) sets = 2;
  const target = isTimed(ex) ? (experience === 'beginner' || limit ? '30 s' : '45 s') : goal === 'fat_loss' ? '10–15' : '8–12';
  const restSec = goal === 'fat_loss' || limit ? 60 : 90;
  return { exerciseId: ex.id, sets, target, restSec };
}

export const estimateMinutes = (exercises: PlannedExercise[]) =>
  Math.round(5 + exercises.reduce((sum, e) => sum + (e.sets * (45 + e.restSec)) / 60, 0));

export const RECOVERY_SESSION_ID = 'recovery';
const WALK_ID = 'fs_brisk_walk';

function recoverySession(pool: Pool, focusMuscles: string[], all: Exercise[]): WorkoutSession {
  const exercises: PlannedExercise[] = [];
  const walk = all.find((e) => e.id === WALK_ID);
  if (walk) exercises.push({ exerciseId: walk.id, sets: 1, target: '20 min', restSec: 0 });
  const used = new Set<string>();
  for (const muscles of [focusMuscles, ['hamstrings', 'lower back'], ['quadriceps', 'glutes']]) {
    if (exercises.length >= 3) break;
    const s = pick({ label: 'stretch', muscles, categories: ['stretching'] }, pool, used, 'beginner');
    if (s) {
      used.add(s.id);
      exercises.push({ exerciseId: s.id, sets: 2, target: '30 s', restSec: 15 });
    }
  }
  return { id: RECOVERY_SESSION_ID, title: 'Recovery day', kind: 'recovery', exercises, estMinutes: estimateMinutes(exercises) || 20 };
}

export function generateWeeklyPlan(p: PlanInput, catalog: ExerciseCatalog): WeeklyPlan {
  const pool = buildPool(p, catalog.exercises);
  const count = EXERCISES_PER_SESSION[p.sessionMinutes] ?? 4;
  const preferLevel = LEVELS_FOR[p.experience].at(-1)!;

  const focus = catalog.focusAreas.filter((f) => p.focusAreas.includes(f.key) && f.muscles.length);
  const focusSlots: Slot[] = focus.map((f) => ({ label: f.key, muscles: f.muscles }));
  const focusLabel = focus.map((f) => f.label).join(' + ');
  const wantsFinisher = p.goal === 'fat_loss' && !pool.limit && count >= 4;

  const usedAcrossPlan = new Set<string>();
  const sessions = ['full_a', 'full_b'].map((id, i) => {
    const main = i === 0 ? [LEGS, PUSH, PULL] : [HINGE, PULL, PUSH];
    // With a focus area, keep two big full-body moves and give every other slot to the focus
    // (at least two exercises for it); otherwise round the session out with core and legs.
    const mainCount = focusSlots.length ? (count >= 6 ? 3 : 2) : count >= 4 ? 3 : 2;
    const focusRun = focusSlots.length === 1 ? [focusSlots[0], focusSlots[0], focusSlots[0]] : [...focusSlots, ...focusSlots];
    const extras = focusSlots.length ? focusRun : [CORE, i === 0 ? HINGE : LEGS];
    const wanted = [...main.slice(0, mainCount), ...extras];
    // If a slot has no usable exercise (e.g. pulling without equipment), fall back to these.
    const backups = [CORE, LEGS, ...focusSlots, PUSH, HINGE];

    const usedInSession = new Set<string>();
    const chosen: Exercise[] = [];
    const finisher = wantsFinisher ? pick(FINISHER, pool, usedAcrossPlan, preferLevel) : undefined;
    const strengthCount = count - (finisher ? 1 : 0);
    for (const slot of [...wanted, ...backups, ...backups]) {
      if (chosen.length >= strengthCount) break;
      // Prefer something not used in the other session, but allow repeats over an empty slot.
      const ex =
        pick(slot, pool, new Set([...usedInSession, ...usedAcrossPlan]), preferLevel) ?? pick(slot, pool, usedInSession, preferLevel);
      if (ex) {
        usedInSession.add(ex.id);
        chosen.push(ex);
      }
    }
    if (finisher) chosen.push(finisher);
    chosen.forEach((e) => usedAcrossPlan.add(e.id));

    const exercises = applySwaps(
      chosen.map((ex) => prescription(p.goal, p.experience, p.sessionMinutes, pool.limit, ex)),
      p.exerciseSwaps,
      pool,
    );
    const title = `Full body ${i === 0 ? 'A' : 'B'}${focusLabel ? ` · ${focusLabel}` : ''}`;
    return { id, title, kind: 'strength' as const, exercises, estMinutes: estimateMinutes(exercises) };
  });

  return {
    trainingWeekdays: trainingWeekdays(p.daysPerWeek),
    sessions,
    recovery: recoverySession(pool, focus.flatMap((f) => f.muscles), catalog.exercises),
    lowImpact: pool.limit,
  };
}

export const CUSTOM_SESSION_PREFIX = 'custom:';

/** A workout the user built, with sets, targets and rest chosen like the plan's own. */
export function customSession(w: CustomWorkout, p: PlanInput, exercises: Exercise[]): WorkoutSession {
  const pool = buildPool(p, exercises);
  const byId = new Map(exercises.map((e) => [e.id, e]));
  const planned = w.exerciseIds
    .map((id) => byId.get(id))
    .filter((e): e is Exercise => !!e)
    .map((e) => prescription(p.goal, p.experience, p.sessionMinutes, pool.limit, e));
  return { id: `${CUSTOM_SESSION_PREFIX}${w.id}`, title: w.name, kind: 'strength', exercises: planned, estMinutes: estimateMinutes(planned) };
}

/** Moves one exercise to the end, e.g. when its equipment is busy. */
export function moveToEnd<T>(items: T[], index: number): T[] {
  if (index < 0 || index >= items.length - 1) return items;
  return [...items.slice(0, index), ...items.slice(index + 1), items[index]];
}

export type TodayWorkout =
  | { kind: 'training'; session: WorkoutSession; isComeback: boolean; doneToday: boolean }
  | { kind: 'recovery'; session: WorkoutSession; doneToday: boolean };

export function weekdayOf(date: ISODate): number {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).getDay();
}

/**
 * Missed sessions never pile up: the next session is chosen by how many you
 * have completed, not by the calendar. After a long gap the volume is eased.
 */
export function getTodayWorkout(plan: WeeklyPlan, today: ISODate, history: WorkoutLogEntry[]): TodayWorkout {
  const done = history.filter((h) => h.status === 'done');
  const doneToday = done.some((h) => h.date === today);

  if (!plan.trainingWeekdays.includes(weekdayOf(today))) {
    return { kind: 'recovery', session: plan.recovery, doneToday };
  }

  const strengthDone = done.filter((h) => h.sessionId !== plan.recovery.id && h.date < today);
  const session = plan.sessions[strengthDone.length % plan.sessions.length];
  const lastDone = strengthDone.map((h) => h.date).sort().at(-1);
  const isComeback = !!lastDone && lastDone < addDays(today, -COMEBACK_GAP_DAYS);

  if (!isComeback) return { kind: 'training', session, isComeback, doneToday };

  const eased = session.exercises.map((e) => ({ ...e, sets: Math.max(1, e.sets - 1) }));
  return {
    kind: 'training',
    session: { ...session, title: `${session.title} · easing back in`, exercises: eased, estMinutes: estimateMinutes(eased) },
    isComeback,
    doneToday,
  };
}
