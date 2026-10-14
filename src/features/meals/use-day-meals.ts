import { useEffect, useMemo } from 'react';

import { useCatalog } from '@/catalog/catalog-store';
import { calculateTargets } from '@/domain/energy';
import { fastingCalorieTarget, isFastingDay } from '@/domain/fasting';
import { createDayPlan, dayTotals, type MealPlanItem } from '@/domain/meal-plan';
import type { Profile } from '@/domain/profile';
import type { ISODate } from '@/domain/streaks';
import { newId } from '@/services/sync';
import { useAppStore } from '@/store/app-store';

const EMPTY: MealPlanItem[] = [];

/** The day's meal plan, created on first open and kept so ticks and skips persist. */
export function useDayMeals(profile: Profile, date: ISODate) {
  const { foodsByKey } = useCatalog();
  const stored = useAppStore((s) => s.mealPlans[date]);
  const setMealPlan = useAppStore((s) => s.setMealPlan);

  useEffect(() => {
    if (stored) return;
    const targets = calculateTargets(profile);
    const fastingMode = isFastingDay(profile.fasting, date) ? profile.fasting.mode : undefined;
    const calorieTarget = fastingMode ? fastingCalorieTarget(targets.calories.mid, targets.maintenance) : targets.calories.mid;
    setMealPlan(date, createDayPlan({ date, profile, calorieTarget, foods: foodsByKey, newId, fastingMode }));
  }, [stored, date, profile, foodsByKey, setMealPlan]);

  return useMemo(() => {
    // A food removed from the catalogue should not crash an old plan.
    const items = (stored ?? EMPTY).filter((i) => foodsByKey[i.foodKey]);
    return { items, totals: dayTotals(items, foodsByKey), ready: !!stored };
  }, [stored, foodsByKey]);
}
