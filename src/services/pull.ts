import type { WeeklyCheckin } from '@/domain/checkin';
import type { FamilyMember } from '@/domain/family';
import type { CustomFood } from '@/domain/foods';
import type { MealPlanItem } from '@/domain/meal-plan';
import { ProfileSchema, type Profile } from '@/domain/profile';
import type { SetLog } from '@/domain/progression';
import type { ISODate } from '@/domain/streaks';
import type { WorkoutLogEntry } from '@/domain/workouts';
import type { UserData } from '@/store/app-store';

import { currentUserId, listRows } from './firebase';
import type { SyncTable } from './sync';

/**
 * Reads the signed-in user's rows back from Firestore and turns them into store shapes.
 * The mapping mirrors the sync helpers in app-store.ts; keep the two in step.
 */

/** Every row of one table, sorted by `order` (Firestore would need an index per sort, so sort here). */
async function fetchAll<T>(uid: string, table: SyncTable, order: string[]): Promise<T[]> {
  const rows = await listRows<T>(uid, table);
  const key = (r: T) => order.map((c) => (r as Record<string, unknown>)[c]);
  return rows.sort((x, y) => {
    const [kx, ky] = [key(x), key(y)];
    for (let i = 0; i < kx.length; i++) {
      const [vx, vy] = [kx[i] as string | number, ky[i] as string | number];
      if (vx < vy) return -1;
      if (vx > vy) return 1;
    }
    return 0;
  });
}

interface ProfileRow {
  display_name: string | null;
  age: number;
  sex: Profile['sex'];
  height_cm: number;
  weight_kg: number;
  goal: Profile['goal'];
  focus_areas: string[];
  experience: Profile['experience'];
  activity_level: Profile['activityLevel'];
  training_location: Profile['location'];
  days_per_week: number;
  session_minutes: number;
  equipment: string[];
  diet_type: Profile['dietType'];
  budget: Profile['budget'];
  household_foods: string[];
  wake_time: string;
  sleep_time: string;
  workout_time: string;
  reminders: unknown;
  safety: unknown;
  calorie_offset_kcal: number;
  fasting: unknown;
  program: unknown;
  conditions: string[] | null;
  cycle: unknown;
  pregnancy: unknown;
  exercise_swaps: unknown;
  custom_workouts: unknown;
  created_at: string;
}

interface MealRow {
  id: string;
  plan_date: ISODate;
  meal_slot: MealPlanItem['slot'];
  position: number;
  food_key: string;
  unit_key: string;
  quantity: number;
  status: MealPlanItem['status'];
  skip_reason: string | null;
  substitute_for: string | null;
  updated_at: string;
}

interface FamilyRow {
  id: string;
  name: string;
  relation: string | null;
  age: number;
  sex: FamilyMember['sex'];
  height_cm: number;
  weight_kg: number;
  activity_level: FamilyMember['activityLevel'];
  goal: FamilyMember['goal'];
  diet_type: FamilyMember['dietType'];
  health: FamilyMember['health'];
}

// Older rows from the Postgres backend kept times as HH:MM:SS.
const hhmm = (t: string) => t.slice(0, 5);

/** A row the app can't read (e.g. edited by hand in the dashboard) is dropped rather than crashing the app. */
function toProfile(r: ProfileRow): Profile | null {
  const parsed = ProfileSchema.safeParse({
    displayName: r.display_name ?? undefined,
    age: r.age,
    sex: r.sex,
    heightCm: Number(r.height_cm),
    weightKg: Number(r.weight_kg),
    goal: r.goal,
    focusAreas: r.focus_areas,
    experience: r.experience,
    activityLevel: r.activity_level,
    location: r.training_location,
    daysPerWeek: r.days_per_week,
    sessionMinutes: r.session_minutes,
    equipment: r.equipment,
    dietType: r.diet_type,
    budget: r.budget,
    householdFoods: r.household_foods,
    wakeTime: hhmm(r.wake_time),
    sleepTime: hhmm(r.sleep_time),
    workoutTime: hhmm(r.workout_time),
    reminders: r.reminders,
    safety: r.safety,
    createdAt: r.created_at,
    calorieOffsetKcal: r.calorie_offset_kcal,
    fasting: r.fasting ?? undefined,
    program: r.program ?? undefined,
    // Empty values are left out so profiles saved before these columns existed stay identical.
    conditions: r.conditions?.length ? r.conditions : undefined,
    cycle: r.cycle ?? undefined,
    pregnancy: r.pregnancy ?? undefined,
    exerciseSwaps: r.exercise_swaps && Object.keys(r.exercise_swaps).length ? r.exercise_swaps : undefined,
    customWorkouts: Array.isArray(r.custom_workouts) && r.custom_workouts.length ? r.custom_workouts : undefined,
  });
  return parsed.success ? parsed.data : null;
}

