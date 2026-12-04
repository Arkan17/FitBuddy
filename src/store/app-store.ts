import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { DEMO_FAMILY, DEMO_PROFILE, demoHistory } from '@/data/mock';
import type { WeeklyCheckin } from '@/domain/checkin';
import type { CoachProposal } from '@/domain/coach';
import type { FamilyMember } from '@/domain/family';
import type { CustomFood } from '@/domain/foods';
import type { HealthDay } from '@/domain/health';
import type { MealPlanItem } from '@/domain/meal-plan';
import { ProfileSchema, type Profile, type ProfileDraft } from '@/domain/profile';
import { PROGRAMS, enrollmentId, type ProgramEnrollment } from '@/domain/program';
import type { ExerciseLog } from '@/domain/progression';
import { addDays, toISODate, type ISODate } from '@/domain/streaks';
import type { WorkoutLogEntry } from '@/domain/workouts';
import { clearOutbox, enqueue, newId } from '@/services/sync';

export interface CoachMessage {
  id: string;
  sender: 'user' | 'coach';
  text: string;
  proposal?: CoachProposal;
  timestamp: string;
}

/** Tape measurements in cm; any of them may be skipped. One entry per day. */
export interface BodyMeasurement {
  date: ISODate;
  waistCm?: number;
  chestCm?: number;
  armCm?: number;
  hipCm?: number;
}

export interface WeightLogEntry {
  date: ISODate;
  weightKg: number;
}

interface PersistedState {
  profile: Profile | null;
  draft: ProfileDraft;
  habitChecks: Record<ISODate, string[]>;
  workoutLog: WorkoutLogEntry[];
  /** Each day's meal plan, created the first time that day is opened. */
  mealPlans: Record<ISODate, MealPlanItem[]>;
  isDemo: boolean;
  weightLogs: WeightLogEntry[];
  sleepLogs: Record<ISODate, number>;
  waterLogs: Record<ISODate, number>;
  themeMode: 'system' | 'light' | 'dark';
  coachMessages: CoachMessage[];
  checkins: WeeklyCheckin[];
  /** Reps, time and load per exercise per day; drives progressive overload. */
  exerciseLogs: ExerciseLog[];
  /** Other adults eating from the same kitchen. */
  family: FamilyMember[];
  measurements: BodyMeasurement[];
  /** Progress photo file names (in the app's documents folder) by date. Device-only; never uploaded. */
  progressPhotos: Record<ISODate, string>;
  /** The intro slides show once, the first time the app opens. */
  introSeen: boolean;
  /** Program runs (see `enrollmentId`) whose completion has already been celebrated. */
  celebratedPrograms: string[];
  /** The account whose data this device holds. A different (or no) value means it must be downloaded once. */
  accountId: string | null;
  /** Chose to use the app without an account; changes wait in the outbox until they log in. */
  guest: boolean;
  /** Spoken cues during workouts. Device-only. */
  voiceCues: boolean;
  /** Reading steps, active calories and sleep from Health Connect / Apple Health. Device-only. */
  healthLinked: boolean;
  healthDays: Record<ISODate, HealthDay>;
  /** Dishes and saved meals the user added by hand. */
  customFoods: CustomFood[];
  /** App language. Device-only. */
  language: AppLanguage;
  /** First-run guides and one-time hints already shown (see `ScreenGuide`). Device-only. */
  guidesSeen: string[];
}

export type AppLanguage = 'en' | 'hi';

/** Everything that is saved to the user's account (the rest is device-only). */
export type UserData = Pick<
  PersistedState,
  | 'profile'
  | 'habitChecks'
  | 'workoutLog'
  | 'mealPlans'
  | 'weightLogs'
  | 'sleepLogs'
  | 'waterLogs'
  | 'checkins'
  | 'exerciseLogs'
  | 'family'
  | 'measurements'
  | 'customFoods'
>;

