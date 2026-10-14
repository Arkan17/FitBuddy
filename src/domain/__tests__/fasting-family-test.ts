import { FOODS } from '@/catalog/__fixtures__/catalog';

import { familyCookingPlan, memberTargets, type FamilyMember } from '../family';
import { applyFastingToWorkout, fastingCalorieTarget, fastingDayNumber, isFastingDay, VRAT_FOOD_KEYS } from '../fasting';
import { createDayPlan } from '../meal-plan';
import type { TodayWorkout, WorkoutSession } from '../workouts';

let n = 0;
const newId = () => `id-${++n}`;
const profile = {
  dietType: 'vegetarian' as const,
  householdFoods: ['roti', 'rice', 'poha', 'dal', 'mixed_sabzi', 'curd', 'milk'],
  budget: 'tight' as const,
};

describe('fasting days', () => {
  const navratri = { mode: 'navratri' as const, startDate: '2026-10-11', endDate: '2026-10-19' };

  it('knows which days are in the period', () => {
    expect(isFastingDay(navratri, '2026-10-11')).toBe(true);
    expect(isFastingDay(navratri, '2026-10-19')).toBe(true);
    expect(isFastingDay(navratri, '2026-10-20')).toBe(false);
    expect(isFastingDay(undefined, '2026-10-12')).toBe(false);
    expect(fastingDayNumber(navratri, '2026-10-13')).toEqual({ day: 3, total: 9 });
  });

  it('plans a vrat day only from vrat foods, with no roti, rice or dal', () => {
    const items = createDayPlan({ date: '2026-10-12', profile, calorieTarget: 1800, foods: FOODS, newId, fastingMode: 'navratri' });
    expect(items.length).toBeGreaterThan(0);
    expect(items.every((i) => VRAT_FOOD_KEYS.has(i.foodKey))).toBe(true);
  });

  it('keeps a vegan vrat free of dairy', () => {
    const items = createDayPlan({ date: '2026-10-12', profile: { ...profile, dietType: 'vegan' }, calorieTarget: 1800, foods: FOODS, newId, fastingMode: 'navratri' });
    expect(items.some((i) => ['curd', 'milk', 'paneer', 'chaas'].includes(i.foodKey))).toBe(false);
  });

  it('plans only sehri and iftar in Ramadan, opening iftar with dates', () => {
    const items = createDayPlan({ date: '2026-10-12', profile, calorieTarget: 1800, foods: FOODS, newId, fastingMode: 'ramadan' });
    expect(new Set(items.map((i) => i.slot))).toEqual(new Set(['breakfast', 'dinner']));
    expect(items.find((i) => i.slot === 'dinner' && i.position === 0)?.foodKey).toBe('dates');
  });

  it('never stacks a big deficit on a fasting day', () => {
    expect(fastingCalorieTarget(1700, 2300)).toBe(2000);
    expect(fastingCalorieTarget(2200, 2300)).toBe(2200);
  });

  const recovery: WorkoutSession = { id: 'recovery', title: 'Recovery day', kind: 'recovery', exercises: [], estMinutes: 20 };
  const training: TodayWorkout = {
    kind: 'training',
    isComeback: false,
    doneToday: false,
    session: { id: 'full_a', title: 'Full body A', kind: 'strength', estMinutes: 30, exercises: [{ exerciseId: 'x', sets: 3, target: '8–12', restSec: 60 }] },
  };

  it('lightens training on a vrat and rests on Karva Chauth', () => {
    const eased = applyFastingToWorkout(training, 'navratri', recovery);
    expect(eased.session.exercises[0].sets).toBe(2);
    expect(applyFastingToWorkout(training, 'karva_chauth', recovery).kind).toBe('recovery');
  });
});

describe('family kitchen', () => {
  const papa: FamilyMember = {
    id: 'papa',
    name: 'Papa',
    age: 58,
    sex: 'male',
    heightCm: 168,
    weightKg: 76,
    activityLevel: 'sedentary',
    goal: 'maintain',
    dietType: 'vegetarian',
    health: { heartCondition: false, pregnantOrPostpartum: false, diabetesOrBpMedication: false },
  };

  it('gives a maintaining member their maintenance calories', () => {
    const t = memberTargets(papa);
    expect(t.kcal).toBeGreaterThan(1600);
    expect(t.kcal).toBeLessThan(2100);
  });

  it('keeps safety rules for members too', () => {
    const pregnant = { ...papa, sex: 'female' as const, goal: 'fat_loss' as const, health: { ...papa.health, pregnantOrPostpartum: true } };
    const maintain = memberTargets({ ...pregnant, goal: 'maintain' });
    expect(memberTargets(pregnant).kcal).toBeGreaterThanOrEqual(maintain.kcal - 50);
  });

  const item = (foodKey: string, unitKey: string, quantity: number) => ({
    id: foodKey,
    date: '2026-10-12',
    slot: 'lunch' as const,
    position: 0,
    foodKey,
    unitKey,
    quantity,
    status: 'pending' as const,
    updatedAt: '',
  });

  it('scales each plate and adds up what to cook', () => {
    const me = { name: 'You', kcal: 2000, proteinG: 100, dietType: 'non_vegetarian' as const };
    const rows = familyCookingPlan({
      items: [item('roti', 'piece', 4), item('chicken_curry', 'katori', 1), item('mixed_sabzi', 'katori', 1)],
      me,
      members: [{ ...papa, id: 'p2' }],
      foods: FOODS,
    });
    const roti = rows.find((r) => r.foodKey === 'roti')!;
    expect(roti.shares[0].quantity).toBe(4);
    expect(roti.shares[1].quantity).toBeGreaterThan(2);
    expect(roti.total).toBe(roti.shares.reduce((a, s) => a + (s.quantity ?? 0), 0));
    // Vegetarian Papa gets no chicken, and it isn't counted for him.
    const chicken = rows.find((r) => r.foodKey === 'chicken_curry')!;
    expect(chicken.shares[1].quantity).toBeNull();
    expect(chicken.total).toBe(1);
    expect(rows.find((r) => r.foodKey === 'mixed_sabzi')!.total).toBe(2);
  });
});
