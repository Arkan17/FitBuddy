import type { MealPlanItem } from '../meal-plan';
import { formatMinutes, mealMoment, mealWindows, overdueMeals } from '../meal-time';
import { adherence, programEndDate, programPhase, programProgress, PROGRAMS, PROGRAM_LIST } from '../program';
import { addDays } from '../streaks';

const at = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

const item = (slot: MealPlanItem['slot'], status: MealPlanItem['status'] = 'pending'): MealPlanItem => ({
  id: `${slot}-${status}-${Math.random()}`,
  date: '2026-10-13',
  slot,
  position: 0,
  foodKey: 'roti',
  unitKey: 'piece',
  quantity: 2,
  status,
  updatedAt: '2026-10-13T00:00:00.000Z',
});

describe('mealWindows', () => {
  const windows = mealWindows('06:30', '22:30');
  const bySlot = Object.fromEntries(windows.map((w) => [w.slot, w]));

  it('places meals at typical times for a 6:30 riser', () => {
    expect(formatMinutes(bySlot.breakfast.start)).toBe('7:00 am');
    expect(formatMinutes(bySlot.breakfast.end)).toBe('10:30 am');
    expect(formatMinutes(bySlot.lunch.start)).toBe('12:00 pm');
    expect(formatMinutes(bySlot.dinner.end)).toBe('9:30 pm');
  });

  it('keeps windows in order without overlaps', () => {
    for (let i = 1; i < windows.length; i++) expect(windows[i].start).toBeGreaterThanOrEqual(windows[i - 1].end);
  });

  it('handles late risers and bedtimes after midnight', () => {
    const late = mealWindows('09:30', '01:00');
    const breakfast = late.find((w) => w.slot === 'breakfast')!;
    const dinner = late.find((w) => w.slot === 'dinner')!;
    expect(breakfast.start).toBe(at('10:00'));
    expect(dinner.end).toBe(at('23:00'));
  });
});

describe('mealMoment', () => {
  const windows = mealWindows('06:30', '22:30');
  const all = ['breakfast', 'lunch', 'snack', 'dinner'] as const;

  it('knows it is lunch time at 1 pm', () => {
    const m = mealMoment(at('13:00'), windows, all);
    expect(m.kind).toBe('now');
    expect(m.kind !== 'done' && m.window.slot).toBe('lunch');
  });

  it('points to the next meal between meals', () => {
    const m = mealMoment(at('11:00'), windows, all);
    expect(m).toMatchObject({ kind: 'next', window: { slot: 'lunch' } });
  });

  it('skips meals that are not on the plan', () => {
    const m = mealMoment(at('17:00'), windows, ['breakfast', 'lunch', 'dinner']);
    expect(m).toMatchObject({ kind: 'next', window: { slot: 'dinner' } });
  });

  it('is done after the last meal', () => {
    expect(mealMoment(at('23:30'), windows, all).kind).toBe('done');
  });
});

describe('overdueMeals', () => {
  const windows = mealWindows('06:30', '22:30');

  it('flags meals whose time passed with nothing logged', () => {
    const items = [item('breakfast'), item('lunch')];
    expect(overdueMeals(at('11:00'), windows, items)).toEqual(['breakfast']);
    expect(overdueMeals(at('15:30'), windows, items)).toEqual(['breakfast', 'lunch']);
  });

  it('treats any eaten or skipped item as logged', () => {
    const items = [item('breakfast', 'eaten'), item('breakfast'), item('lunch', 'skipped')];
    expect(overdueMeals(at('16:00'), windows, items)).toEqual([]);
  });

  it('never flags a meal that is still in its window', () => {
    expect(overdueMeals(at('09:00'), windows, [item('breakfast')])).toEqual([]);
  });
});

describe('programs', () => {
  it('every program has a default length among its options', () => {
    for (const p of PROGRAM_LIST) expect(p.weekOptions).toContain(p.defaultWeeks);
  });

  it('maps goals to sensible calorie strategies', () => {
    expect(PROGRAMS.lose_belly.goal).toBe('fat_loss');
    expect(PROGRAMS.lose_belly.focusAreas).toEqual(['belly']);
    expect(PROGRAMS.build_muscle.goal).toBe('muscle_gain');
    expect(PROGRAMS.slim_face.goal).toBe('fat_loss');
  });

  const program = { key: 'lose_belly' as const, weeks: 4, startDate: '2026-10-01' };

  it('computes the end date inclusively', () => {
    expect(programEndDate(program)).toBe('2026-10-28');
  });

  it('tracks progress through the program', () => {
    expect(programProgress(program, '2026-10-01')).toMatchObject({ day: 1, week: 1, complete: false, daysLeft: 28 });
    expect(programProgress(program, '2026-10-15')).toMatchObject({ day: 15, week: 3, complete: false, daysLeft: 14 });
    expect(programProgress(program, '2026-10-28')).toMatchObject({ day: 28, week: 4, complete: false, daysLeft: 1 });
  });

  it('completes only after the final day is over', () => {
    const p = programProgress(program, '2026-10-29');
    expect(p.complete).toBe(true);
    expect(p.fraction).toBe(1);
    expect(programPhase(p)).toMatch(/complete/i);
  });

  it('measures adherence over program days only', () => {
    const active = ['2026-09-30', ...Array.from({ length: 14 }, (_, i) => addDays('2026-10-01', i))];
    expect(adherence(active, program, '2026-11-10')).toBeCloseTo(0.5);
  });
});
