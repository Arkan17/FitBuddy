import type { ISODate } from './streaks';
import type { PlannedExercise } from './workouts';

/** One completed set. Reps for rep-based moves, seconds for holds and timed cardio. */
export interface SetLog {
  reps?: number;
  seconds?: number;
  /** Added load in kg; absent or 0 = bodyweight. */
  weightKg?: number;
}

export interface ExerciseLog {
  date: ISODate;
  exerciseId: string;
  sets: SetLog[];
}

export type ParsedTarget = { kind: 'reps'; min: number; max: number } | { kind: 'time'; seconds: number };

/** Reads plan targets such as "8–12", "10", "30 s" or "20 min". */
export function parseTarget(target: string): ParsedTarget {
  const t = target.trim().toLowerCase();
  const time = t.match(/^(\d+)\s*(s|sec|min)/);
  if (time) return { kind: 'time', seconds: Number(time[1]) * (time[2] === 'min' ? 60 : 1) };
  const range = t.match(/^(\d+)\s*[–-]\s*(\d+)/);
  if (range) return { kind: 'reps', min: Number(range[1]), max: Number(range[2]) };
  const n = Number.parseInt(t, 10);
  return { kind: 'reps', min: Number.isFinite(n) ? n : 10, max: Number.isFinite(n) ? n : 10 };
}

/** Smallest sensible load jump for the equipment. */
export const weightStepFor = (equipment: string) => (equipment === 'barbell' || equipment === 'machine' || equipment === 'cable' ? 2.5 : 1);

/** Whether the exercise can take added load at all. */
export const isWeighted = (equipment: string) => equipment !== 'body only' && equipment !== 'bands' && equipment !== 'other';

export interface NextSetSuggestion {
  reps?: number;
  seconds?: number;
  weightKg?: number;
  /** Short coaching line, e.g. "Add 1 kg and restart at 8 reps". */
  note: string;
  /** Human summary of the last session, e.g. "12, 12, 10 @ 5 kg". */
  lastSummary?: string;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export function summarizeSets(sets: SetLog[]): string {
  if (!sets.length) return '';
  const values = sets.map((s) => (s.seconds !== undefined ? `${s.seconds}s` : `${s.reps ?? 0}`)).join(', ');
  const weights = [...new Set(sets.map((s) => s.weightKg ?? 0))];
  if (weights.length === 1 && weights[0] > 0) return `${values} @ ${weights[0]} kg`;
  if (weights.some((w) => w > 0)) return sets.map((s) => `${s.seconds ?? s.reps ?? 0}${s.weightKg ? `×${s.weightKg}kg` : ''}`).join(', ');
  return values;
}

interface SuggestInput {
  planned: PlannedExercise;
  /** This exercise's past logs, any order. */
  history: ExerciseLog[];
  equipment: string;
  /** From the safety screening: no load increases, reps stay within the range. */
  limitIntensity: boolean;
}

/**
 * Double progression: fill the rep range first, then add the smallest load step and start
 * again at the bottom of the range. Bodyweight moves keep adding reps, then suggest a
 * harder variation. Struggling twice in a row eases the load back down.
 */
export function suggestNextSets({ planned, history, equipment, limitIntensity }: SuggestInput): NextSetSuggestion {
  const target = parseTarget(planned.target);
  const past = [...history].filter((h) => h.sets.length).sort((a, b) => a.date.localeCompare(b.date));
  const last = past.at(-1);

  if (target.kind === 'time') {
    if (!last) return { seconds: target.seconds, note: `Hold for ${target.seconds} s with steady breathing.` };
    const done = last.sets.map((s) => s.seconds ?? 0);
    const lastSummary = summarizeSets(last.sets);
    const cap = limitIntensity ? target.seconds : Math.max(target.seconds * 2, 60);
    if (Math.min(...done) >= target.seconds && last.sets.length >= planned.sets) {
      const seconds = Math.min(cap, Math.max(...done) + 5);
      return seconds > Math.max(...done)
        ? { seconds, lastSummary, note: `You held every set. Try ${seconds} s today.` }
        : { seconds, lastSummary, note: 'Solid holds. Keep this time and focus on form.' };
    }
    return { seconds: target.seconds, lastSummary, note: `Aim for the full ${target.seconds} s on each set.` };
  }

  const { min, max } = target;
  const weighted = isWeighted(equipment);
  if (!last) {
    return {
      reps: min,
      note: weighted
        ? `First time: pick a weight you can lift ${max} times, then do ${min}–${max} reps with good form.`
        : `First time: aim for ${min}–${max} clean reps. Stop 1–2 reps before your form breaks.`,
    };
  }

  const lastSummary = summarizeSets(last.sets);
  const reps = last.sets.map((s) => s.reps ?? 0);
  const lowest = Math.min(...reps);
  const weight = Math.max(0, ...last.sets.map((s) => s.weightKg ?? 0));
  const allSets = last.sets.length >= planned.sets;
  const step = weightStepFor(equipment);

  // Two sessions in a row below the range with load: ease back.
  const prev = past.at(-2);
  const prevLowest = prev ? Math.min(...prev.sets.map((s) => s.reps ?? 0)) : Infinity;
  if (weight > 0 && lowest < min && prevLowest < min) {
    const lighter = round1(Math.max(0, weight - step));
    return { reps: min, weightKg: lighter, lastSummary, note: `Two tough sessions. Drop to ${lighter} kg and own ${min}–${max} reps.` };
  }

  if (allSets && lowest >= max) {
    if (weight > 0 && !limitIntensity) {
      const heavier = round1(weight + step);
      return { reps: min, weightKg: heavier, lastSummary, note: `You hit ${max} on every set 💪 Add ${step} kg and restart at ${min} reps.` };
    }
    if (limitIntensity) return { reps: max, weightKg: weight || undefined, lastSummary, note: 'Great control. Keep this level — steady is perfect for you.' };
    const more = lowest + 1;
    return more >= max + 6
      ? { reps: max, lastSummary, note: 'You’ve outgrown this one. Tap Swap for a harder variation.' }
      : { reps: more, lastSummary, note: `Every set at ${lowest}+ reps. Go for ${more} today.` };
  }

  const nextReps = Math.min(max, Math.max(min, lowest + 1));
  return {
    reps: nextReps,
    weightKg: weight || undefined,
    lastSummary,
    note: lowest < min ? `Same as last time — get every set to ${min} reps first.` : `Beat last time: ${nextReps} reps on every set.`,
  };
}

/** Total work, used to spot a new personal best. Bodyweight reps count as 1 kg each. */
export const sessionVolume = (sets: SetLog[]) => sets.reduce((sum, s) => sum + (s.reps ?? 0) * Math.max(1, s.weightKg ?? 0) + (s.seconds ?? 0) / 10, 0);

export function isPersonalBest(today: SetLog[], history: ExerciseLog[]): boolean {
  if (!history.length || !today.length) return false;
  const best = Math.max(...history.map((h) => sessionVolume(h.sets)));
  return sessionVolume(today) > best;
}
