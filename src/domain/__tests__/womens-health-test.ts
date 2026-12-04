import { NO_SAFETY_CONCERNS } from '../profile';
import { assessProfileSafety } from '../safety';
import { calculateTargets } from '../energy';
import { cycleStatus, lowGiSwaps, phaseAdvice, pregnancyWeeks, waterWeightLikely } from '../womens-health';

const cycle = { lastPeriodStart: '2026-10-01', cycleLength: 28, periodLength: 5 };

describe('cycleStatus', () => {
  it('finds the phase from the last period', () => {
    expect(cycleStatus(cycle, '2026-10-01')).toMatchObject({ day: 1, phase: 'period', nextPeriod: '2026-10-29' });
    expect(cycleStatus(cycle, '2026-10-08')?.phase).toBe('follicular');
    expect(cycleStatus(cycle, '2026-10-14')?.phase).toBe('ovulation'); // day 14
    expect(cycleStatus(cycle, '2026-10-25')).toMatchObject({ phase: 'luteal', daysToNextPeriod: 4 });
  });

  it('rolls over into the next cycle', () => {
    expect(cycleStatus(cycle, '2026-10-29')).toMatchObject({ day: 1, phase: 'period' });
  });

  it('knows nothing before the logged start', () => {
    expect(cycleStatus(cycle, '2026-09-30')).toBeNull();
  });

  it('flags likely water weight just before and during a period', () => {
    expect(waterWeightLikely(cycleStatus(cycle, '2026-10-25'))).toBe(true);
    expect(waterWeightLikely(cycleStatus(cycle, '2026-10-02'))).toBe(true);
    expect(waterWeightLikely(cycleStatus(cycle, '2026-10-10'))).toBe(false);
  });

  it('suggests an easier option only on the first period days', () => {
    expect(phaseAdvice(cycleStatus(cycle, '2026-10-02')!).goEasyOk).toBe(true);
    expect(phaseAdvice(cycleStatus(cycle, '2026-10-04')!).goEasyOk).toBe(false);
  });
});

describe('pregnancy and postpartum safety', () => {
  const base = { safety: NO_SAFETY_CONCERNS, age: 30 };
  const today = '2026-10-24';

  it('never gives a deficit while pregnant', () => {
    const s = assessProfileSafety({ ...base, pregnancy: { stage: 'pregnant', since: '2027-02-01' } }, today);
    expect(s).toMatchObject({ level: 'consult', noDeficit: true, limitIntensity: true, maxDeficitKcal: 0 });
  });

  it('allows a gentle deficit only after 12 weeks postpartum', () => {
    const early = assessProfileSafety({ ...base, pregnancy: { stage: 'postpartum', since: '2026-09-01' } }, today);
    expect(early.noDeficit).toBe(true);
    const later = assessProfileSafety({ ...base, pregnancy: { stage: 'postpartum', since: '2026-05-01' } }, today);
    expect(later).toMatchObject({ level: 'caution', noDeficit: false, maxDeficitKcal: 300, limitIntensity: true });
  });

  it('feeds into the calorie target', () => {
    const p = {
      sex: 'female' as const,
      weightKg: 70,
      heightCm: 160,
      age: 30,
      activityLevel: 'light' as const,
      goal: 'fat_loss' as const,
      experience: 'beginner' as const,
      safety: NO_SAFETY_CONCERNS,
    };
    const pregnant = calculateTargets({ ...p, pregnancy: { stage: 'pregnant', since: '2099-01-01' } });
    expect(pregnant.adjustmentKcal).toBeLessThanOrEqual(0);
  });

  it('counts weeks', () => {
    expect(pregnancyWeeks({ stage: 'pregnant', since: '2026-12-19' }, today)).toBe(32);
    expect(pregnancyWeeks({ stage: 'postpartum', since: '2026-10-03' }, today)).toBe(3);
  });

  it('treats diabetes or high BP as caution', () => {
    const s = assessProfileSafety({ ...base, conditions: ['high_bp'] }, today);
    expect(s).toMatchObject({ level: 'caution', limitIntensity: true, maxDeficitKcal: 300 });
    expect(assessProfileSafety({ ...base, conditions: ['thyroid'] }, today).level).toBe('clear');
  });
});

describe('lowGiSwaps', () => {
  it('suggests swaps for diabetes and PCOS only, once per food', () => {
    const all = () => true;
    expect(lowGiSwaps(['diabetes'], ['rice', 'rice', 'dal', 'paratha'], all)).toEqual([
      { from: 'rice', to: 'khichdi' },
      { from: 'paratha', to: 'roti' },
    ]);
    expect(lowGiSwaps(['thyroid'], ['rice'], all)).toEqual([]);
    expect(lowGiSwaps(['pcos'], ['rice'], (k) => k !== 'khichdi')).toEqual([]);
  });
});
