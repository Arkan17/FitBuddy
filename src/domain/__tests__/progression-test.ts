import { isPersonalBest, parseTarget, suggestNextSets, summarizeSets, type ExerciseLog } from '../progression';

const planned = { exerciseId: 'squat', sets: 3, target: '8–12', restSec: 90 };
const log = (date: string, reps: number[], weightKg?: number): ExerciseLog => ({
  date,
  exerciseId: 'squat',
  sets: reps.map((r) => ({ reps: r, weightKg })),
});

describe('parseTarget', () => {
  it('reads ranges, times and single numbers', () => {
    expect(parseTarget('8–12')).toEqual({ kind: 'reps', min: 8, max: 12 });
    expect(parseTarget('10-15')).toEqual({ kind: 'reps', min: 10, max: 15 });
    expect(parseTarget('30 s')).toEqual({ kind: 'time', seconds: 30 });
    expect(parseTarget('20 min')).toEqual({ kind: 'time', seconds: 1200 });
    expect(parseTarget('10')).toEqual({ kind: 'reps', min: 10, max: 10 });
  });
});

describe('suggestNextSets', () => {
  const base = { planned, equipment: 'dumbbell', limitIntensity: false };

  it('starts at the bottom of the range the first time', () => {
    expect(suggestNextSets({ ...base, history: [] }).reps).toBe(8);
  });

  it('adds a rep while working through the range', () => {
    const s = suggestNextSets({ ...base, history: [log('2026-10-10', [10, 9, 9], 5)] });
    expect(s).toMatchObject({ reps: 10, weightKg: 5 });
  });

  it('adds the smallest load step once every set hits the top', () => {
    const s = suggestNextSets({ ...base, history: [log('2026-10-10', [12, 12, 12], 5)] });
    expect(s).toMatchObject({ reps: 8, weightKg: 6 });
  });

  it('uses 2.5 kg steps on a barbell', () => {
    const s = suggestNextSets({ ...base, equipment: 'barbell', history: [log('2026-10-10', [12, 12, 12], 40)] });
    expect(s.weightKg).toBe(42.5);
  });

  it('never adds load for a low-intensity plan', () => {
    const s = suggestNextSets({ ...base, limitIntensity: true, history: [log('2026-10-10', [12, 12, 12], 5)] });
    expect(s.weightKg).toBe(5);
  });

  it('eases the load after two sessions below the range', () => {
    const s = suggestNextSets({ ...base, history: [log('2026-10-07', [7, 6, 6], 8), log('2026-10-10', [7, 6, 5], 8)] });
    expect(s).toMatchObject({ reps: 8, weightKg: 7 });
  });

  it('keeps adding reps on bodyweight moves, then suggests a harder variation', () => {
    const bw = { ...base, equipment: 'body only' };
    expect(suggestNextSets({ ...bw, history: [log('2026-10-10', [12, 12, 12])] }).reps).toBe(13);
    expect(suggestNextSets({ ...bw, history: [log('2026-10-10', [17, 17, 17])] }).note).toMatch(/harder variation/);
  });

  it('adds 5 s to holds once every set is complete', () => {
    const plank = { ...planned, target: '30 s' };
    const history: ExerciseLog[] = [{ date: '2026-10-10', exerciseId: 'plank', sets: [{ seconds: 30 }, { seconds: 30 }, { seconds: 32 }] }];
    expect(suggestNextSets({ ...base, planned: plank, equipment: 'body only', history }).seconds).toBe(37);
  });
});

describe('summaries and personal bests', () => {
  it('summarises sets', () => {
    expect(summarizeSets([{ reps: 12, weightKg: 5 }, { reps: 10, weightKg: 5 }])).toBe('12, 10 @ 5 kg');
    expect(summarizeSets([{ reps: 12 }, { reps: 10 }])).toBe('12, 10');
  });

  it('spots a new best', () => {
    const history = [log('2026-10-10', [10, 10, 10], 5)];
    expect(isPersonalBest(log('2026-10-12', [12, 12, 12], 5).sets, history)).toBe(true);
    expect(isPersonalBest(log('2026-10-12', [8, 8, 8], 5).sets, history)).toBe(false);
    expect(isPersonalBest(log('2026-10-12', [8], 5).sets, [])).toBe(false);
  });
});
