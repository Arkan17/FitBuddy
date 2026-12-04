import type { Food, FoodRole, FoodUnit, MealSlot } from '@/catalog/types';

import type { Range } from './energy';
import { isFoodAllowed, isHomeFood, type FoodIndex } from './foods';
import type { BudgetTier, DietType } from './profile';

/** `estimated` = reference values for a typical home portion; `verified` = user entered from a label. */
export type NutritionSource = 'estimated' | 'verified';

export interface MealItemInput {
  foodKey: string;
  unitKey: string;
  quantity: number;
  /** Present only when the user typed values from a packaging label. */
  verified?: { kcal: number; proteinG: number };
}

export interface ItemEstimate {
  source: NutritionSource;
  kcal: Range;
  proteinG: Range;
}

export interface MealEstimate {
  kcal: Range;
  proteinG: Range;
  /** True when any item is an estimate rather than a verified value. */
  containsEstimates: boolean;
  confidence: 'higher' | 'moderate' | 'rough';
}

const round = (value: number, step: number) => Math.round(value / step) * step;

const spread = (mid: number, variability: number, step: number): Range => ({
  low: round(mid * (1 - variability), step),
  mid: round(mid, step),
  high: round(mid * (1 + variability), step),
});

export function findUnit(food: Food, unitKey: string): FoodUnit {
  return food.units.find((u) => u.key === unitKey) ?? food.units[0];
}

export function estimateItem(item: MealItemInput, foods: FoodIndex): ItemEstimate {
  if (item.verified) {
    const kcal = item.verified.kcal * item.quantity;
    const protein = item.verified.proteinG * item.quantity;
    return { source: 'verified', kcal: spread(kcal, 0, 1), proteinG: spread(protein, 0, 0.5) };
  }
  const food = foods[item.foodKey];
  if (!food) throw new Error(`Unknown food: ${item.foodKey}`);
  const unit = findUnit(food, item.unitKey);
  return {
    source: 'estimated',
    kcal: spread(unit.kcal * item.quantity, food.variability, 5),
    proteinG: spread(unit.proteinG * item.quantity, food.variability, 0.5),
  };
}

export function estimateMeal(items: MealItemInput[], foods: FoodIndex): MealEstimate {
  const zero = (): Range => ({ low: 0, mid: 0, high: 0 });
  const kcal = zero();
  const proteinG = zero();
  let weightedVariability = 0;
  let containsEstimates = false;

  for (const item of items) {
    const e = estimateItem(item, foods);
    for (const k of ['low', 'mid', 'high'] as const) {
      kcal[k] += e.kcal[k];
      proteinG[k] += e.proteinG[k];
    }
    if (e.source === 'estimated') {
      containsEstimates = true;
      weightedVariability += e.kcal.mid * foods[item.foodKey].variability;
    }
  }

  const v = kcal.mid > 0 ? weightedVariability / kcal.mid : 0;
  return {
    kcal,
    proteinG,
    containsEstimates,
    confidence: v <= 0.12 ? 'higher' : v <= 0.25 ? 'moderate' : 'rough',
  };
}

// ---------------------------------------------------------------------------
// Protein suggestions — household foods first, affordable additions second.
// ---------------------------------------------------------------------------

export interface ProteinSuggestion {
  foodKey: string;
  unitKey: string;
  proteinG: number;
  kcal: number;
  kind: 'household' | 'affordable_addition';
}

export const MAX_COST_TIER: Record<BudgetTier, number> = { tight: 1, moderate: 2, comfortable: 3 };

const proteinDensity = (u: FoodUnit) => (u.proteinG * 4) / u.kcal;

interface SuggestionInput {
  dietType: DietType;
  householdFoods: string[];
  budget: BudgetTier;
  proteinGapG: number;
  foods: FoodIndex;
}

/**
 * Never recommends supplements (none exist in the catalogue) and never proposes
 * meat as a new purchase — meat only appears if the household already eats it.
 */
export function suggestProteinBoosts(input: SuggestionInput): ProteinSuggestion[] {
  if (input.proteinGapG <= 0) return [];
  const household = new Set(input.householdFoods);

  const candidates = Object.values(input.foods).filter(
    (f) => isHomeFood(f) && isFoodAllowed(f, input.dietType) && f.units[0].proteinG >= 5 && proteinDensity(f.units[0]) >= 0.15,
  );

  const toSuggestion = (f: Food, kind: ProteinSuggestion['kind']): ProteinSuggestion => ({
    foodKey: f.key,
    unitKey: f.units[0].key,
    proteinG: f.units[0].proteinG,
    kcal: f.units[0].kcal,
    kind,
  });

  const fromHome = candidates
    .filter((f) => household.has(f.key))
    .sort((a, b) => proteinDensity(b.units[0]) - proteinDensity(a.units[0]))
    .slice(0, 3)
    .map((f) => toSuggestion(f, 'household'));

  const additions = candidates
    .filter((f) => !household.has(f.key) && f.category !== 'meat' && f.costTier <= MAX_COST_TIER[input.budget])
    .sort((a, b) => a.costTier - b.costTier || proteinDensity(b.units[0]) - proteinDensity(a.units[0]))
    .slice(0, 2)
    .map((f) => toSuggestion(f, 'affordable_addition'));

  return [...fromHome, ...additions];
}

