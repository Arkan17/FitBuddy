import type { Food, FoodCategory, FoodTag } from '@/catalog/types';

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
};

/** Formats a portion count without a trailing ".0". */
export const formatQuantity = (q: number) => (Number.isInteger(q) ? `${q}` : q.toFixed(1));
