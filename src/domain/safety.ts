import type { HealthCondition, PregnancySettings, SafetyAnswers } from './profile';
import { addDays, toISODate, type ISODate } from './streaks';

export type SafetyLevel = 'clear' | 'caution' | 'consult';

export interface SafetyAssessment {
  level: SafetyLevel;
  /** Human-readable reasons, written without diagnosing anything. */
  reasons: string[];
  /** Keep workouts low-impact and moderate. */
  limitIntensity: boolean;
  /** Do not prescribe any calorie deficit. */
  noDeficit: boolean;
  /** Upper bound on daily deficit when a deficit is allowed. */
  maxDeficitKcal: number;
}

export const DEFAULT_MAX_DEFICIT_KCAL = 500;
const CAUTIOUS_MAX_DEFICIT_KCAL = 300;

/**
 * Turns screening answers into plan restrictions. This is a conservative gate,
 * not a medical evaluation: anything uncertain leans towards "check with a doctor".
 */
export function assessSafety(answers: SafetyAnswers, age: number): SafetyAssessment {
  const consult: string[] = [];
  const caution: string[] = [];

  if (answers.heartCondition) consult.push('You mentioned a heart condition.');
  if (answers.chestPainOrFainting) consult.push('You mentioned chest pain, dizziness or fainting.');
  if (answers.pregnantOrPostpartum) consult.push('You are pregnant or recently gave birth.');
  if (answers.eatingDisorderHistory) consult.push('You mentioned a history of disordered eating.');
  if (answers.recentSurgeryOrInjury) caution.push('You have a recent surgery or injury.');
  if (answers.diabetesOrBpMedication) caution.push('You take medication for diabetes or blood pressure.');
  if (age >= 65) caution.push('Starting gently is wise at 65+.');

  const level: SafetyLevel = consult.length ? 'consult' : caution.length ? 'caution' : 'clear';
  const noDeficit = answers.eatingDisorderHistory || answers.pregnantOrPostpartum;

  return {
    level,
    reasons: [...consult, ...caution],
    limitIntensity: level !== 'clear',
    noDeficit,
    maxDeficitKcal: noDeficit ? 0 : level === 'clear' ? DEFAULT_MAX_DEFICIT_KCAL : CAUTIOUS_MAX_DEFICIT_KCAL,
  };
}

/** Weeks after birth with no calorie deficit at all, and with a gentle one after that. */
export const POSTPARTUM_NO_DEFICIT_WEEKS = 12;

interface ProfileSafetyInput {
  safety: SafetyAnswers;
  age: number;
  pregnancy?: PregnancySettings;
  conditions?: HealthCondition[];
}

/**
 * The screening answers plus what the user set up later: pregnancy or postpartum mode, and
 * ongoing conditions. Every plan, target and check-in goes through this.
 */
export function assessProfileSafety(p: ProfileSafetyInput, today: ISODate = toISODate(new Date())): SafetyAssessment {
  const base = assessSafety(p.safety, p.age);
  const reasons = [...base.reasons];
  let { level, noDeficit, maxDeficitKcal, limitIntensity } = base;
  const raise = (to: SafetyLevel) => {
    if (to === 'consult' || level === 'clear') level = to;
  };

  if (p.pregnancy?.stage === 'pregnant') {
    raise('consult');
    reasons.push('You’re pregnant: follow your doctor’s advice on exercise and weight gain.');
    noDeficit = true;
    limitIntensity = true;
  } else if (p.pregnancy?.stage === 'postpartum') {
    const early = p.pregnancy.since > addDays(today, -7 * POSTPARTUM_NO_DEFICIT_WEEKS);
    raise(early ? 'consult' : 'caution');
    reasons.push(early ? 'You gave birth recently: get your doctor’s OK before training.' : 'You’re in the months after giving birth.');
    limitIntensity = true;
    if (early) noDeficit = true;
    else maxDeficitKcal = Math.min(maxDeficitKcal, CAUTIOUS_MAX_DEFICIT_KCAL);
  }

  const conditions = p.conditions ?? [];
  if ((conditions.includes('diabetes') || conditions.includes('high_bp')) && !p.safety.diabetesOrBpMedication) {
    raise('caution');
    reasons.push('You mentioned diabetes or high blood pressure.');
    limitIntensity = true;
    maxDeficitKcal = Math.min(maxDeficitKcal, CAUTIOUS_MAX_DEFICIT_KCAL);
  }

  return { level, reasons, limitIntensity, noDeficit, maxDeficitKcal: noDeficit ? 0 : maxDeficitKcal };
}
