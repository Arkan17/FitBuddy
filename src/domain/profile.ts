import { z } from 'zod';

import { ProgramEnrollmentSchema } from './program';

export const GOALS = ['fat_loss', 'muscle_gain', 'recomposition'] as const;
export const EXPERIENCE_LEVELS = ['beginner', 'intermediate', 'advanced'] as const;
export const TRAINING_LOCATIONS = ['home', 'gym'] as const;
export const SEXES = ['female', 'male', 'unspecified'] as const;
export const ACTIVITY_LEVELS = ['sedentary', 'light', 'moderate', 'active'] as const;
export const DIET_TYPES = ['vegetarian', 'eggetarian', 'non_vegetarian', 'vegan'] as const;
export const BUDGET_TIERS = ['tight', 'moderate', 'comfortable'] as const;
export const EQUIPMENT = [
  'dumbbells',
  'resistance_band',
  'pullup_bar',
  'yoga_mat',
  'kettlebell',
  'full_gym',
] as const;
export const SESSION_MINUTES = [20, 30, 45, 60] as const;

export type Goal = (typeof GOALS)[number];
export type Experience = (typeof EXPERIENCE_LEVELS)[number];
export type TrainingLocation = (typeof TRAINING_LOCATIONS)[number];
export type Sex = (typeof SEXES)[number];
export type ActivityLevel = (typeof ACTIVITY_LEVELS)[number];
export type DietType = (typeof DIET_TYPES)[number];
export type BudgetTier = (typeof BUDGET_TIERS)[number];
export type Equipment = (typeof EQUIPMENT)[number];

const timeOfDay = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM');

export const SafetyAnswersSchema = z.object({
  heartCondition: z.boolean(),
  chestPainOrFainting: z.boolean(),
  pregnantOrPostpartum: z.boolean(),
  eatingDisorderHistory: z.boolean(),
  recentSurgeryOrInjury: z.boolean(),
  diabetesOrBpMedication: z.boolean(),
});
export type SafetyAnswers = z.infer<typeof SafetyAnswersSchema>;

export const NO_SAFETY_CONCERNS: SafetyAnswers = {
  heartCondition: false,
  chestPainOrFainting: false,
  pregnantOrPostpartum: false,
  eatingDisorderHistory: false,
  recentSurgeryOrInjury: false,
  diabetesOrBpMedication: false,
};

export const ReminderPrefsSchema = z.object({
  workout: z.boolean(),
  meals: z.boolean(),
  sleep: z.boolean(),
  weighIn: z.boolean(),
});
export type ReminderPrefs = z.infer<typeof ReminderPrefsSchema>;

/** Field groups validated per onboarding step. */
export const BasicsSchema = z.object({
  displayName: z.string().trim().max(40).optional(),
  age: z.number().int().min(18, 'FitBuddy is designed for adults (18+)').max(80),
  sex: z.enum(SEXES),
  heightCm: z.number().min(120).max(220),
  weightKg: z.number().min(30).max(250),
});

export const GoalStepSchema = z.object({
  goal: z.enum(GOALS),
  experience: z.enum(EXPERIENCE_LEVELS),
  activityLevel: z.enum(ACTIVITY_LEVELS),
});

/** Areas the user wants to work on most. Fat loss itself is whole-body; this shapes exercise choice. */
export const FocusStepSchema = z.object({
  focusAreas: z.array(z.string()).min(1, 'Pick at least one area (or Full body)'),
});

/** The program the user signs up for; it sets the goal and focus areas. */
export const ProgramStepSchema = z.object({ program: ProgramEnrollmentSchema });

export const TrainingStepSchema = z.object({
  location: z.enum(TRAINING_LOCATIONS),
  daysPerWeek: z.number().int().min(2).max(6),
  sessionMinutes: z.union(SESSION_MINUTES.map((m) => z.literal(m))),
  equipment: z.array(z.enum(EQUIPMENT)),
});

export const FoodStepSchema = z.object({
  dietType: z.enum(DIET_TYPES),
  householdFoods: z.array(z.string()).min(3, 'Pick at least 3 foods you usually eat'),
  budget: z.enum(BUDGET_TIERS),
});

export const ScheduleStepSchema = z.object({
  wakeTime: timeOfDay,
  sleepTime: timeOfDay,
  workoutTime: timeOfDay,
  reminders: ReminderPrefsSchema,
});

export const FASTING_MODES = ['navratri', 'ekadashi', 'shravan_somvar', 'karva_chauth', 'ramadan'] as const;
export type FastingMode = (typeof FASTING_MODES)[number];

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');

/** A vrat / roza period the user switched on. Dates are inclusive. */
export const FastingPeriodSchema = z
  .object({ mode: z.enum(FASTING_MODES), startDate: isoDate, endDate: isoDate })
  .refine((f) => f.endDate >= f.startDate, 'End date must be on or after the start date');
export type FastingPeriod = z.infer<typeof FastingPeriodSchema>;

/** Largest change weekly check-ins may make to the calorie target, either way. */
export const MAX_CALORIE_OFFSET_KCAL = 300;

export const ProfileSchema = BasicsSchema.extend(GoalStepSchema.shape)
  .extend(FocusStepSchema.shape)
  .extend(TrainingStepSchema.shape)
  .extend(FoodStepSchema.shape)
  .extend(ScheduleStepSchema.shape)
  .extend({
    safety: SafetyAnswersSchema,
    createdAt: z.string(),
    /** Set by weekly check-ins; added to the goal-based calorie target. */
    calorieOffsetKcal: z.number().int().min(-MAX_CALORIE_OFFSET_KCAL).max(MAX_CALORIE_OFFSET_KCAL).optional(),
    fasting: FastingPeriodSchema.optional(),
    /** Optional so profiles created before programs existed stay valid. */
    program: ProgramEnrollmentSchema.optional(),
  });

export type Profile = z.infer<typeof ProfileSchema>;
export type ProfileDraft = Partial<Profile>;

export const GOAL_LABELS: Record<Goal, string> = {
  fat_loss: 'Lose fat',
  muscle_gain: 'Build muscle',
  recomposition: 'Recomposition',
};
