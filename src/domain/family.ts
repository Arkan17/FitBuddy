import { z } from 'zod';

import type { MealSlot } from '@/catalog/types';

import { ACTIVITY_MULTIPLIERS, bmrMifflinStJeor, calculateTargets, proteinTarget } from './energy';
import { isFoodAllowed, type FoodIndex } from './foods';
import { activeItems, type MealPlanItem } from './meal-plan';
import { findUnit } from './nutrition';
import { ACTIVITY_LEVELS, DIET_TYPES, NO_SAFETY_CONCERNS, SEXES, type SafetyAnswers } from './profile';

export const MEMBER_GOALS = ['maintain', 'fat_loss', 'muscle_gain'] as const;
export type MemberGoal = (typeof MEMBER_GOALS)[number];

export const MEMBER_GOAL_LABELS: Record<MemberGoal, string> = {
  maintain: 'Stay as is',
  fat_loss: 'Lose fat',
  muscle_gain: 'Build muscle',
};

export const RELATIONS = ['Mummy', 'Papa', 'Wife', 'Husband', 'Bhai', 'Behen', 'Dadi', 'Dada', 'Other'] as const;

export const FamilyMemberSchema = z.object({
  id: z.string(),
  name: z.string().trim().min(1, 'Add a name').max(30),
  relation: z.string().max(20).optional(),
  // Portions are based on adult energy needs; children need a paediatrician's guidance.
  age: z.number().int().min(18, 'Family portions are for adults (18+)').max(95),
  sex: z.enum(SEXES),
  heightCm: z.number().min(120).max(220),
  weightKg: z.number().min(30).max(250),
  activityLevel: z.enum(ACTIVITY_LEVELS),
  goal: z.enum(MEMBER_GOALS),
  dietType: z.enum(DIET_TYPES),
  health: z.object({
    heartCondition: z.boolean(),
    pregnantOrPostpartum: z.boolean(),
    diabetesOrBpMedication: z.boolean(),
  }),
});
export type FamilyMember = z.infer<typeof FamilyMemberSchema>;

export interface PersonTargets {
  kcal: number;
  proteinG: number;
}

const roundTo = (v: number, step: number) => Math.round(v / step) * step;

/** Daily needs for a family member, with the same safety caps as the main profile. */
export function memberTargets(m: FamilyMember): PersonTargets {
  const safety: SafetyAnswers = { ...NO_SAFETY_CONCERNS, ...m.health };
  if (m.goal === 'maintain') {
    const maintenance = bmrMifflinStJeor(m.sex, m.weightKg, m.heightCm, m.age) * ACTIVITY_MULTIPLIERS[m.activityLevel];
    return { kcal: roundTo(maintenance, 50), proteinG: proteinTarget('recomposition', m.weightKg, m.heightCm).low };
  }
  const t = calculateTargets({ ...m, goal: m.goal, experience: 'beginner', safety });
  return { kcal: t.calories.mid, proteinG: t.protein.mid };
}

export interface PortionShare {
  personId: string;
  name: string;
  /** Null when this food doesn't fit the person's diet. */
  quantity: number | null;
}

export interface CookRow {
  slot: MealSlot;
  foodKey: string;
  unitKey: string;
  unitLabel: string;
  shares: PortionShare[];
  /** Everyone's portions added up: what to cook. */
  total: number;
}

const roundHalf = (n: number) => Math.round(n * 2) / 2;

interface CookInput {
  /** Today's plan for the app user; family portions are scaled from it. */
  items: MealPlanItem[];
  me: PersonTargets & { name: string; dietType: FamilyMember['dietType'] };
  members: FamilyMember[];
  foods: FoodIndex;
}

/**
 * One pot, different plates. Grains and extras scale with each person's calories,
 * protein dishes with their protein needs, and sabzi stays a full portion for everyone.
 */
export function familyCookingPlan({ items, me, members, foods }: CookInput): CookRow[] {
  const people = [
    { id: 'me', name: me.name, targets: me as PersonTargets, dietType: me.dietType },
    ...members.map((m) => ({ id: m.id, name: m.name, targets: memberTargets(m), dietType: m.dietType })),
  ];

  const rows: CookRow[] = [];
  for (const item of activeItems(items)) {
    const food = foods[item.foodKey];
    if (!food) continue;
    const shares: PortionShare[] = people.map((p) => {
      if (p.id === 'me') return { personId: p.id, name: p.name, quantity: item.quantity };
      if (!isFoodAllowed(food, p.dietType)) return { personId: p.id, name: p.name, quantity: null };
      const ratio = food.role === 'protein' ? p.targets.proteinG / me.proteinG : p.targets.kcal / me.kcal;
      const scaled = food.role === 'veg' ? Math.max(1, item.quantity) : item.quantity * ratio;
      return { personId: p.id, name: p.name, quantity: Math.max(0.5, roundHalf(scaled)) };
    });

    // The same food twice in a slot (e.g. a substitute) becomes one row.
    const existing = rows.find((r) => r.slot === item.slot && r.foodKey === item.foodKey && r.unitKey === item.unitKey);
    if (existing) {
      existing.shares = existing.shares.map((s, i) => ({
        ...s,
        quantity: s.quantity === null && shares[i].quantity === null ? null : (s.quantity ?? 0) + (shares[i].quantity ?? 0),
      }));
      existing.total = existing.shares.reduce((a, s) => a + (s.quantity ?? 0), 0);
      continue;
    }
    rows.push({
      slot: item.slot,
      foodKey: item.foodKey,
      unitKey: item.unitKey,
      unitLabel: findUnit(food, item.unitKey).label,
      shares,
      total: shares.reduce((a, s) => a + (s.quantity ?? 0), 0),
    });
  }
  return rows;
}
