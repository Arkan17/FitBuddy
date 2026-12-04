/**
 * Everyday words for gym terms, so someone new knows what a move works and how to do the numbers.
 */

const MUSCLES: Record<string, string> = {
  abdominals: 'belly (abs)',
  hamstrings: 'back of thighs',
  adductors: 'inner thighs',
  abductors: 'outer hips',
  quadriceps: 'front of thighs',
  biceps: 'front of arms',
  triceps: 'back of arms',
  shoulders: 'shoulders',
  chest: 'chest',
  'middle back': 'upper back',
  lats: 'sides of back',
  'lower back': 'lower back',
  traps: 'upper shoulders',
  calves: 'calves',
  glutes: 'hips and bum',
  forearms: 'forearms',
  neck: 'neck',
};

/** "quadriceps" → "front of thighs". Unknown names pass through. */
export const plainMuscle = (muscle: string) => MUSCLES[muscle] ?? muscle;

/** Up to `max` distinct muscles in plain words, e.g. "front of thighs, back of arms". */
export function plainMuscles(muscles: string[], max = 3): string {
  return [...new Set(muscles.map(plainMuscle))].slice(0, max).join(', ');
}

/** "60" → "1 min", "90" → "1½ min", "45" → "45 sec". */
export function restLabel(seconds: number): string {
  if (seconds < 60 || seconds % 30 !== 0) return `${seconds} sec`;
  const mins = seconds / 60;
  return `${Number.isInteger(mins) ? mins : `${Math.floor(mins)}½`} min`;
}

/** "2 rounds of 10–15" for sets × reps; a single set reads as just its target. */
export const setsLabel = (sets: number, target: string) => (sets > 1 ? `${sets} rounds of ${target}` : target);