interface AppState extends PersistedState {
  hydrated: boolean;
  updateDraft: (patch: ProfileDraft) => void;
  completeOnboarding: () => { ok: true } | { ok: false; error: string };
  updateProfile: (patch: Partial<Profile>) => void;
  loadDemo: () => void;
  toggleHabit: (date: ISODate, key: string) => void;
  logWorkout: (entry: WorkoutLogEntry) => void;
  setMealPlan: (date: ISODate, items: MealPlanItem[]) => void;
  setMealStatus: (date: ISODate, id: string, status: MealPlanItem['status'], skipReason?: string) => void;
  updateMealQuantity: (date: ISODate, id: string, quantity: number) => void;
  addCustomMealItem: (date: ISODate, item: MealPlanItem) => void;
  addSubstitute: (date: ISODate, item: MealPlanItem) => void;
  removeMealItem: (date: ISODate, id: string) => void;
  logWeight: (date: ISODate, weightKg: number) => void;
  logSleep: (date: ISODate, hours: number) => void;
  logWater: (date: ISODate, glasses: number) => void;
  setThemeMode: (mode: 'system' | 'light' | 'dark') => void;
  addCoachMessage: (msg: CoachMessage) => void;
  clearCoachMessages: () => void;
  submitCheckin: (checkin: WeeklyCheckin) => void;
  logExerciseSets: (log: ExerciseLog) => void;
  saveFamilyMember: (member: FamilyMember) => void;
  removeFamilyMember: (id: string) => void;
  logMeasurement: (m: BodyMeasurement) => void;
  setProgressPhoto: (date: ISODate, fileName: string | null) => void;
  saveCustomFood: (food: CustomFood) => void;
  removeCustomFood: (id: string) => void;
  /** Copies what was eaten at `slot` on `fromDate` into `toDate` as eaten. Returns how many items were added. */
  repeatMeal: (fromDate: ISODate, toDate: ISODate, slot: MealPlanItem['slot']) => number;
  setLanguage: (language: AppLanguage) => void;
  resetAll: () => void;
  /** Replaces this device's copy of the account data with what the server has. */
  replaceUserData: (data: UserData, accountId: string) => void;
  setAccountId: (accountId: string) => void;
  markIntroSeen: () => void;
  markGuideSeen: (key: string) => void;
  startAsGuest: () => void;
  setVoiceCues: (on: boolean) => void;
  setHealthLinked: (on: boolean) => void;
  /** Stores what the health app reported; its sleep fills days the user hasn't logged by hand. */
  mergeHealthDays: (days: Record<ISODate, HealthDay>) => void;
  /** Enrols in a program starting today; updates the goal and focus areas to match. */
  startProgram: (program: Pick<ProgramEnrollment, 'key' | 'weeks'>) => void;
  markProgramCelebrated: (program: ProgramEnrollment) => void;
}

const initial: PersistedState = {
  profile: null,
  draft: {},
  habitChecks: {},
  workoutLog: [],
  mealPlans: {},
  isDemo: false,
  weightLogs: [],
  sleepLogs: {},
  waterLogs: {},
  themeMode: 'system',
  coachMessages: [],
  checkins: [],
  exerciseLogs: [],
  family: [],
  measurements: [],
  progressPhotos: {},
  introSeen: false,
  celebratedPrograms: [],
  accountId: null,
  guest: false,
  voiceCues: true,
  healthLinked: false,
  healthDays: {},
  customFoods: [],
  language: 'en',
  guidesSeen: [],
};

// Sync helpers ----------------------------------------------------------------
// The demo profile is local only and never leaves the device.

function syncProfile(p: Profile) {
  enqueue({
    kind: 'upsert',
    table: 'profiles',
    key: 'me',
    onConflict: 'user_id',
    row: {
      display_name: p.displayName ?? null,
      age: p.age,
      sex: p.sex,
      height_cm: p.heightCm,
      weight_kg: p.weightKg,
      goal: p.goal,
      focus_areas: p.focusAreas,
      experience: p.experience,
      activity_level: p.activityLevel,
      training_location: p.location,
      days_per_week: p.daysPerWeek,
      session_minutes: p.sessionMinutes,
      equipment: p.equipment,
      diet_type: p.dietType,
      budget: p.budget,
      household_foods: p.householdFoods,
      wake_time: p.wakeTime,
      sleep_time: p.sleepTime,
      workout_time: p.workoutTime,
      reminders: p.reminders,
      safety: p.safety,
      calorie_offset_kcal: p.calorieOffsetKcal ?? 0,
      fasting: p.fasting ?? null,
      program: p.program ?? null,
      conditions: p.conditions ?? [],
      cycle: p.cycle ?? null,
      pregnancy: p.pregnancy ?? null,
      exercise_swaps: p.exerciseSwaps ?? {},
      custom_workouts: p.customWorkouts ?? [],
      updated_at: new Date().toISOString(),
    },
  });
}

