import { useMemo } from 'react';

import { useCatalog } from '@/catalog/catalog-store';
import { applyFastingToWorkout, isFastingDay } from '@/domain/fasting';
import type { Profile } from '@/domain/profile';
import { toISODate } from '@/domain/streaks';
import { generateWeeklyPlan, getTodayWorkout } from '@/domain/workouts';
import { useAppStore } from '@/store/app-store';

/** The weekly plan and today's session, with comeback easing and vrat / roza adjustments applied. */
export function useTodayWorkout(profile: Profile) {
  const catalog = useCatalog();
  const workoutLog = useAppStore((s) => s.workoutLog);
  const today = toISODate(new Date());

  return useMemo(() => {
    const plan = generateWeeklyPlan(profile, catalog);
    const base = getTodayWorkout(plan, today, workoutLog);
    const workout = isFastingDay(profile.fasting, today) ? applyFastingToWorkout(base, profile.fasting.mode, plan.recovery) : base;
    return { plan, workout, today };
  }, [profile, catalog, workoutLog, today]);
}
