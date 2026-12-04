import { useMemo } from 'react';

import { useCatalog } from '@/catalog/catalog-store';
import { calculateTargets } from '@/domain/energy';
import { renderHabit } from '@/domain/habits';
import { suggestProteinBoosts } from '@/domain/nutrition';
import type { Profile } from '@/domain/profile';
import { assessProfileSafety } from '@/domain/safety';
import { computeStreak, consistencyMessage, lastSevenDays, toISODate } from '@/domain/streaks';
import { isCheckinDue } from '@/domain/checkin';
import { mealMoment, mealWindows, overdueMeals } from '@/domain/meal-time';
import { programProgress } from '@/domain/program';
import { FASTING_RULES, fastingCalorieTarget, fastingDayNumber, isFastingDay } from '@/domain/fasting';
import { useDayMeals } from '@/features/meals/use-day-meals';
import { useTodayWorkout } from '@/features/train/use-today-workout';
import { selectActiveDates, useAppStore } from '@/store/app-store';

/**
 * All derived data for the Today dashboard, computed from pure domain functions and the catalogue.
 * `now` is minutes after midnight; pass a ticking clock so meal timing stays current.
 */
export function useToday(profile: Profile, now: number) {
  const catalog = useCatalog();
  const habitChecks = useAppStore((s) => s.habitChecks);
  const workoutLog = useAppStore((s) => s.workoutLog);
  const mealPlans = useAppStore((s) => s.mealPlans);
  const checkins = useAppStore((s) => s.checkins);
  const isDemo = useAppStore((s) => s.isDemo);
  const today = toISODate(new Date());
  const meals = useDayMeals(profile, today);
  const { plan, workout } = useTodayWorkout(profile);

  return useMemo(() => {
    const normal = calculateTargets(profile);
    const fastingToday = isFastingDay(profile.fasting, today) ? profile.fasting : undefined;
    // On a fasting day the plan was sized to a gentler target; show the same number.
    const targets = fastingToday
      ? { ...normal, calories: { ...normal.calories, mid: fastingCalorieTarget(normal.calories.mid, normal.maintenance) } }
      : normal;
    const fasting = fastingToday
      ? { period: fastingToday, rule: FASTING_RULES[fastingToday.mode], ...fastingDayNumber(fastingToday, today) }
      : null;
    const safety = assessProfileSafety(profile);
    // Demo users always see the check-in so the feature can be explored.
    const checkinDue = isDemo || isCheckinDue(checkins, profile.createdAt.slice(0, 10), today);
    const proteinGap = targets.protein.low - meals.totals.planned.proteinG.mid;
    const proteinIdeas = suggestProteinBoosts({
      dietType: profile.dietType,
      householdFoods: profile.householdFoods,
      budget: profile.budget,
      proteinGapG: proteinGap,
      foods: catalog.foodsByKey,
    });

    const windows = mealWindows(profile.wakeTime, profile.sleepTime);
    const moment = mealMoment(now, windows, meals.items.map((i) => i.slot));
    const missed = overdueMeals(now, windows, meals.items);
    // On the day they sign up, meals that already passed aren't "missed": ask about them gently instead.
    const joinedToday = toISODate(new Date(profile.createdAt)) === today;
    const overdue = joinedToday ? [] : missed;
    const catchUp = joinedToday ? missed : [];
    const program = profile.program ? programProgress(profile.program, today) : null;

    const activeDates = selectActiveDates({ habitChecks, workoutLog, mealPlans });
    // Today doesn't count towards the streak while a meal that's due is still unlogged.
    const streak = computeStreak(overdue.length ? activeDates.filter((d) => d !== today) : activeDates, today);
    const week = lastSevenDays(activeDates, today);
    const activeThisWeek = week.filter((d) => d.active).length;
    const habits = catalog.habits.map((h) => renderHabit(h, profile));
    // Days since the last active day, when today has nothing yet: drives the welcome-back card.
    const lastBefore = activeDates.filter((d) => d < today).sort().at(-1);
    const daysAway =
      lastBefore && !activeDates.includes(today) ? Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${lastBefore}T00:00:00Z`)) / 86_400_000) : 0;

    return {
      today,
      targets,
      fasting,
      checkinDue,
      safety,
      plan,
      workout,
      meals,
      proteinGap: Math.max(0, Math.round(proteinGap)),
      proteinIdeas,
      habits,
      checkedToday: habitChecks[today] ?? [],
      streak,
      streakOnHold: overdue.length > 0,
      moment,
      overdue,
      catchUp,
      program,
      week,
      consistency: consistencyMessage(activeThisWeek, streak.days),
      daysAway,
    };
  }, [profile, catalog, habitChecks, workoutLog, mealPlans, meals, today, plan, workout, checkins, isDemo, now]);
}

export function greeting(date = new Date()): string {
  const h = date.getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}
