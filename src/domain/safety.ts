import type { SafetyAnswers } from './profile';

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