function syncMealItem(i: MealPlanItem) {
  enqueue({
    kind: 'upsert',
    table: 'meal_plan_items',
    key: i.id,
    onConflict: 'id',
    row: {
      id: i.id,
      plan_date: i.date,
      meal_slot: i.slot,
      position: i.position,
      food_key: i.foodKey,
      unit_key: i.unitKey,
      quantity: i.quantity,
      status: i.status,
      skip_reason: i.skipReason ?? null,
      substitute_for: i.substituteFor ?? null,
      updated_at: i.updatedAt,
    },
  });
}

function syncFamilyMember(m: FamilyMember) {
  enqueue({
    kind: 'upsert',
    table: 'family_members',
    key: m.id,
    onConflict: 'id',
    row: {
      id: m.id,
      name: m.name,
      relation: m.relation ?? null,
      age: m.age,
      sex: m.sex,
      height_cm: m.heightCm,
      weight_kg: m.weightKg,
      activity_level: m.activityLevel,
      goal: m.goal,
      diet_type: m.dietType,
      health: m.health,
      updated_at: new Date().toISOString(),
    },
  });
}

function syncMeasurement(m: BodyMeasurement) {
  enqueue({
    kind: 'upsert',
    table: 'body_measurements',
    key: m.date,
    onConflict: 'user_id,measured_on',
    row: {
      measured_on: m.date,
      waist_cm: m.waistCm ?? null,
      chest_cm: m.chestCm ?? null,
      arm_cm: m.armCm ?? null,
      hip_cm: m.hipCm ?? null,
      updated_at: new Date().toISOString(),
    },
  });
}

function syncCustomFood(f: CustomFood) {
  enqueue({
    kind: 'upsert',
    table: 'custom_foods',
    key: f.id,
    onConflict: 'id',
    row: {
      id: f.id,
      name: f.name,
      category: f.category,
      meal_slots: f.mealSlots,
      unit_label: f.unitLabel,
      kcal: f.kcal,
      protein_g: f.proteinG,
      items: f.items ?? null,
      updated_at: f.updatedAt,
    },
  });
}

function syncWeight(w: WeightLogEntry) {
  enqueue({ kind: 'upsert', table: 'weight_logs', key: w.date, onConflict: 'user_id,logged_on', row: { logged_on: w.date, weight_kg: w.weightKg } });
}

function syncCheckin(checkin: WeeklyCheckin) {
  enqueue({
    kind: 'upsert',
    table: 'weekly_checkins',
    key: checkin.date,
    onConflict: 'user_id,checked_on',
    row: {
      checked_on: checkin.date,
      weight_kg: checkin.weightKg,
      energy: checkin.energy,
      hunger: checkin.hunger,
      applied_delta_kcal: checkin.appliedDeltaKcal,
    },
  });
}

function syncExerciseLog(log: ExerciseLog) {
  enqueue({
    kind: 'upsert',
    table: 'exercise_logs',
    key: `${log.date}:${log.exerciseId}`,
    onConflict: 'user_id,performed_on,exercise_id',
    row: { performed_on: log.date, exercise_id: log.exerciseId, sets: log.sets, updated_at: new Date().toISOString() },
  });
}

function syncWorkout(entry: WorkoutLogEntry) {
  enqueue({
    kind: 'upsert',
    table: 'workout_sessions',
    key: `${entry.date}:${entry.sessionId}`,
    onConflict: 'user_id,performed_on,session_key',
    row: { performed_on: entry.date, session_key: entry.sessionId, status: entry.status, updated_at: new Date().toISOString() },
  });
}

