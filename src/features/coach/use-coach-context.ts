import { useMemo } from 'react';

import { useCatalog } from '@/catalog/catalog-store';
import type { MealSlot } from '@/catalog/types';
import { weeklyWeightRate } from '@/domain/checkin';
import type { CoachContext } from '@/domain/coach';
import { formatQuantity } from '@/domain/foods';
import { minutesOf } from '@/domain/meal-time';
import type { Profile } from '@/domain/profile';
import { SLOT_META } from '@/features/meals/MealChecklist';
import { useToday } from '@/features/today/use-today';
import { useAppStore } from '@/store/app-store';

const SLOT_ORDER: MealSlot[] = ['breakfast', 'lunch', 'snack', 'dinner'];

/** Today's plan, intake, workout and trends, shaped for the offline coach. */
export function useCoachContext(profile: Profile): CoachContext {
  const t = useToday(profile, minutesOf(new Date()));
  const { foodsByKey, exercisesById } = useCatalog();
  const water = useAppStore((s) => s.waterLogs[t.today] ?? 0);
  const weightLogs = useAppStore((s) => s.weightLogs);

  return useMemo(() => {
    const labels = t.fasting?.rule.slotLabels ?? {};
    const pending = SLOT_ORDER.map((slot) => ({
      meal: labels[slot] ?? SLOT_META[slot].label,
      foods: t.meals.items
        .filter((i) => i.slot === slot && i.status === 'pending' && foodsByKey[i.foodKey])
        .map((i) => `${formatQuantity(i.quantity)} × ${foodsByKey[i.foodKey].name}`),
    })).filter((p) => p.foods.length);

    const proteinIdeas = t.proteinIdeas.map((i) => {
      const food = foodsByKey[i.foodKey];
      return `${food.name} (${food.units[0].label}) +${i.proteinG} g`;
    });

    const { session } = t.workout;
    return {
      hour: new Date().getHours(),
      targets: { kcal: t.targets.calories.mid, proteinG: t.targets.protein.mid },
      eaten: { kcal: t.meals.totals.eaten.kcal.mid, proteinG: t.meals.totals.eaten.proteinG.mid },
      pending,
      proteinIdeas,
      workout: {
        title: session.title,
        recovery: t.workout.kind === 'recovery',
        doneToday: t.workout.doneToday,
        minutes: session.estMinutes,
        exercises: session.exercises.map((e) => exercisesById[e.exerciseId]?.name).filter((n): n is string => !!n),
      },
      waterGlasses: water,
      streakDays: t.streak.days,
      activeDaysThisWeek: t.week.filter((d) => d.active).length,
      weightKgPerWeek: weeklyWeightRate(weightLogs, t.today)?.kgPerWeek ?? null,
    };
  }, [t, foodsByKey, exercisesById, water, weightLogs]);
}
