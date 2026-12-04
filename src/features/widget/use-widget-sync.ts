import { useEffect } from 'react';

import { WATER_GOAL } from '@/domain/habits';
import type { Profile } from '@/domain/profile';
import { computeStreak } from '@/domain/streaks';
import { useTodayWorkout } from '@/features/train/use-today-workout';
import { updateWidget } from '@/services/widget';
import { selectActiveDates, useAppStore } from '@/store/app-store';

/** Keeps the home-screen widget in step with today's streak, water and workout. */
export function useWidgetSync(profile: Profile) {
  const { workout, today } = useTodayWorkout(profile);
  const water = useAppStore((s) => s.waterLogs[today] ?? 0);
  const isDemo = useAppStore((s) => s.isDemo);
  const streak = useAppStore((s) => computeStreak(selectActiveDates(s), today).days);

  useEffect(() => {
    if (isDemo) return;
    updateWidget({
      date: today,
      streak,
      water,
      waterGoal: WATER_GOAL,
      workoutTitle: workout.kind === 'recovery' ? 'Recovery day' : workout.session.title,
      workoutDone: workout.doneToday,
    });
  }, [today, streak, water, workout, isDemo]);
}
