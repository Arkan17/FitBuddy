import { testCatalog } from '@/catalog/__fixtures__/catalog';

import { NO_SAFETY_CONCERNS } from '../profile';
import { customSession, generateWeeklyPlan, moveToEnd, pregnancySafe, swapOptions, usableExercises } from '../workouts';

const EX = testCatalog.exercisesById;
const profile = {
  goal: 'fat_loss' as const,
  experience: 'intermediate' as const,
  location: 'gym' as const,
  equipment: [] as never[],
  daysPerWeek: 3,
  sessionMinutes: 45 as const,
  safety: NO_SAFETY_CONCERNS,
  age: 32,
  focusAreas: ['full_body'],
};

describe('swapOptions', () => {
  const first = generateWeeklyPlan(profile, testCatalog).sessions[0].exercises[0];
  const current = EX[first.exerciseId];

  it('offers usable exercises for the same muscles, never the current one', () => {
    const usable = new Set(usableExercises(profile, testCatalog.exercises).map((e) => e.id));
    const options = swapOptions(current, profile, testCatalog.exercises);
    expect(options.length).toBeGreaterThan(0);
    for (const o of options) {
      expect(o.id).not.toBe(current.id);
      expect(usable.has(o.id)).toBe(true);
      expect(o.primaryMuscles.some((m) => current.primaryMuscles.includes(m))).toBe(true);
    }
  });

  it('respects home equipment', () => {
    const home = { ...profile, location: 'home' as const };
    for (const o of swapOptions(current, home, testCatalog.exercises)) expect(o.equipment).toBe('body only');
  });

  it('remembered swaps replace the exercise in the plan', () => {
    const to = swapOptions(current, profile, testCatalog.exercises)[0];
    const swapped = generateWeeklyPlan({ ...profile, exerciseSwaps: { [current.id]: to.id } }, testCatalog);
    const ids = swapped.sessions.flatMap((s) => s.exercises.map((e) => e.exerciseId));
    expect(ids).toContain(to.id);
    expect(ids).not.toContain(current.id);
  });

  it('ignores a remembered swap the profile can no longer do', () => {
    const gymOnly = testCatalog.exercises.find((e) => e.equipment === 'machine')!;
    const home = { ...profile, location: 'home' as const };
    const plain = generateWeeklyPlan(home, testCatalog);
    const homeFirst = plain.sessions[0].exercises[0].exerciseId;
    const swapped = generateWeeklyPlan({ ...home, exerciseSwaps: { [homeFirst]: gymOnly.id } }, testCatalog);
    expect(swapped.sessions[0].exercises[0].exerciseId).toBe(homeFirst);
  });
});

describe('custom workouts', () => {
  it('turns chosen exercises into a session with the plan’s sets and rest', () => {
    const ids = usableExercises(profile, testCatalog.exercises).slice(0, 3).map((e) => e.id);
    const s = customSession({ id: 'w1', name: 'Arms', exerciseIds: [...ids, 'missing'] }, profile, testCatalog.exercises);
    expect(s.id).toBe('custom:w1');
    expect(s.exercises.map((e) => e.exerciseId)).toEqual(ids);
    expect(s.exercises.every((e) => e.sets >= 2 && e.restSec > 0)).toBe(true);
    expect(s.estMinutes).toBeGreaterThan(5);
  });

  it('moves an exercise to the end', () => {
    expect(moveToEnd(['a', 'b', 'c'], 0)).toEqual(['b', 'c', 'a']);
    expect(moveToEnd(['a', 'b', 'c'], 2)).toEqual(['a', 'b', 'c']);
  });
});

describe('pregnancy and postpartum', () => {
  const crunch = testCatalog.exercises.find((e) => /crunch/i.test(e.name))!;
  const plank = testCatalog.exercises.find((e) => /^plank$/i.test(e.name))!;

  it('leaves out crunches and lying-on-the-back moves while pregnant', () => {
    expect(pregnancySafe(crunch, 'pregnant')).toBe(false);
    expect(pregnancySafe(crunch, 'postpartum')).toBe(false);
    expect(pregnancySafe(plank, 'pregnant')).toBe(true);
  });

  it('builds a low-impact plan without them', () => {
    const plan = generateWeeklyPlan({ ...profile, pregnancy: { stage: 'pregnant', since: '2027-02-01' } }, testCatalog);
    expect(plan.lowImpact).toBe(true);
    const ids = plan.sessions.flatMap((s) => s.exercises.map((e) => EX[e.exerciseId]));
    for (const e of ids) expect(pregnancySafe(e, 'pregnant')).toBe(true);
  });
});
