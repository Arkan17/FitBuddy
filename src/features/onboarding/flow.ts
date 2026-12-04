import {
  BasicsSchema,
  FocusStepSchema,
  FoodStepSchema,
  GoalStepSchema,
  NO_SAFETY_CONCERNS,
  ProgramStepSchema,
  ScheduleStepSchema,
  TrainingStepSchema,
  type ProfileDraft,
} from '@/domain/profile';

// The intro slides come before this flow, so it opens straight on the first question.
// Focus areas come with the chosen program, so beginners aren't asked about muscles up front.
export const STEPS = ['basics', 'program', 'goal', 'training', 'food', 'schedule', 'safety', 'summary'] as const;
export type StepKey = (typeof STEPS)[number] | 'focus';

/** Short names shown above each step, so people know where they are. */
export const STEP_NAMES: Record<(typeof STEPS)[number], string> = {
  basics: 'About you',
  program: 'Your goal',
  goal: 'Starting point',
  training: 'Workouts',
  food: 'Food',
  schedule: 'Your day',
  safety: 'Safety',
  summary: 'Your plan',
};

const SCHEMAS: Partial<Record<StepKey, { safeParse: (v: unknown) => { success: boolean; error?: { issues: { message: string }[] } } }>> = {
  basics: BasicsSchema,
  program: ProgramStepSchema,
  goal: GoalStepSchema,
  focus: FocusStepSchema,
  training: TrainingStepSchema,
  food: FoodStepSchema,
  schedule: ScheduleStepSchema,
};

const FRIENDLY: Partial<Record<StepKey, string>> = {
  basics: 'Please fill in your age, height and weight.',
  program: 'Pick what you want to achieve and how long you’ll give it.',
  goal: 'Choose your experience and how active your day is.',
  training: 'Choose where you train and how many days work for you.',
  food: 'Choose your diet type, budget and at least 3 foods you usually eat.',
};

/** Returns a friendly error message, or null when the step is complete. */
export function validateStep(step: StepKey, draft: ProfileDraft): string | null {
  const schema = SCHEMAS[step];
  if (!schema) return null;
  const result = schema.safeParse(draft);
  if (result.success) return null;
  const first = result.error?.issues[0]?.message ?? '';
  // Surface specific messages we wrote ourselves; fall back to a friendly summary.
  return /18\+|at least 3|at least one area/.test(first) ? first : FRIENDLY[step] ?? 'Please complete this step.';
}

/** Sensible defaults so later steps start pre-filled rather than empty. */
export const DRAFT_DEFAULTS: ProfileDraft = {
  sex: 'unspecified',
  daysPerWeek: 3,
  sessionMinutes: 30,
  equipment: [],
  focusAreas: ['full_body'],
  householdFoods: [],
  wakeTime: '06:30',
  sleepTime: '22:30',
  workoutTime: '07:00',
  reminders: { workout: true, meals: false, sleep: true, weighIn: true, water: true },
  safety: NO_SAFETY_CONCERNS,
};

export function shiftTime(time: string, minutes: number): string {
  const [h, m] = time.split(':').map(Number);
  const total = (((h * 60 + m + minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export function formatTime(time: string): string {
  const [h, m] = time.split(':').map(Number);
  const suffix = h >= 12 ? 'pm' : 'am';
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${suffix}`;
}
