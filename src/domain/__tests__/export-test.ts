import { buildExport, dailyLogCsv } from '../export';
import type { UserData } from '@/store/app-store';

const data: UserData = {
  profile: null,
  habitChecks: { '2026-10-20': ['sleep_on_time', 'walk'] },
  workoutLog: [{ date: '2026-10-21', sessionId: 'a', status: 'done' }],
  mealPlans: {
    '2026-10-20': [
      { id: '1', date: '2026-10-20', slot: 'lunch', position: 0, foodKey: 'roti', unitKey: 'piece', quantity: 2, status: 'eaten', updatedAt: '' },
      { id: '2', date: '2026-10-20', slot: 'dinner', position: 0, foodKey: 'dal', unitKey: 'katori', quantity: 1, status: 'pending', updatedAt: '' },
      { id: '3', date: '2026-10-20', slot: 'dinner', position: 1, foodKey: 'gone', unitKey: 'x', quantity: 1, status: 'eaten', updatedAt: '' },
    ],
  },
  weightLogs: [{ date: '2026-10-21', weightKg: 70.5 }],
  sleepLogs: { '2026-10-20': 7 },
  waterLogs: { '2026-10-20': 6 },
  checkins: [],
  exerciseLogs: [],
  family: [],
  measurements: [],
  customFoods: [{ id: 'c', name: 'Aloo "special", spicy', category: 'snack', mealSlots: ['lunch'], unitLabel: '1 plate', kcal: 300, proteinG: 6, updatedAt: '' }],
};

const lookup = (foodKey: string, _unit: string, quantity: number) => (foodKey === 'roti' ? { kcal: 85 * quantity, proteinG: 3 * quantity } : null);

describe('data export', () => {
  it('includes account data and device-only data, but not photo files', () => {
    const out = buildExport(
      {
        ...data,
        coachMessages: [{ id: 'm', sender: 'user', text: 'hi', timestamp: 't' }],
        healthDays: { '2026-10-20': { steps: 5000 } },
        progressPhotos: { '2026-10-21': 'b.jpg', '2026-10-01': 'a.jpg' },
      },
      new Date('2026-10-24T00:00:00Z'),
    );
    expect(out.formatVersion).toBe(1);
    expect(out.account.customFoods).toHaveLength(1);
    expect(out.onThisPhoneOnly.progressPhotoDates).toEqual(['2026-10-01', '2026-10-21']);
    expect(JSON.stringify(out)).not.toContain('.jpg');
    expect(out.onThisPhoneOnly.coachMessages[0]).toEqual({ sender: 'user', text: 'hi', timestamp: 't' });
  });

  it('writes one CSV row per day with only eaten, known foods counted', () => {
    const lines = dailyLogCsv(data, lookup).trim().split('\n');
    expect(lines[0]).toBe('date,kcal_eaten,protein_g_eaten,weight_kg,sleep_hours,water_glasses,workout,habits_done');
    expect(lines[1]).toBe('2026-10-20,170,6,,7,6,,2');
    expect(lines[2]).toBe('2026-10-21,,,70.5,,,done,');
  });
});