// ---------------------------------------------------------------------------
// Suggested day of meals built only from household foods.
// ---------------------------------------------------------------------------

export type PlannedSlot = Exclude<MealSlot, 'snack'>;

export interface SuggestedMeal {
  slot: PlannedSlot;
  items: MealItemInput[];
  estimate: MealEstimate;
}

export const SLOT_SHARE: Record<PlannedSlot, number> = { breakfast: 0.25, lunch: 0.35, dinner: 0.3 };

export function quantityBounds(unit: FoodUnit): [number, number] {
  if (unit.kcal <= 50) return [2, 6];
  if (unit.kcal <= 100) return [1, 4];
  return [1, 2];
}

/** Portion count that brings `unit` close to `kcal`, rounded to half portions and kept realistic. */
export function portionFor(unit: FoodUnit, kcal: number): number {
  const [min, max] = quantityBounds(unit);
  return Math.min(max, Math.max(min, Math.round((kcal / unit.kcal) * 2) / 2));
}

// Offsets so the same seed doesn't pick the same position for every slot.
const SLOT_OFFSET: Record<PlannedSlot, number> = { breakfast: 0, lunch: 1, dinner: 2 };

interface MealPlanInput {
  dietType: DietType;
  householdFoods: string[];
  calorieTarget: number;
  foods: FoodIndex;
  /** Changes which household foods are chosen, so consecutive days differ. */
  seed?: number;
  /** Which meals to plan and their share of the day. Defaults to SLOT_SHARE (fasting days differ). */
  slotShares?: Partial<Record<PlannedSlot, number>>;
}

export function suggestDayMeals(input: MealPlanInput): SuggestedMeal[] {
  const { foods, seed = 0 } = input;
  const shares = input.slotShares ?? SLOT_SHARE;
  const available = input.householdFoods
    .map((k) => foods[k])
    .filter((f): f is Food => !!f && isFoodAllowed(f, input.dietType))
    .sort((a, b) => a.key.localeCompare(b.key));

  /** Household food for a role, preferring ones meant for this slot and not used yet; rotated by seed. */
  const pick = (role: FoodRole, slot: PlannedSlot, exclude: string[] = []): string | undefined => {
    const ofRole = available.filter((f) => f.role === role);
    const tiers = [
      ofRole.filter((f) => f.mealSlots.includes(slot) && !exclude.includes(f.key)),
      ofRole.filter((f) => f.mealSlots.includes(slot)),
      // Base and protein are worth bending slot rules for; veg and extras are not.
      role === 'base' || role === 'protein' ? ofRole : [],
    ];
    const pool = tiers.find((t) => t.length);
    return pool ? pool[(seed + SLOT_OFFSET[slot]) % pool.length].key : undefined;
  };

  const build = (slot: PlannedSlot, base: string | undefined, sides: (string | undefined)[]): SuggestedMeal | null => {
    const share = shares[slot];
    if (!share) return null;
    const sideItems: MealItemInput[] = sides
      .filter((k): k is string => !!k && k !== base)
      .map((k) => ({ foodKey: k, unitKey: foods[k].units[0].key, quantity: 1 }));
    const items = [...sideItems];

    if (base) {
      const unit = foods[base].units[0];
      const remaining = input.calorieTarget * share - estimateMeal(sideItems, foods).kcal.mid;
      items.unshift({ foodKey: base, unitKey: unit.key, quantity: portionFor(unit, remaining) });
    }
    if (!items.length) return null;
    return { slot, items, estimate: estimateMeal(items, foods) };
  };

  // Only avoid repeating lunch at dinner when there is a lunch.
  const lunchOn = !!shares.lunch;
  const lunchBase = lunchOn ? pick('base', 'lunch') : undefined;
  const lunchProtein = lunchOn ? pick('protein', 'lunch') : undefined;
  const lunchVeg = lunchOn ? pick('veg', 'lunch') : undefined;
  const meals = [
    build('breakfast', pick('base', 'breakfast'), [pick('protein', 'breakfast')]),
    build('lunch', lunchBase, [lunchProtein, lunchVeg]),
    build('dinner', pick('base', 'dinner', lunchBase ? [lunchBase] : []), [
      pick('protein', 'dinner', lunchProtein ? [lunchProtein] : []),
      pick('veg', 'dinner', lunchVeg ? [lunchVeg] : []),
    ]),
  ];
  return meals.filter((m): m is SuggestedMeal => m !== null);
}

export function sumMeals(meals: SuggestedMeal[], foods: FoodIndex): MealEstimate {
  return estimateMeal(
    meals.flatMap((m) => m.items),
    foods,
  );
}
