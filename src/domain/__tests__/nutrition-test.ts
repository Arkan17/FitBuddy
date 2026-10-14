import { FOODS } from '@/catalog/__fixtures__/catalog';

import { estimateItem, estimateMeal, suggestDayMeals, suggestProteinBoosts } from '../nutrition';

describe('estimateItem', () => {
  it('returns a low–mid–high range for home-cooked food', () => {
    const e = estimateItem({ foodKey: 'dal', unitKey: 'katori', quantity: 1 }, FOODS);
    expect(e.source).toBe('estimated');
    expect(e.kcal.mid).toBe(120);
    expect(e.kcal.low).toBeLessThan(120);
    expect(e.kcal.high).toBeGreaterThan(120);
  });

  it('treats label values as verified with no spread', () => {
    const e = estimateItem({ foodKey: 'curd', unitKey: 'katori', quantity: 2, verified: { kcal: 60, proteinG: 4 } }, FOODS);
    expect(e.source).toBe('verified');
    expect(e.kcal).toEqual({ low: 120, mid: 120, high: 120 });
    expect(e.proteinG.mid).toBe(8);
  });

  it('throws on unknown foods rather than guessing', () => {
    expect(() => estimateItem({ foodKey: 'nope', unitKey: 'x', quantity: 1 }, FOODS)).toThrow();
  });
});

describe('estimateMeal', () => {
  it('sums roti + dal + rice + sabzi into a range', () => {
    const m = estimateMeal(
      [
        { foodKey: 'roti', unitKey: 'piece', quantity: 2 },
        { foodKey: 'dal', unitKey: 'katori', quantity: 1 },
        { foodKey: 'rice', unitKey: 'katori', quantity: 1 },
        { foodKey: 'mixed_sabzi', unitKey: 'katori', quantity: 1 },
      ],
      FOODS,
    );
    expect(m.kcal.mid).toBe(85 * 2 + 120 + 195 + 130);
    expect(m.containsEstimates).toBe(true);
    expect(['moderate', 'rough']).toContain(m.confidence);
  });

  it('reports higher confidence when everything is verified', () => {
    const m = estimateMeal([{ foodKey: 'milk', unitKey: 'glass', quantity: 1, verified: { kcal: 150, proteinG: 8 } }], FOODS);
    expect(m.containsEstimates).toBe(false);
    expect(m.confidence).toBe('higher');
  });
});

describe('suggestProteinBoosts', () => {
  const household = ['roti', 'rice', 'dal', 'mixed_sabzi', 'curd'];

  it('prioritises foods the household already has', () => {
    const s = suggestProteinBoosts({ dietType: 'vegetarian', householdFoods: household, budget: 'tight', proteinGapG: 20, foods: FOODS });
    expect(s[0].kind).toBe('household');
    expect(household).toContain(s[0].foodKey);
  });

  it('respects vegetarian diets (no eggs, no meat)', () => {
    const s = suggestProteinBoosts({ dietType: 'vegetarian', householdFoods: household, budget: 'comfortable', proteinGapG: 20, foods: FOODS });
    for (const item of s) {
      expect(FOODS[item.foodKey].tags).not.toContain('egg');
      expect(FOODS[item.foodKey].tags).not.toContain('meat');
    }
  });

  it('never proposes chicken or fish as a new purchase', () => {
    const s = suggestProteinBoosts({ dietType: 'non_vegetarian', householdFoods: household, budget: 'comfortable', proteinGapG: 40, foods: FOODS });
    const additions = s.filter((x) => x.kind === 'affordable_addition');
    expect(additions.length).toBeGreaterThan(0);
    for (const a of additions) expect(FOODS[a.foodKey].category).not.toBe('meat');
  });

  it('includes chicken only when the household already eats it', () => {
    const s = suggestProteinBoosts({
      dietType: 'non_vegetarian',
      householdFoods: [...household, 'chicken_curry'],
      budget: 'tight',
      proteinGapG: 30,
      foods: FOODS,
    });
    expect(s.find((x) => x.foodKey === 'chicken_curry')?.kind).toBe('household');
  });

  it('keeps additions within a tight budget', () => {
    const s = suggestProteinBoosts({ dietType: 'vegetarian', householdFoods: household, budget: 'tight', proteinGapG: 30, foods: FOODS });
    for (const a of s.filter((x) => x.kind === 'affordable_addition')) {
      expect(FOODS[a.foodKey].costTier).toBe(1);
    }
  });

  it('suggests nothing when protein is already on track', () => {
    expect(suggestProteinBoosts({ dietType: 'vegan', householdFoods: household, budget: 'tight', proteinGapG: 0, foods: FOODS })).toEqual([]);
  });
});

describe('suggestDayMeals', () => {
  it('builds meals only from household foods allowed by the diet', () => {
    const household = ['roti', 'rice', 'dal', 'mixed_sabzi', 'curd', 'poha', 'boiled_egg'];
    const meals = suggestDayMeals({ dietType: 'vegetarian', householdFoods: household, calorieTarget: 1800, foods: FOODS });
    expect(meals.map((m) => m.slot)).toEqual(['breakfast', 'lunch', 'dinner']);
    for (const item of meals.flatMap((m) => m.items)) {
      expect(household).toContain(item.foodKey);
      expect(item.foodKey).not.toBe('boiled_egg');
    }
  });

  it('keeps portions within realistic bounds', () => {
    const meals = suggestDayMeals({ dietType: 'vegetarian', householdFoods: ['roti', 'dal', 'mixed_sabzi'], calorieTarget: 4000, foods: FOODS });
    const roti = meals.flatMap((m) => m.items).filter((i) => i.foodKey === 'roti');
    for (const r of roti) expect(r.quantity).toBeLessThanOrEqual(4);
  });

  it('changes the menu from day to day when the kitchen allows it', () => {
    const household = ['roti', 'rice', 'poha', 'upma', 'dal', 'rajma_chole', 'mixed_sabzi', 'leafy_sabzi', 'curd'];
    const day = (seed: number) =>
      suggestDayMeals({ dietType: 'vegetarian', householdFoods: household, calorieTarget: 1800, foods: FOODS, seed })
        .flatMap((m) => m.items.map((i) => i.foodKey))
        .join(',');
    expect(day(1)).not.toBe(day(2));
  });
});
