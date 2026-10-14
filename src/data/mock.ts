import type { FamilyMember } from '@/domain/family';
import { NO_SAFETY_CONCERNS, type Profile } from '@/domain/profile';
import { addDays, type ISODate } from '@/domain/streaks';
import type { WorkoutLogEntry } from '@/domain/workouts';

/** A realistic sample user for exploring the app without onboarding. */
export const DEMO_PROFILE: Profile = {
  displayName: 'Rohan',
  age: 29,
  sex: 'male',
  heightCm: 172,
  weightKg: 82,
  goal: 'fat_loss',
  focusAreas: ['belly'],
  experience: 'beginner',
  activityLevel: 'light',
  location: 'home',
  daysPerWeek: 3,
  sessionMinutes: 30,
  equipment: ['resistance_band', 'yoga_mat'],
  dietType: 'vegetarian',
  householdFoods: ['roti', 'rice', 'dal', 'mixed_sabzi', 'aloo_sabzi', 'curd', 'poha', 'milk', 'roasted_chana', 'chai'],
  budget: 'tight',
  wakeTime: '06:30',
  sleepTime: '22:45',
  workoutTime: '07:00',
  reminders: { workout: true, meals: false, sleep: true, weighIn: true },
  safety: NO_SAFETY_CONCERNS,
  createdAt: '2026-09-28T07:00:00.000Z',
};

/** Two weeks of imperfect-but-consistent history ending yesterday. */
export function demoHistory(today: ISODate): { habitChecks: Record<ISODate, string[]>; workoutLog: WorkoutLogEntry[] } {
  const habitPattern: string[][] = [
    ['protein', 'water', 'walk'],
    ['protein', 'sabzi', 'water', 'sleep'],
    [],
    ['protein', 'water'],
    ['protein', 'sabzi', 'water', 'walk', 'sleep'],
    ['water', 'walk'],
    ['protein', 'sabzi', 'sleep'],
  ];
  const habitChecks: Record<ISODate, string[]> = {};
  for (let i = 1; i <= 14; i++) {
    const keys = habitPattern[i % habitPattern.length];
    if (keys.length) habitChecks[addDays(today, -i)] = keys;
  }
  const workoutLog: WorkoutLogEntry[] = [
    { date: addDays(today, -12), sessionId: 'full_a', status: 'done' },
    { date: addDays(today, -10), sessionId: 'full_b', status: 'done' },
    { date: addDays(today, -7), sessionId: 'full_a', status: 'done' },
    { date: addDays(today, -3), sessionId: 'full_b', status: 'done' },
  ];
  return { habitChecks, workoutLog };
}

/** The sample user's family, so the family kitchen has something to show. */
export const DEMO_FAMILY: FamilyMember[] = [
  {
    id: 'demo-mummy',
    name: 'Mummy',
    relation: 'Mummy',
    age: 54,
    sex: 'female',
    heightCm: 156,
    weightKg: 64,
    activityLevel: 'light',
    goal: 'maintain',
    dietType: 'vegetarian',
    health: { heartCondition: false, pregnantOrPostpartum: false, diabetesOrBpMedication: true },
  },
  {
    id: 'demo-papa',
    name: 'Papa',
    relation: 'Papa',
    age: 58,
    sex: 'male',
    heightCm: 168,
    weightKg: 76,
    activityLevel: 'sedentary',
    goal: 'fat_loss',
    dietType: 'vegetarian',
    health: { heartCondition: false, pregnantOrPostpartum: false, diabetesOrBpMedication: false },
  },
];
