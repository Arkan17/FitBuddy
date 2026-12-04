import { dayMarks, daySummary, exerciseVolumeHistory, frequentExercises, monthGrid, workoutsInMonth, type HistoryData } from '../history';
import type { FoodIndex } from '../foods';

const foods = {
  roti: { key: 'roti', name: 'Roti', category: 'grain', role: 'base', tags: [], mealSlots: ['lunch'], quick: false, costTier: 1, variability: 0, units: [{ key: 'piece', label: '1', kcal: 100, proteinG: 3 }], imageUrl: null },
} as FoodIndex;

const data: HistoryData = {
  mealPlans: {
    '2026-10-05': [
      { id: '1', date: '2026-10-05', slot: 'lunch', position: 0, foodKey: 'roti', unitKey: 'piece', quantity: 2, status: 'eaten', updatedAt: '' },
      { id: '2', date: '2026-10-05', slot: 'dinner', position: 0, foodKey: 'roti', unitKey: 'piece', quantity: 1, status: 'pending', updatedAt: '' },
    ],
  },
  habitChecks: { '2026-10-06': ['walk'] },
  workoutLog: [
    { date: '2026-10-05', sessionId: 'a', status: 'done' },
    { date: '2026-10-07', sessionId: 'b', status: 'skipped' },
    { date: '2026-09-30', sessionId: 'a', status: 'done' },
  ],
  weightLogs: [{ date: '2026-10-05', weightKg: 70 }],
  sleepLogs: {},
  waterLogs: { '2026-10-05': 5 },
  exerciseLogs: [
    { date: '2026-10-01', exerciseId: 'squat', sets: [{ reps: 10 }, { reps: 10 }] },
    { date: '2026-10-05', exerciseId: 'squat', sets: [{ reps: 12, weightKg: 5 }] },
    { date: '2026-10-05', exerciseId: 'plank', sets: [{ seconds: 30 }] },
  ],
};

describe('history', () => {
  it('lays out a month in Monday-first weeks', () => {
    const weeks = monthGrid(2026, 9); // October 2026 starts on a Thursday
    expect(weeks[0]).toEqual([null, null, null, '2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04']);
    expect(weeks.flat().filter(Boolean)).toHaveLength(31);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
  });

  it('marks workouts done, food eaten and habits ticked', () => {
    expect(dayMarks('2026-10-05', data)).toEqual({ workout: true, food: true, habits: false });
    expect(dayMarks('2026-10-07', data)).toEqual({ workout: false, food: false, habits: false });
    expect(dayMarks('2026-10-06', data).habits).toBe(true);
  });

  it('summarises one day', () => {
    const s = daySummary('2026-10-05', data, foods);
    expect(s.eaten).toEqual({ kcal: 200, proteinG: 6, items: 1 });
    expect(s.weightKg).toBe(70);
    expect(s.waterGlasses).toBe(5);
    expect(s.workout).toBe('done');
    expect(s.exercises.map((e) => e.exerciseId)).toEqual(['squat', 'plank']);
    expect(daySummary('2026-10-07', data, foods).workout).toBe('skipped');
  });

  it('counts workout days in a month', () => {
    expect(workoutsInMonth(data.workoutLog, 2026, 9)).toBe(1);
    expect(workoutsInMonth(data.workoutLog, 2026, 8)).toBe(1);
  });

  it('charts exercises logged at least twice', () => {
    expect(frequentExercises(data.exerciseLogs)).toEqual(['squat']);
    expect(exerciseVolumeHistory(data.exerciseLogs, 'squat')).toEqual([
      { date: '2026-10-01', value: 20 },
      { date: '2026-10-05', value: 60 },
    ]);
  });
});
