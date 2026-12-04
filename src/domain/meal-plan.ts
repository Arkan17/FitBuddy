import type { MealSlot, SkipStrategy } from '@/catalog/types';

import { FASTING_RULES, fastingFoodPool } from './fasting';
import { isFoodAllowed, isHomeFood, type FoodIndex } from './foods';
import { estimateMeal, findUnit, MAX_COST_TIER, portionFor, suggestDayMeals, type MealEstimate } from './nutrition';
import type { BudgetTier, DietType, FastingMode } from './profile';
import type { ISODate } from './streaks';

export type MealItemStatus = 'pending' | 'eaten' | 'skipped';

/** One food on today's plan and what actually happened to it. */
export interface MealPlanItem {
  id: string;
  date: ISODate;
  slot: MealSlot;
  position: number;
  foodKey: string;
  unitKey: string;
  quantity: number;
  status: MealItemStatus;
  skipReason?: string;
  /** Id of the skipped item this one replaces. */
  substituteFor?: string;
  updatedAt: string;
}

interface PlanProfile {
  dietType: DietType;
  householdFoods: string[];
  budget: BudgetTier;
}

/** Days since 1970-01-01, used to rotate meals day to day. */
export function dayNumber(date: ISODate): number {
  const [y, m, d] = date.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

export function createDayPlan(opts: {
  date: ISODate;
  profile: PlanProfile;
  calorieTarget: number;
  foods: FoodIndex;
  newId: () => string;
  now?: Date;
  /** Set on vrat / roza days: changes which foods and meal times are planned. */
  fastingMode?: FastingMode;
}): MealPlanItem[] {
  const rule = opts.fastingMode ? FASTING_RULES[opts.fastingMode] : undefined;
  const householdFoods = opts.fastingMode
    ? fastingFoodPool({ mode: opts.fastingMode, ...opts.profile, foods: opts.foods })
    : opts.profile.householdFoods;
  const meals = suggestDayMeals({
    dietType: opts.profile.dietType,
    householdFoods,
    calorieTarget: opts.calorieTarget,
    foods: opts.foods,
    seed: dayNumber(opts.date),
    slotShares: rule?.slotShares,
  });
  // Iftar opens with dates.
  const iftar = meals.find((m) => m.slot === 'dinner');
  if (opts.fastingMode === 'ramadan' && iftar && opts.foods.dates && !iftar.items.some((i) => i.foodKey === 'dates')) {
    iftar.items.unshift({ foodKey: 'dates', unitKey: opts.foods.dates.units[0].key, quantity: 1 });
  }
  const updatedAt = (opts.now ?? new Date()).toISOString();
  return meals.flatMap((meal) =>
    meal.items.map((item, position) => ({
      id: opts.newId(),
      date: opts.date,
      slot: meal.slot,
      position,
      foodKey: item.foodKey,
      unitKey: item.unitKey,
      quantity: item.quantity,
      status: 'pending' as const,
      updatedAt,
    })),
  );
}

/** Items still counted towards the day: everything except skipped ones. */
export const activeItems = (items: MealPlanItem[]) => items.filter((i) => i.status !== 'skipped');

export function dayTotals(items: MealPlanItem[], foods: FoodIndex): { planned: MealEstimate; eaten: MealEstimate } {
  return {
    planned: estimateMeal(activeItems(items), foods),
    eaten: estimateMeal(
      items.filter((i) => i.status === 'eaten'),
      foods,
    ),
  };
}

// ---------------------------------------------------------------------------
// Substitutes: "didn't eat it because …" → what to have instead.
// ---------------------------------------------------------------------------

export interface SubstituteOption {
  foodKey: string;
  unitKey: string;
  quantity: number;
  kcal: number;
  proteinG: number;
  fromHousehold: boolean;
}

interface SubstituteInput {
  item: Pick<MealPlanItem, 'foodKey' | 'unitKey' | 'quantity' | 'slot'>;
  strategy: SkipStrategy;
  profile: PlanProfile;
  foods: FoodIndex;
  /** Other foods already planned for the same meal, so we don't suggest duplicates. */
  sameMealFoodKeys?: string[];
  limit?: number;
}

/**
 * Ranks foods that could replace a skipped item: same plate role, similar calories and
 * protein, allowed by the diet, within budget, and shaped by the reason it was skipped.
 */
export function suggestSubstitutes(input: SubstituteInput): SubstituteOption[] {
  const { item, strategy, profile, foods } = input;
  const original = foods[item.foodKey];
  if (!original) return [];
  const unit = findUnit(original, item.unitKey);
  const lighter = strategy === 'lighter';
  const targetKcal = unit.kcal * item.quantity * (lighter ? 0.6 : 1);
  const targetProtein = unit.proteinG * item.quantity * (lighter ? 0.7 : 1);

  const household = new Set(profile.householdFoods);
  const exclude = new Set([item.foodKey, ...(input.sameMealFoodKeys ?? [])]);
  const anyRole = strategy === 'ate_outside';

  const base = Object.values(foods).filter(
    (f) =>
      !exclude.has(f.key) &&
      isFoodAllowed(f, profile.dietType) &&
      // Restaurant food is only a fair swap for a meal that was eaten outside anyway.
      (anyRole || isHomeFood(f)) &&
      (anyRole || f.role === original.role) &&
      (f.mealSlots.includes(item.slot) || anyRole) &&
      // Never push meat as a new purchase; respect the budget for anything new.
      (household.has(f.key) || (f.category !== 'meat' && f.costTier <= MAX_COST_TIER[profile.budget])),
  );

  const byStrategy: Record<SkipStrategy, (f: (typeof base)[number]) => boolean> = {
    other_household: (f) => household.has(f.key),
    different_food: () => true,
    quick: (f) => f.quick,
    cheaper: (f) => f.costTier < original.costTier || f.costTier === 1,
    lighter: () => true,
    ate_outside: () => true,
  };
  let candidates = base.filter(byStrategy[strategy]);
  // A quick option from another role beats no option when there is no time to cook.
  if (!candidates.length && strategy === 'quick') {
    candidates = Object.values(foods).filter(
      (f) => f.quick && isHomeFood(f) && !exclude.has(f.key) && isFoodAllowed(f, profile.dietType) && f.category !== 'meat',
    );
  }
  if (!candidates.length && strategy === 'other_household') candidates = base;

  const options = candidates.map((f) => {
    const u = f.units[0];
    const quantity = portionFor(u, targetKcal);
    const kcal = Math.round(u.kcal * quantity);
    const proteinG = Math.round(u.proteinG * quantity * 10) / 10;
    const fromHousehold = household.has(f.key);
    const score =
      Math.abs(kcal - targetKcal) / Math.max(targetKcal, 50) +
      (1.5 * Math.abs(proteinG - targetProtein)) / Math.max(targetProtein, 4) -
      (fromHousehold ? 0.3 : 0) -
      (strategy === 'different_food' && f.category !== original.category ? 0.2 : 0);
    return { option: { foodKey: f.key, unitKey: u.key, quantity, kcal, proteinG, fromHousehold }, score };
  });

  return options
    .sort((a, b) => a.score - b.score || a.option.foodKey.localeCompare(b.option.foodKey))
    .slice(0, input.limit ?? 3)
    .map((o) => o.option);
}
