import { FOODS } from '@/catalog/__fixtures__/catalog';

import { createDayPlan, dayNumber, dayTotals, suggestSubstitutes, type MealPlanItem } from '../meal-plan';

const profile = {
  dietType: 'vegetarian' as const,
  householdFoods: ['roti', 'rice', 'poha', 'dal', 'rajma_chole', 'mixed_sabzi', 'curd', 'milk', 'sprouts'],
  budget: 'tight' as const,
};

let n = 0;
const newId = () => `id-${++n}`;

describe('createDayPlan', () => {
  const items = createDayPlan({ date: '2026-10-12', profile, calorieTarget: 1900, foods: FOODS, newId });

  it('creates pending items for breakfast, lunch and dinner', () => {
    expect(new Set(items.map((i) => i.slot))).toEqual(new Set(['breakfast', 'lunch', 'dinner']));
    expect(items.every((i) => i.status === 'pending' && i.date === '2026-10-12')).toBe(true);
  });

  it('gives every item a unique id', () => {
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
  });

  it('counts only eaten items as eaten, and leaves skipped ones out of the plan', () => {
    const marked: MealPlanItem[] = items.map((i, idx) => ({ ...i, status: idx === 0 ? 'eaten' : idx === 1 ? 'skipped' : 'pending' }));
    const t = dayTotals(marked, FOODS);
    expect(t.eaten.kcal.mid).toBe(dayTotals([marked[0]], FOODS).planned.kcal.mid);
    expect(t.planned.kcal.mid).toBe(dayTotals(marked.slice(0, 1).concat(marked.slice(2)), FOODS).planned.kcal.mid);
  });

  it('numbers days so consecutive dates differ by one', () => {
    expect(dayNumber('2026-10-13') - dayNumber('2026-10-12')).toBe(1);
  });
});

describe('suggestSubstitutes', () => {
  const dal = { foodKey: 'dal', unitKey: 'katori', quantity: 1, slot: 'lunch' as const };

  it('swaps for another protein from the kitchen when it was not at home', () => {
    const s = suggestSubstitutes({ item: dal, strategy: 'other_household', profile, foods: FOODS });
    expect(s.length).toBeGreaterThan(0);
    for (const o of s) {
      expect(profile.householdFoods).toContain(o.foodKey);
      expect(FOODS[o.foodKey].role).toBe('protein');
      expect(o.foodKey).not.toBe('dal');
    }
  });

  it('suggests only quick foods when there was no time to cook', () => {
    const s = suggestSubstitutes({ item: dal, strategy: 'quick', profile, foods: FOODS });
    expect(s.length).toBeGreaterThan(0);
    for (const o of s) expect(FOODS[o.foodKey].quick).toBe(true);
  });

  it('respects the diet: no eggs or meat for vegetarians', () => {
    const s = suggestSubstitutes({ item: dal, strategy: 'different_food', profile, foods: FOODS, limit: 10 });
    for (const o of s) expect(FOODS[o.foodKey].tags).not.toEqual(expect.arrayContaining(['egg']));
    for (const o of s) expect(FOODS[o.foodKey].tags).not.toEqual(expect.arrayContaining(['meat']));
  });

  it('keeps calories roughly the same, or lower when not hungry', () => {
    const roti = { foodKey: 'roti', unitKey: 'piece', quantity: 3, slot: 'dinner' as const };
    const same = suggestSubstitutes({ item: roti, strategy: 'different_food', profile, foods: FOODS })[0];
    const lighter = suggestSubstitutes({ item: roti, strategy: 'lighter', profile, foods: FOODS })[0];
    expect(Math.abs(same.kcal - 255) / 255).toBeLessThan(0.35);
    expect(lighter.kcal).toBeLessThan(same.kcal);
  });

  it('picks cheaper foods when cost is the reason', () => {
    const paneer = { foodKey: 'paneer', unitKey: 'katori', quantity: 1, slot: 'lunch' as const };
    const s = suggestSubstitutes({ item: paneer, strategy: 'cheaper', profile: { ...profile, budget: 'comfortable' }, foods: FOODS });
    for (const o of s) expect(FOODS[o.foodKey].costTier).toBeLessThan(3);
  });

  it('does not repeat something already on the same plate', () => {
    const s = suggestSubstitutes({ item: dal, strategy: 'other_household', profile, foods: FOODS, sameMealFoodKeys: ['rajma_chole'] });
    expect(s.map((o) => o.foodKey)).not.toContain('rajma_chole');
  });
});
