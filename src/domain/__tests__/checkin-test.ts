import { calculateTargets, MAX_SURPLUS_KCAL } from '../energy';
import { isCheckinDue, recommendAdjustment, weeklyWeightRate } from '../checkin';
import { NO_SAFETY_CONCERNS } from '../profile';

const person = {
  sex: 'male' as const,
  weightKg: 80,
  heightCm: 175,
  age: 30,
  activityLevel: 'light' as const,
  goal: 'fat_loss' as const,
  experience: 'beginner' as const,
  safety: NO_SAFETY_CONCERNS,
};

describe('calorie offset from check-ins', () => {
  it('adds a positive offset to the target', () => {
    const base = calculateTargets(person).calories.mid;
    expect(calculateTargets({ ...person, calorieOffsetKcal: 100 }).calories.mid).toBe(base + 100);
  });

  it('never deepens a fat-loss deficit past the 500 kcal safety cap', () => {
    const t = calculateTargets({ ...person, calorieOffsetKcal: -300 });
    expect(t.adjustmentKcal).toBeLessThanOrEqual(500);
  });

  it('never cuts calories for someone screened for no deficit', () => {
    const safety = { ...NO_SAFETY_CONCERNS, eatingDisorderHistory: true };
    const t = calculateTargets({ ...person, safety, calorieOffsetKcal: -300 });
    expect(t.adjustmentKcal).toBeLessThanOrEqual(0);
  });

  it('caps the surplus for muscle gain', () => {
    const t = calculateTargets({ ...person, goal: 'muscle_gain', calorieOffsetKcal: 300 });
    expect(-t.adjustmentKcal).toBeLessThanOrEqual(MAX_SURPLUS_KCAL);
  });
});

describe('weeklyWeightRate', () => {
  it('needs weigh-ins spread over at least 10 days', () => {
    expect(weeklyWeightRate([{ date: '2026-10-08', weightKg: 80 }, { date: '2026-10-12', weightKg: 79.5 }], '2026-10-12')).toBeNull();
  });

  it('fits a line through recent weigh-ins', () => {
    const logs = [
      { date: '2026-09-28', weightKg: 81 },
      { date: '2026-10-05', weightKg: 80.5 },
      { date: '2026-10-12', weightKg: 80 },
    ];
    expect(weeklyWeightRate(logs, '2026-10-12')?.kgPerWeek).toBeCloseTo(-0.5);
  });

  it('ignores weigh-ins older than four weeks', () => {
    const logs = [
      { date: '2026-08-01', weightKg: 90 },
      { date: '2026-09-28', weightKg: 80 },
      { date: '2026-10-12', weightKg: 80 },
    ];
    expect(weeklyWeightRate(logs, '2026-10-12')?.kgPerWeek).toBe(0);
  });
});

describe('recommendAdjustment', () => {
  const input = { goal: 'fat_loss' as const, weightKg: 80, energy: 'ok' as const, hunger: 'sometimes' as const, currentOffsetKcal: 0, noDeficit: false };

  it('changes nothing without a trend', () => {
    expect(recommendAdjustment({ ...input, kgPerWeek: null }).deltaKcal).toBe(0);
  });

  it('keeps an on-track plan', () => {
    expect(recommendAdjustment({ ...input, kgPerWeek: -0.5 }).deltaKcal).toBe(0);
  });

  it('trims 100 kcal when fat loss has stalled', () => {
    expect(recommendAdjustment({ ...input, kgPerWeek: 0 }).deltaKcal).toBe(-100);
  });

  it('adds food when losing too fast', () => {
    expect(recommendAdjustment({ ...input, kgPerWeek: -1.2 }).deltaKcal).toBe(150);
  });

  it('does not cut when stalled but tired and hungry', () => {
    expect(recommendAdjustment({ ...input, kgPerWeek: 0, energy: 'low', hunger: 'often' }).deltaKcal).toBe(0);
  });

  it('never cuts for someone screened for no deficit', () => {
    expect(recommendAdjustment({ ...input, kgPerWeek: 0, noDeficit: true }).deltaKcal).toBe(0);
  });

  it('stops at the total offset limit', () => {
    expect(recommendAdjustment({ ...input, kgPerWeek: 0, currentOffsetKcal: -250 }).deltaKcal).toBe(-50);
    expect(recommendAdjustment({ ...input, kgPerWeek: 0, currentOffsetKcal: -300 }).deltaKcal).toBe(0);
  });

  it('adds food when muscle gain has stalled', () => {
    expect(recommendAdjustment({ ...input, goal: 'muscle_gain', kgPerWeek: 0 }).deltaKcal).toBe(100);
  });
});

describe('isCheckinDue', () => {
  it('is due a week after the plan started, then weekly', () => {
    expect(isCheckinDue([], '2026-10-08', '2026-10-12')).toBe(false);
    expect(isCheckinDue([], '2026-10-05', '2026-10-12')).toBe(true);
    const c = { date: '2026-10-10', weightKg: 80, energy: 'ok' as const, hunger: 'rarely' as const, appliedDeltaKcal: 0 };
    expect(isCheckinDue([c], '2026-09-01', '2026-10-12')).toBe(false);
    expect(isCheckinDue([c], '2026-09-01', '2026-10-17')).toBe(true);
  });
});
