import { bmrMifflinStJeor, calculateTargets, CALORIE_FLOORS, proteinTarget } from '../energy';
import { NO_SAFETY_CONCERNS, type Profile } from '../profile';

const base: Pick<Profile, 'sex' | 'weightKg' | 'heightCm' | 'age' | 'activityLevel' | 'goal' | 'experience' | 'safety'> = {
  sex: 'male',
  weightKg: 80,
  heightCm: 175,
  age: 30,
  activityLevel: 'light',
  goal: 'fat_loss',
  experience: 'beginner',
  safety: NO_SAFETY_CONCERNS,
};

describe('bmrMifflinStJeor', () => {
  it('matches the published formula', () => {
    expect(bmrMifflinStJeor('male', 80, 175, 30)).toBeCloseTo(1748.75);
    expect(bmrMifflinStJeor('female', 60, 160, 30)).toBeCloseTo(1289);
  });

  it('uses the midpoint constant when sex is unspecified', () => {
    const m = bmrMifflinStJeor('male', 70, 170, 40);
    const f = bmrMifflinStJeor('female', 70, 170, 40);
    expect(bmrMifflinStJeor('unspecified', 70, 170, 40)).toBeCloseTo((m + f) / 2, 0);
  });
});

describe('calculateTargets', () => {
  it('never exceeds a 500 kcal deficit for fat loss', () => {
    const t = calculateTargets({ ...base, weightKg: 120, activityLevel: 'active' });
    expect(t.adjustmentKcal).toBeLessThanOrEqual(500);
    expect(t.maintenance - t.calories.mid).toBeLessThanOrEqual(550); // rounding tolerance
  });

  it('never goes below the calorie floor or BMR', () => {
    const t = calculateTargets({ ...base, sex: 'female', weightKg: 55, heightCm: 158, age: 35, activityLevel: 'sedentary' });
    expect(t.calories.mid).toBeGreaterThanOrEqual(CALORIE_FLOORS.female - 25);
    expect(t.calories.mid).toBeGreaterThanOrEqual(t.bmr - 25);
    expect(t.adjustedForSafety).toBe(true);
  });

  it('suggests no deficit when maintenance is already below the floor', () => {
    const t = calculateTargets({ ...base, sex: 'female', weightKg: 45, heightCm: 150, age: 60, activityLevel: 'sedentary' });
    expect(t.maintenance).toBeLessThan(CALORIE_FLOORS.female);
    expect(t.adjustmentKcal).toBe(0);
    expect(t.calories.mid).toBe(t.maintenance);
  });

  it('removes the deficit entirely for eating-disorder history', () => {
    const t = calculateTargets({ ...base, safety: { ...NO_SAFETY_CONCERNS, eatingDisorderHistory: true } });
    expect(t.adjustmentKcal).toBe(0);
    expect(t.calories.mid).toBe(t.maintenance);
    expect(t.notes.join(' ')).toMatch(/doctor or dietitian/);
  });

  it('keeps the deficit gentler when caution flags are present', () => {
    const t = calculateTargets({
      ...base,
      weightKg: 110,
      activityLevel: 'active',
      safety: { ...NO_SAFETY_CONCERNS, diabetesOrBpMedication: true },
    });
    expect(t.adjustmentKcal).toBeLessThanOrEqual(300);
  });

  it('adds a modest, capped surplus for muscle gain', () => {
    const t = calculateTargets({ ...base, goal: 'muscle_gain' });
    expect(t.adjustmentKcal).toBeLessThan(0);
    expect(t.adjustmentKcal).toBeGreaterThanOrEqual(-300);
  });

  it('returns a range, not a single exact number', () => {
    const t = calculateTargets(base);
    expect(t.calories.low).toBeLessThan(t.calories.mid);
    expect(t.calories.high).toBeGreaterThan(t.calories.mid);
  });
});

describe('proteinTarget', () => {
  it('scales with body weight for typical BMI', () => {
    expect(proteinTarget('fat_loss', 60, 170).mid).toBe(85); // 60 × 1.4 = 84 → 85
  });

  it('uses a capped reference weight at higher BMI', () => {
    const heavy = proteinTarget('fat_loss', 140, 170);
    const reference = 27 * 1.7 * 1.7; // ≈78 kg
    expect(heavy.mid).toBeLessThanOrEqual(Math.round((reference * 1.4) / 5) * 5);
  });
});
