import type { Food, FoodCategory, FoodTag, MealSlot } from '@/catalog/types';

import type { DietType } from './profile';

export type FoodIndex = Record<string, Food>;

const EXCLUDED_TAGS: Record<DietType, FoodTag[]> = {
  non_vegetarian: [],
  eggetarian: ['meat'],
  vegetarian: ['egg', 'meat'],
  vegan: ['dairy', 'egg', 'meat'],
};

export function isFoodAllowed(food: Food, diet: DietType): boolean {
  return !food.tags.some((t) => EXCLUDED_TAGS[diet].includes(t));
}

export const CATEGORY_LABELS: Record<FoodCategory, string> = {
  grain: 'Rotis, rice & breakfast',
  dal: 'Dals & legumes',
  sabzi: 'Sabzi & salad',
  dairy: 'Dairy & paneer',
  egg: 'Eggs',
  meat: 'Chicken & fish',
  snack: 'Snacks',
  fruit: 'Fruit',
  drink: 'Drinks',
  outside: 'Eating out',
};

/** Key prefix for foods the user added by hand. */
export const CUSTOM_FOOD_PREFIX = 'custom:';

/**
 * Catalogue foods cooked at home: the only ones suggested as swaps or additions.
 * Restaurant food and the user's own entries are logged, never suggested.
 */
export const isHomeFood = (food: Food) => food.category !== 'outside' && !food.key.startsWith(CUSTOM_FOOD_PREFIX);

/** Formats a portion count without a trailing ".0". */
/** 1 → "1", 3.5 → "3½", 0.5 → "½", 0.25 → "¼"; anything else keeps one decimal. */
export function formatQuantity(q: number): string {
  if (Number.isInteger(q)) return `${q}`;
  const whole = Math.floor(q);
  const frac = Math.round((q - whole) * 100) / 100;
  const glyph = frac === 0.5 ? '½' : frac === 0.25 ? '¼' : frac === 0.75 ? '¾' : null;
  if (!glyph) return q.toFixed(1);
  return whole ? `${whole}${glyph}` : glyph;
}

/** One line of a saved meal. */
export interface SavedMealItem {
  foodKey: string;
  unitKey: string;
  quantity: number;
}

/**
 * A food the user added by hand (a dish the catalogue lacks), or a saved meal: several foods
 * logged together in one tap. A saved meal's kcal and protein are its items' totals.
 */
export interface CustomFood {
  id: string;
  name: string;
  category: FoodCategory;
  mealSlots: MealSlot[];
  /** "1 plate", "1 bowl", "100 g" */
  unitLabel: string;
  kcal: number;
  proteinG: number;
  items?: SavedMealItem[];
  updatedAt: string;
}

export const CUSTOM_UNIT_KEY = 'serving';

export const customFoodKey = (id: string) => `${CUSTOM_FOOD_PREFIX}${id}`;

/** The catalogue shape, so logged custom foods show and count like any other food. */
export function customFoodToFood(c: CustomFood): Food {
  return {
    key: customFoodKey(c.id),
    name: c.name,
    category: c.category,
    role: 'extra',
    tags: [],
    mealSlots: c.mealSlots,
    quick: true,
    costTier: 1,
    // Home-entered numbers are rough; saved meals inherit their foods' own estimates.
    variability: c.items ? 0.2 : 0.3,
    units: [{ key: CUSTOM_UNIT_KEY, label: c.unitLabel, kcal: c.kcal, proteinG: c.proteinG }],
    imageUrl: null,
  };
}

/** Totals for a saved meal from its items; items whose food is gone are left out. */
export function savedMealTotals(items: SavedMealItem[], foods: FoodIndex): { kcal: number; proteinG: number } {
  let kcal = 0;
  let proteinG = 0;
  for (const i of items) {
    const f = foods[i.foodKey];
    const u = f?.units.find((x) => x.key === i.unitKey) ?? f?.units[0];
    if (!u) continue;
    kcal += u.kcal * i.quantity;
    proteinG += u.proteinG * i.quantity;
  }
  return { kcal: Math.round(kcal), proteinG: Math.round(proteinG * 10) / 10 };
}
