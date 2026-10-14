import { testCatalog } from '@/catalog/__fixtures__/catalog';

import { generateWeeklyPlan, getTodayWorkout, type WorkoutLogEntry } from '../workouts';
import { NO_SAFETY_CONCERNS } from '../profile';
import { assessSafety } from '../safety';

const EX = testCatalog.exercisesById;
const plan = (p: Parameters<typeof generateWeeklyPlan>[0]) => generateWeeklyPlan(p, testCatalog);

const profile = {
  goal: 'fat_loss' as const,
  experience: 'intermediate' as const,
  location: 'home' as const,
  equipment: [] as never[],
  daysPerWeek: 3,
  sessionMinutes: 30 as const,
  safety: NO_SAFETY_CONCERNS,
  age: 32,
  focusAreas: ['full_body'],
};

// 2026-10-12 is a Monday; 3-day plans train Mon/Wed/Fri.
const MONDAY = '2026-10-12';
const TUESDAY = '2026-10-13';

describe('assessSafety', () => {
  it('is clear when nothing is flagged', () => {
    expect(assessSafety(NO_SAFETY_CONCERNS, 30).level).toBe('clear');
  });

  it('asks to consult a doctor for chest pain', () => {
    const a = assessSafety({ ...NO_SAFETY_CONCERNS, chestPainOrFainting: true }, 30);
    expect(a.level).toBe('consult');
    expect(a.limitIntensity).toBe(true);
  });

  it('flags caution at 65+', () => {
    expect(assessSafety(NO_SAFETY_CONCERNS, 67).level).toBe('caution');
  });
});

describe('generateWeeklyPlan', () => {
  const ids = (p: ReturnType<typeof plan>) => p.sessions.flatMap((s) => s.exercises.map((e) => e.exerciseId));

  it('uses only bodyweight exercises when no equipment is available', () => {
    for (const id of ids(plan(profile))) expect(EX[id].equipment).toBe('body only');
  });

  it('never needs a pull-up bar the user does not have', () => {
    for (const id of ids(plan(profile))) expect(EX[id].name).not.toMatch(/pull-?up|chin-?up/i);
  });

  it('uses gym equipment for gym users', () => {
    expect(ids(plan({ ...profile, location: 'gym' })).some((id) => EX[id].equipment !== 'body only')).toBe(true);
  });

  it('sizes sessions to the time available', () => {
    expect(plan({ ...profile, sessionMinutes: 20 }).sessions[0].exercises).toHaveLength(3);
    expect(plan({ ...profile, sessionMinutes: 60, location: 'gym' }).sessions[0].exercises).toHaveLength(6);
  });

  it('gives a single focus area at least two exercises even in a 30-minute session', () => {
    const belly = plan({ ...profile, experience: 'beginner', focusAreas: ['belly'] });
    for (const s of belly.sessions) {
      expect(s.exercises.filter((e) => EX[e.exerciseId].primaryMuscles.includes('abdominals')).length).toBeGreaterThanOrEqual(2);
    }
  });

  it('never uses walking as a strength-day exercise', () => {
    for (const id of ids(plan({ ...profile, experience: 'beginner' }))) expect(id).not.toBe('fs_brisk_walk');
  });

  it('adds work for the chosen focus area', () => {
    const belly = plan({ ...profile, focusAreas: ['belly'], sessionMinutes: 45 });
    for (const s of belly.sessions) {
      const core = s.exercises.filter((e) => EX[e.exerciseId].primaryMuscles.includes('abdominals'));
      expect(core.length).toBeGreaterThanOrEqual(2);
    }
    expect(belly.sessions[0].title).toContain('Belly');
  });

  it('only prescribes low-impact, beginner moves when intensity is limited', () => {
    const p = plan({
      ...profile,
      experience: 'advanced',
      location: 'gym',
      safety: { ...NO_SAFETY_CONCERNS, heartCondition: true },
    });
    expect(p.lowImpact).toBe(true);
    for (const e of p.sessions.flatMap((s) => s.exercises)) {
      expect(EX[e.exerciseId].lowImpact).toBe(true);
      expect(EX[e.exerciseId].level).toBe('beginner');
      expect(e.sets).toBeLessThanOrEqual(2);
    }
  });

  it('builds a recovery day from a walk and stretches', () => {
    const r = plan(profile).recovery;
    expect(r.exercises[0].exerciseId).toBe('fs_brisk_walk');
    expect(r.exercises.slice(1).every((e) => EX[e.exerciseId].category === 'stretching')).toBe(true);
  });
});

describe('getTodayWorkout', () => {
  const weekly = plan(profile);

  it('gives a recovery day on non-training days', () => {
    expect(getTodayWorkout(weekly, TUESDAY, []).kind).toBe('recovery');
  });

  it('continues the sequence instead of piling up missed sessions', () => {
    const history: WorkoutLogEntry[] = [{ date: '2026-10-05', sessionId: 'full_a', status: 'done' }];
    // Missed Wed & Fri last week; Monday continues with session B, not a double load.
    const t = getTodayWorkout(weekly, MONDAY, history);
    expect(t.kind).toBe('training');
    expect(t.session.id).toBe('full_b');
  });

  it('eases volume after a long break', () => {
    const history: WorkoutLogEntry[] = [{ date: '2026-09-14', sessionId: 'full_a', status: 'done' }];
    const t = getTodayWorkout(weekly, MONDAY, history);
    expect(t.kind === 'training' && t.isComeback).toBe(true);
    const normal = weekly.sessions[1].exercises.map((e) => e.sets);
    t.session.exercises.forEach((e, i) => expect(e.sets).toBe(Math.max(1, normal[i] - 1)));
  });
});
