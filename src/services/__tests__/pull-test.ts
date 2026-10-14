import { fetchUserData } from '../pull';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const mockTables: Record<string, Record<string, unknown>[]> = {
  profiles: [
    {
      display_name: null,
      age: 30,
      sex: 'female',
      height_cm: 160,
      weight_kg: '62.50',
      goal: 'fat_loss',
      focus_areas: ['full_body'],
      experience: 'beginner',
      activity_level: 'light',
      training_location: 'home',
      days_per_week: 3,
      session_minutes: 30,
      equipment: [],
      diet_type: 'vegetarian',
      budget: 'moderate',
      household_foods: ['roti', 'dal', 'rice'],
      wake_time: '06:30:00',
      sleep_time: '22:30:00',
      workout_time: '07:00:00',
      reminders: { workout: true, meals: false, sleep: false, weighIn: false },
      safety: {
        heartCondition: false,
        chestPainOrFainting: false,
        pregnantOrPostpartum: false,
        eatingDisorderHistory: false,
        recentSurgeryOrInjury: false,
        diabetesOrBpMedication: false,
      },
      calorie_offset_kcal: -100,
      fasting: null,
      program: { key: 'lose_belly', weeks: 12, startDate: '2026-10-01' },
      created_at: '2026-10-01T00:00:00Z',
    },
  ],
  meal_plan_items: [
    {
      id: 'a',
      plan_date: '2026-10-14',
      meal_slot: 'lunch',
      position: 0,
      food_key: 'roti',
      unit_key: 'piece',
      quantity: 2,
      status: 'skipped',
      skip_reason: 'ate_outside',
      substitute_for: null,
      updated_at: '2026-10-14T08:00:00Z',
    },
  ],
  habit_checks: [
    { checked_on: '2026-10-14', habit_key: 'water' },
    { checked_on: '2026-10-14', habit_key: 'walk' },
  ],
  sleep_logs: [{ logged_on: '2026-10-14', hours: '7.5' }],
};

// A page of rows from a fake query builder that supports select().order().range().
function mockFrom(table: string) {
  const builder = {
    select: () => builder,
    order: () => builder,
    range: async () => ({ data: mockTables[table] ?? [], error: null }),
  };
  return builder;
}

jest.mock('../supabase', () => ({ supabase: { from: (t: string) => mockFrom(t) } }));

test('server rows become the same shapes the app stores', async () => {
  const data = await fetchUserData();
  expect(data.profile).toMatchObject({ weightKg: 62.5, wakeTime: '06:30', calorieOffsetKcal: -100, program: { key: 'lose_belly' } });
  expect(data.profile?.displayName).toBeUndefined();
  expect(data.mealPlans['2026-10-14']).toEqual([expect.objectContaining({ id: 'a', slot: 'lunch', skipReason: 'ate_outside', substituteFor: undefined })]);
  expect(data.habitChecks).toEqual({ '2026-10-14': ['water', 'walk'] });
  expect(data.sleepLogs).toEqual({ '2026-10-14': 7.5 });
  expect(data.family).toEqual([]);
});

test('a profile the app cannot read is dropped instead of crashing', async () => {
  const original = mockTables.profiles;
  mockTables.profiles = [{ ...original[0], age: 12 }];
  expect((await fetchUserData()).profile).toBeNull();
  mockTables.profiles = original;
});