function syncHabitCheck(date: ISODate, key: string) {
  enqueue({ kind: 'upsert', table: 'habit_checks', key: `${date}:${key}`, onConflict: 'user_id,checked_on,habit_key', row: { checked_on: date, habit_key: key } });
}

function syncSleep(date: ISODate, hours: number) {
  enqueue({ kind: 'upsert', table: 'sleep_logs', key: date, onConflict: 'user_id,logged_on', row: { logged_on: date, hours, updated_at: new Date().toISOString() } });
}

function syncWater(date: ISODate, glasses: number) {
  enqueue({ kind: 'upsert', table: 'water_logs', key: date, onConflict: 'user_id,logged_on', row: { logged_on: date, glasses, updated_at: new Date().toISOString() } });
}

/** Queues all of this device's account data, e.g. for an account that has never seen it. */
export function enqueueAllUserData() {
  const s = useAppStore.getState();
  if (s.isDemo || !s.profile) return;
  syncProfile(s.profile);
  // Meals may log custom foods; send those first so nothing points at a missing food.
  s.customFoods.forEach(syncCustomFood);
  // Parents first: a substitute references the item it replaces.
  const items = Object.values(s.mealPlans).flat();
  items.filter((i) => !i.substituteFor).forEach(syncMealItem);
  items.filter((i) => i.substituteFor).forEach(syncMealItem);
  for (const [date, keys] of Object.entries(s.habitChecks)) keys.forEach((k) => syncHabitCheck(date, k));
  s.workoutLog.forEach(syncWorkout);
  s.weightLogs.forEach(syncWeight);
  for (const [date, hours] of Object.entries(s.sleepLogs)) syncSleep(date, hours);
  for (const [date, glasses] of Object.entries(s.waterLogs)) syncWater(date, glasses);
  s.checkins.forEach(syncCheckin);
  s.exerciseLogs.forEach(syncExerciseLog);
  s.family.forEach(syncFamilyMember);
  s.measurements.forEach(syncMeasurement);
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => {
      const live = () => !get().isDemo;
      const patchItem = (date: ISODate, id: string, patch: Partial<MealPlanItem>) => {
        const items = get().mealPlans[date] ?? [];
        const next = items.map((i) => (i.id === id ? { ...i, ...patch, updatedAt: new Date().toISOString() } : i));
        set({ mealPlans: { ...get().mealPlans, [date]: next } });
        const changed = next.find((i) => i.id === id);
        if (changed && live()) syncMealItem(changed);
      };

      return {
        ...initial,
        hydrated: false,

        updateDraft: (patch) => set((s) => ({ draft: { ...s.draft, ...patch } })),

        completeOnboarding: () => {
          const today = toISODate(new Date());
          const { program } = get().draft;
          const parsed = ProfileSchema.safeParse({
            ...get().draft,
            // The program starts the day onboarding is finished, not the day it was picked.
            program: program ? { ...program, startDate: today } : undefined,
            createdAt: new Date().toISOString(),
          });
          if (!parsed.success) {
            return { ok: false, error: parsed.error.issues[0]?.message ?? 'Some answers are missing.' };
          }
          const initialWeight: WeightLogEntry = { date: today, weightKg: parsed.data.weightKg };
          set({ profile: parsed.data, draft: {}, isDemo: false, weightLogs: [initialWeight], introSeen: true });
          syncProfile(parsed.data);
          return { ok: true };
        },

        updateProfile: (patch) => {
          const current = get().profile;
          if (!current) return;
          const parsed = ProfileSchema.safeParse({ ...current, ...patch });
          if (!parsed.success) return;
          // Today's meals were sized for the old profile; let them regenerate.
          const today = toISODate(new Date());
          const untouched = (get().mealPlans[today] ?? []).every((i) => i.status === 'pending');
          const mealPlans = { ...get().mealPlans };
          if (untouched) delete mealPlans[today];
          set({ profile: parsed.data, mealPlans });
          if (live()) syncProfile(parsed.data);
        },

        loadDemo: () => {
          const today = toISODate(new Date());
          const history = demoHistory(today);
          const demoWeights: WeightLogEntry[] = [
            { date: '2026-09-28', weightKg: 83.2 },
            { date: '2026-10-05', weightKg: 82.5 },
            { date: today, weightKg: 82.0 },
          ];
          set({
            ...initial,
            language: get().language,
            // Mid-way through a program so the progress card has something to show.
            profile: { ...DEMO_PROFILE, program: { key: 'lose_belly', weeks: 12, startDate: addDays(today, -25) } },
            isDemo: true,
            introSeen: true,
            weightLogs: demoWeights,
            waterLogs: { [today]: 6 },
            sleepLogs: { [today]: 7.5 },
            family: DEMO_FAMILY,
            ...history,
          });
        },

        toggleHabit: (date, key) => {
          const current = get().habitChecks[date] ?? [];
          const on = !current.includes(key);
          set({ habitChecks: { ...get().habitChecks, [date]: on ? [...current, key] : current.filter((k) => k !== key) } });
          if (!live()) return;
          if (on) syncHabitCheck(date, key);
          else enqueue({ kind: 'delete', table: 'habit_checks', key: `${date}:${key}`, match: { checked_on: date, habit_key: key } });
        },

        logWorkout: (entry) => {
          set((s) => ({
            workoutLog: [...s.workoutLog.filter((w) => !(w.date === entry.date && w.sessionId === entry.sessionId)), entry],
          }));
          if (live()) syncWorkout(entry);
        },

        setMealPlan: (date, items) => {
          set({ mealPlans: { ...get().mealPlans, [date]: items } });
          if (live()) items.forEach(syncMealItem);
        },

        setMealStatus: (date, id, status, skipReason) =>
          patchItem(date, id, { status, skipReason: status === 'skipped' ? skipReason : undefined }),

        updateMealQuantity: (date, id, quantity) => patchItem(date, id, { quantity }),

        addCustomMealItem: (date, item) => {
          set({ mealPlans: { ...get().mealPlans, [date]: [...(get().mealPlans[date] ?? []), item] } });
          if (live()) syncMealItem(item);
        },

        addSubstitute: (date, item) => {
          set({ mealPlans: { ...get().mealPlans, [date]: [...(get().mealPlans[date] ?? []), item] } });
          if (live()) syncMealItem(item);
        },

        removeMealItem: (date, id) => {
          set({ mealPlans: { ...get().mealPlans, [date]: (get().mealPlans[date] ?? []).filter((i) => i.id !== id) } });
          if (live()) enqueue({ kind: 'delete', table: 'meal_plan_items', key: id, match: { id } });
        },

        logWeight: (date, weightKg) => {
          const currentLogs = get().weightLogs.filter((w) => w.date !== date);
          const nextLogs = [...currentLogs, { date, weightKg }].sort((a, b) => a.date.localeCompare(b.date));
          set({ weightLogs: nextLogs });
          // The profile follows the newest weigh-in; filling in an older day leaves it alone.
          const p = get().profile;
          if (p && nextLogs[nextLogs.length - 1].date === date) {
            set({ profile: { ...p, weightKg } });
            if (live()) syncProfile({ ...p, weightKg });
          }
          if (live()) syncWeight({ date, weightKg });
        },

        logSleep: (date, hours) => {
          set({ sleepLogs: { ...get().sleepLogs, [date]: hours } });
          if (live()) syncSleep(date, hours);
        },

        logWater: (date, glasses) => {
          const count = Math.min(40, Math.max(0, glasses));
          set({ waterLogs: { ...get().waterLogs, [date]: count } });
          if (live()) syncWater(date, count);
        },

        setThemeMode: (mode) => set({ themeMode: mode }),

        addCoachMessage: (msg) => set((s) => ({ coachMessages: [...s.coachMessages, msg] })),

        clearCoachMessages: () => set({ coachMessages: [] }),

        submitCheckin: (checkin) => {
          set({ checkins: [...get().checkins.filter((c) => c.date !== checkin.date), checkin].sort((a, b) => a.date.localeCompare(b.date)) });
          if (live()) syncCheckin(checkin);
        },

        logExerciseSets: (log) => {
          const others = get().exerciseLogs.filter((l) => !(l.date === log.date && l.exerciseId === log.exerciseId));
          set({ exerciseLogs: log.sets.length ? [...others, log] : others });
          if (!live()) return;
          if (log.sets.length) syncExerciseLog(log);
          else enqueue({ kind: 'delete', table: 'exercise_logs', key: `${log.date}:${log.exerciseId}`, match: { performed_on: log.date, exercise_id: log.exerciseId } });
        },

        saveFamilyMember: (member) => {
          const exists = get().family.some((m) => m.id === member.id);
          set({ family: exists ? get().family.map((m) => (m.id === member.id ? member : m)) : [...get().family, member] });
          if (live()) syncFamilyMember(member);
        },

        removeFamilyMember: (id) => {
          set({ family: get().family.filter((m) => m.id !== id) });
          if (live()) enqueue({ kind: 'delete', table: 'family_members', key: id, match: { id } });
        },

        logMeasurement: (m) => {
          const measurements = [...get().measurements.filter((x) => x.date !== m.date), m].sort((a, b) => a.date.localeCompare(b.date));
          set({ measurements });
          if (live()) syncMeasurement(m);
        },

        setProgressPhoto: (date, fileName) => {
          const progressPhotos = { ...get().progressPhotos };
          if (fileName) progressPhotos[date] = fileName;
          else delete progressPhotos[date];
          set({ progressPhotos });
        },

        saveCustomFood: (food) => {
          const exists = get().customFoods.some((f) => f.id === food.id);
          set({ customFoods: exists ? get().customFoods.map((f) => (f.id === food.id ? food : f)) : [...get().customFoods, food] });
          if (live()) syncCustomFood(food);
        },

        // Meals already logged with this food keep their numbers on the server; on this phone they
        // drop out of the totals, like any food that leaves the catalogue.
        removeCustomFood: (id) => {
          set({ customFoods: get().customFoods.filter((f) => f.id !== id) });
          if (live()) enqueue({ kind: 'delete', table: 'custom_foods', key: id, match: { id } });
        },

        repeatMeal: (fromDate, toDate, slot) => {
          const source = (get().mealPlans[fromDate] ?? []).filter((i) => i.slot === slot && i.status === 'eaten');
          if (!source.length) return 0;
          const existing = get().mealPlans[toDate] ?? [];
          const start = existing.filter((i) => i.slot === slot).reduce((m, i) => Math.max(m, i.position), 0) + 1;
          const now = new Date().toISOString();
          const added: MealPlanItem[] = source.map((i, n) => ({
            id: newId(),
            date: toDate,
            slot,
            position: start + n,
            foodKey: i.foodKey,
            unitKey: i.unitKey,
            quantity: i.quantity,
            status: 'eaten',
            updatedAt: now,
          }));
          set({ mealPlans: { ...get().mealPlans, [toDate]: [...existing, ...added] } });
          if (live()) added.forEach(syncMealItem);
          return added.length;
        },

        setLanguage: (language) => set({ language }),

        resetAll: () => {
          clearOutbox();
          // Starting over should not replay the intro, nor ask a guest to log in.
          set({ ...initial, introSeen: true, guest: get().guest, language: get().language });
        },

        replaceUserData: (data, accountId) => set({ ...data, accountId, isDemo: false, guest: false, draft: {}, introSeen: true }),

        setAccountId: (accountId) => set({ accountId, guest: false }),

        markIntroSeen: () => set({ introSeen: true }),

        markGuideSeen: (key) => {
          if (!get().guidesSeen.includes(key)) set({ guidesSeen: [...get().guidesSeen, key] });
        },

        startAsGuest: () => set({ guest: true, isDemo: false, introSeen: true }),

        setVoiceCues: (voiceCues) => set({ voiceCues }),

        setHealthLinked: (healthLinked) => set(healthLinked ? { healthLinked } : { healthLinked, healthDays: {} }),

        mergeHealthDays: (days) => {
          set({ healthDays: { ...get().healthDays, ...days } });
          const sleepLogs = get().sleepLogs;
          for (const [date, d] of Object.entries(days)) {
            if (d.sleepHours && sleepLogs[date] === undefined && d.sleepHours >= 1 && d.sleepHours <= 16) {
              get().logSleep(date, Math.min(12, Math.max(4, d.sleepHours)));
            }
          }
        },

        startProgram: ({ key, weeks }) => {
          const def = PROGRAMS[key];
          get().updateProfile({
            program: { key, weeks, startDate: toISODate(new Date()) },
            goal: def.goal,
            focusAreas: def.focusAreas,
          });
        },

        markProgramCelebrated: (program) => {
          const id = enrollmentId(program);
          if (!get().celebratedPrograms.includes(id)) set({ celebratedPrograms: [...get().celebratedPrograms, id] });
        },
      };
    },
    {
      name: 'fitsaathi/app',
      version: 3,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({
        profile,
        draft,
        habitChecks,
        workoutLog,
        mealPlans,
        isDemo,
        weightLogs,
        sleepLogs,
        waterLogs,
        themeMode,
        coachMessages,
        checkins,
        exerciseLogs,
        family,
        measurements,
        progressPhotos,
        introSeen,
        celebratedPrograms,
        accountId,
        guest,
        voiceCues,
        healthLinked,
        healthDays,
        customFoods,
        language,
        guidesSeen,
      }) => ({
        profile,
        draft,
        habitChecks,
        workoutLog,
        mealPlans,
        isDemo,
        weightLogs,
        sleepLogs,
        waterLogs,
        themeMode,
        coachMessages,
        checkins,
        exerciseLogs,
        family,
        measurements,
        progressPhotos,
        introSeen,
        celebratedPrograms,
        accountId,
        guest,
        voiceCues,
        healthLinked,
        healthDays,
        customFoods,
        language,
        guidesSeen,
      }),
      // Never trust persisted data blindly: an invalid profile sends the user back to onboarding.
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<PersistedState>;
        const profile = ProfileSchema.safeParse(p.profile);
        return {
          ...current,
          ...p,
          mealPlans: p.mealPlans ?? {},
          weightLogs: p.weightLogs ?? [],
          sleepLogs: p.sleepLogs ?? {},
          waterLogs: p.waterLogs ?? {},
          themeMode: p.themeMode ?? 'system',
          coachMessages: p.coachMessages ?? [],
          checkins: p.checkins ?? [],
          exerciseLogs: p.exerciseLogs ?? [],
          family: p.family ?? [],
          measurements: p.measurements ?? [],
          progressPhotos: p.progressPhotos ?? {},
          // Anyone who already has a profile has been through the intro in spirit.
          introSeen: p.introSeen ?? !!profile.success,
          celebratedPrograms: p.celebratedPrograms ?? [],
          accountId: p.accountId ?? null,
          guest: p.guest ?? false,
          voiceCues: p.voiceCues ?? true,
          healthLinked: p.healthLinked ?? false,
          healthDays: p.healthDays ?? {},
          customFoods: p.customFoods ?? [],
          language: p.language ?? 'en',
          guidesSeen: p.guidesSeen ?? [],
          profile: profile.success ? profile.data : null,
        };
      },
      onRehydrateStorage: () => () => useAppStore.setState({ hydrated: true }),
    },
  ),
);

/** Dates with any recorded activity (a habit ticked, a workout done, a meal eaten or weight logged). */
export function selectActiveDates(
  s: Pick<PersistedState, 'habitChecks' | 'workoutLog'> & Partial<Pick<PersistedState, 'mealPlans' | 'weightLogs' | 'waterLogs'>>,
): ISODate[] {
  const dates = new Set<ISODate>();
  for (const [date, keys] of Object.entries(s.habitChecks)) if (keys.length) dates.add(date);
  for (const w of s.workoutLog) if (w.status === 'done') dates.add(w.date);
  for (const [date, items] of Object.entries(s.mealPlans ?? {})) if (items.some((i) => i.status === 'eaten')) dates.add(date);
  for (const entry of s.weightLogs ?? []) dates.add(entry.date);
  for (const [date, count] of Object.entries(s.waterLogs ?? {})) if (count > 0) dates.add(date);
  return [...dates];
}