export async function fetchUserData(): Promise<UserData> {
  const uid = await currentUserId();
  if (!uid) throw new Error('Not signed in');
  const [profiles, meals, habits, workouts, weights, sleep, water, checkins, exercises, family, measurements, customFoods] = await Promise.all([
    fetchAll<ProfileRow>(uid, 'profiles', []),
    fetchAll<MealRow>(uid, 'meal_plan_items', ['plan_date', 'position', 'id']),
    fetchAll<{ checked_on: ISODate; habit_key: string }>(uid, 'habit_checks', ['checked_on', 'habit_key']),
    fetchAll<{ performed_on: ISODate; session_key: string; status: WorkoutLogEntry['status'] }>(uid, 'workout_sessions', ['performed_on', 'session_key']),
    fetchAll<{ logged_on: ISODate; weight_kg: number }>(uid, 'weight_logs', ['logged_on']),
    fetchAll<{ logged_on: ISODate; hours: number }>(uid, 'sleep_logs', ['logged_on']),
    fetchAll<{ logged_on: ISODate; glasses: number }>(uid, 'water_logs', ['logged_on']),
    fetchAll<{ checked_on: ISODate; weight_kg: number; energy: WeeklyCheckin['energy']; hunger: WeeklyCheckin['hunger']; applied_delta_kcal: number }>(uid, 'weekly_checkins',
      ['checked_on'],
    ),
    fetchAll<{ performed_on: ISODate; exercise_id: string; sets: SetLog[] }>(uid, 'exercise_logs', ['performed_on', 'exercise_id']),
    fetchAll<FamilyRow>(uid, 'family_members', ['id']),
    fetchAll<MeasurementRow>(uid, 'body_measurements', ['measured_on']),
    fetchAll<CustomFoodRow>(uid, 'custom_foods', ['id']),
  ]);

  const mealPlans: Record<ISODate, MealPlanItem[]> = {};
  for (const r of meals) {
    (mealPlans[r.plan_date] ??= []).push({
      id: r.id,
      date: r.plan_date,
      slot: r.meal_slot,
      position: r.position,
      foodKey: r.food_key,
      unitKey: r.unit_key,
      quantity: Number(r.quantity),
      status: r.status,
      skipReason: r.skip_reason ?? undefined,
      substituteFor: r.substitute_for ?? undefined,
      updatedAt: r.updated_at,
    });
  }

  const habitChecks: Record<ISODate, string[]> = {};
  for (const r of habits) (habitChecks[r.checked_on] ??= []).push(r.habit_key);

  return {
    profile: profiles[0] ? toProfile(profiles[0]) : null,
    mealPlans,
    habitChecks,
    workoutLog: workouts.map((r) => ({ date: r.performed_on, sessionId: r.session_key, status: r.status })),
    weightLogs: weights.map((r) => ({ date: r.logged_on, weightKg: Number(r.weight_kg) })),
    sleepLogs: Object.fromEntries(sleep.map((r) => [r.logged_on, Number(r.hours)])),
    waterLogs: Object.fromEntries(water.map((r) => [r.logged_on, r.glasses])),
    checkins: checkins.map((r) => ({
      date: r.checked_on,
      weightKg: Number(r.weight_kg),
      energy: r.energy,
      hunger: r.hunger,
      appliedDeltaKcal: r.applied_delta_kcal,
    })),
    exerciseLogs: exercises.map((r) => ({ date: r.performed_on, exerciseId: r.exercise_id, sets: r.sets })),
    family: family.map((r) => ({
      id: r.id,
      name: r.name,
      relation: r.relation ?? undefined,
      age: r.age,
      sex: r.sex,
      heightCm: Number(r.height_cm),
      weightKg: Number(r.weight_kg),
      activityLevel: r.activity_level,
      goal: r.goal,
      dietType: r.diet_type,
      health: r.health,
    })),
    measurements: measurements.map((r) => ({
      date: r.measured_on,
      waistCm: optionalNumber(r.waist_cm),
      chestCm: optionalNumber(r.chest_cm),
      armCm: optionalNumber(r.arm_cm),
      hipCm: optionalNumber(r.hip_cm),
    })),
    customFoods: customFoods.map(
      (r): CustomFood => ({
        id: r.id,
        name: r.name,
        category: r.category,
        mealSlots: r.meal_slots,
        unitLabel: r.unit_label,
        kcal: r.kcal,
        proteinG: Number(r.protein_g),
        items: r.items ?? undefined,
        updatedAt: r.updated_at,
      }),
    ),
  };
}

interface CustomFoodRow {
  id: string;
  name: string;
  category: CustomFood['category'];
  meal_slots: CustomFood['mealSlots'];
  unit_label: string;
  kcal: number;
  protein_g: number | string;
  items: CustomFood['items'] | null;
  updated_at: string;
}

interface MeasurementRow {
  measured_on: ISODate;
  waist_cm: number | null;
  chest_cm: number | null;
  arm_cm: number | null;
  hip_cm: number | null;
}

/** Postgres numerics arrive as strings; null means the measurement was skipped. */
const optionalNumber = (v: number | string | null) => (v === null ? undefined : Number(v));
