import type { Exercise } from '@/catalog/types';

import type { PlannedExercise } from './workouts';

/**
 * What the voice coach says during a workout, so people can train without watching the screen.
 * Short, plain sentences: they are heard over gym music.
 */

/** "8–12" reads badly aloud; "30 s" too. */
export function spokenTarget(target: string): string {
  return target
    .replace(/(\d+)\s*[–-]\s*(\d+)/, '$1 to $2')
    .replace(/(\d+)\s*s\b/, '$1 seconds')
    .replace(/(\d+)\s*min\b/, '$1 minutes');
}

const LEGS = ['quadriceps', 'glutes', 'hamstrings', 'calves', 'adductors', 'abductors'];
const CORE = ['abdominals', 'lower back'];

/** One form reminder that fits the movement. */
export function formCue(ex: Pick<Exercise, 'category' | 'force' | 'primaryMuscles'>): string {
  if (ex.category === 'stretching') return 'Breathe slowly and ease into it. No bouncing.';
  if (ex.category === 'cardio' || ex.category === 'plyometrics') return 'Land softly and keep your breathing steady.';
  if (ex.primaryMuscles.some((m) => CORE.includes(m))) return 'Brace your core and keep your lower back steady.';
  if (ex.primaryMuscles.some((m) => LEGS.includes(m))) return 'Chest up, knees in line with your toes.';
  if (ex.force === 'pull') return 'Squeeze your shoulder blades together. No swinging.';
  if (ex.force === 'push') return 'Keep your core tight and lower slowly.';
  return 'Move with control, and breathe out on the effort.';
}

const setLine = (item: PlannedExercise, setNumber: number) => `Set ${setNumber} of ${item.sets}, ${spokenTarget(item.target)}.`;

export const cueExerciseStart = (ex: Exercise, item: PlannedExercise, setNumber = 1) =>
  `${ex.name}. ${setLine(item, setNumber)} ${formCue(ex)}`;

export const cueRest = (seconds: number) => `Rest ${seconds} seconds.`;

export const cueGetReady = 'Get ready.';

export const cueRestOver = (ex: Exercise, item: PlannedExercise, setNumber: number) =>
  setNumber === 1 ? `Rest complete! Next exercise: ${cueExerciseStart(ex, item)}` : `Rest complete! ${setLine(item, setNumber)}`;

export const cueFinished = 'Workout complete. Great job, see you next session!';
