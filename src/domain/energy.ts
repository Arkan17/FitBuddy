import type { ActivityLevel, Experience, Goal, Profile, Sex } from './profile';
import { assessProfileSafety } from './safety';

export interface Range {
  low: number;
  mid: number;
  high: number;
}

export interface DailyTargets {
  bmr: number;
  maintenance: number;
  calories: Range;
  protein: Range;
  /** Positive = deficit, negative = surplus. */
  adjustmentKcal: number;
  /** True when a safety rule changed what the goal alone would suggest. */
  adjustedForSafety: boolean;
  notes: string[];
}

export const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
};

/** Minimum daily intake we will ever suggest, regardless of goal. */
export const CALORIE_FLOORS: Record<Sex, number> = {
  female: 1200,
  male: 1500,
  unspecified: 1350,
};

const SEX_CONSTANT: Record<Sex, number> = { male: 5, female: -161, unspecified: -78 };

/** Mifflin–St Jeor. "unspecified" uses the midpoint of the two constants. */
export function bmrMifflinStJeor(sex: Sex, weightKg: number, heightCm: number, age: number): number {
  return 10 * weightKg + 6.25 * heightCm - 5 * age + SEX_CONSTANT[sex];
}

export function bmi(weightKg: number, heightCm: number): number {
  const m = heightCm / 100;
  return weightKg / (m * m);
}

const roundTo = (value: number, step: number) => Math.round(value / step) * step;

function goalAdjustment(goal: Goal, experience: Experience, maintenance: number): number {
  switch (goal) {
    case 'fat_loss':
      return Math.min(maintenance * 0.2, 500);
    case 'recomposition':
      return Math.min(maintenance * 0.05, 200);
    case 'muscle_gain':
      return experience === 'advanced'
        ? -Math.min(maintenance * 0.05, 200)
        : -Math.min(maintenance * 0.1, 300);
  }
}

/**
 * Protein is based on a reference weight so that people with higher body weight
 * get a realistic target (capped at the weight corresponding to BMI 27).
 */
export function proteinTarget(goal: Goal, weightKg: number, heightCm: number): Range {
  const m = heightCm / 100;
  const referenceKg = Math.min(weightKg, 27 * m * m);
  const [low, mid, high] = goal === 'muscle_gain' ? [1.4, 1.6, 1.8] : [1.2, 1.4, 1.6];
  return {
    low: roundTo(referenceKg * low, 5),
    mid: roundTo(referenceKg * mid, 5),
    high: roundTo(referenceKg * high, 5),
  };
}

type TargetInput = Pick<
  Profile,
  'sex' | 'weightKg' | 'heightCm' | 'age' | 'activityLevel' | 'goal' | 'experience' | 'safety' | 'calorieOffsetKcal'
> &
  Partial<Pick<Profile, 'pregnancy' | 'conditions'>>;

/** Largest daily surplus we suggest, check-in tweaks included. */
export const MAX_SURPLUS_KCAL = 500;

export function calculateTargets(p: TargetInput): DailyTargets {
  const safety = assessProfileSafety(p);
  const bmr = bmrMifflinStJeor(p.sex, p.weightKg, p.heightCm, p.age);
  const maintenance = bmr * ACTIVITY_MULTIPLIERS[p.activityLevel];
  const notes: string[] = [];
  let adjustedForSafety = false;

  let adjustment = goalAdjustment(p.goal, p.experience, maintenance);
  if (adjustment > 0 && adjustment > safety.maxDeficitKcal) {
    adjustment = safety.maxDeficitKcal;
    adjustedForSafety = true;
    notes.push(
      safety.noDeficit
        ? 'We are not suggesting a calorie deficit for you. Please plan any changes with a doctor or dietitian.'
        : 'We kept your deficit gentle based on your health answers.',
    );
  }

  // Check-in tweaks move the target, but never past the safety caps above.
  const offset = p.calorieOffsetKcal ?? 0;
  if (offset) {
    const base = adjustment;
    // A deeper deficit is allowed only up to the safety cap; a surplus only up to MAX_SURPLUS_KCAL.
    const deficitCap = Math.max(base, safety.maxDeficitKcal);
    adjustment = Math.max(-MAX_SURPLUS_KCAL, Math.min(base - offset, deficitCap));
    const applied = Math.round(base - adjustment);
    if (applied) notes.push(`Includes a ${applied > 0 ? '+' : ''}${applied} kcal tweak from your weekly check-ins.`);
  }

  const floor = Math.max(CALORIE_FLOORS[p.sex], bmr);
  let target = maintenance - adjustment;
  if (target < floor) {
    target = Math.min(floor, maintenance);
    adjustedForSafety = true;
    notes.push('We raised your target so it never drops below a safe minimum.');
  }
  adjustment = maintenance - target;

  const mid = roundTo(target, 50);
  notes.push('These are starting estimates. We will refine them from your weekly check-ins.');

  return {
    bmr: Math.round(bmr),
    maintenance: roundTo(maintenance, 50),
    calories: { low: roundTo(mid * 0.9, 50), mid, high: roundTo(mid * 1.1, 50) },
    protein: proteinTarget(p.goal, p.weightKg, p.heightCm),
    adjustmentKcal: Math.round(adjustment),
    adjustedForSafety,
    notes,
  };
}
