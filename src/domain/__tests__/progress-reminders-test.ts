import { FOODS } from '@/catalog/__fixtures__/catalog';
import type { MealPlanItem } from '@/domain/meal-plan';
import { inWindow, intakeHistory, movingAverage } from '@/domain/progress';
import { planReminders, waterTimes } from '@/domain/reminders';

describe('weight trend', () => {
  const logs = [
    { date: '2026-09-01', value: 84 },
    { date: '2026-10-01', value: 82 },
    { date: '2026-10-08', value: 81 },
    { date: '2026-10-15', value: 80.5 },
  ];

  it('keeps only the window, oldest first', () => {
    expect(inWindow([...logs].reverse(), '2026-10-15', 30).map((e) => e.date)).toEqual(['2026-10-01', '2026-10-08', '2026-10-15']);
    expect(inWindow(logs, '2026-10-15', null)).toHaveLength(4);
  });

  it('averages each entry with the previous 14 days', () => {
    expect(movingAverage(logs).map((e) => e.value)).toEqual([84, 82, 81.5, 80.8]);
  });
});

describe('intake history', () => {
  const item = (status: MealPlanItem['status']): MealPlanItem =>
    ({ id: 'x', slot: 'lunch', foodKey: 'dal', unitKey: 'katori', quantity: 4, status }) as MealPlanItem;
  const targets = { protein: { low: 20, mid: 25, high: 30 }, calories: { low: 400, mid: 450, high: 500 } };

  it('marks days with nothing eaten as unlogged and checks targets', () => {
    const days = intakeHistory({ '2026-10-14': [item('eaten')], '2026-10-15': [item('pending')] }, FOODS, targets, '2026-10-15', 3);
    expect(days.map((d) => d.date)).toEqual(['2026-10-13', '2026-10-14', '2026-10-15']);
    expect(days[0].proteinG).toBeNull();
    expect(days[2].proteinG).toBeNull();
    expect(days[1]).toMatchObject({ proteinG: 26, kcal: 480, proteinHit: true, kcalInRange: true });
  });
});

describe('reminders', () => {
  const profile = {
    wakeTime: '07:00',
    sleepTime: '23:00',
    reminders: { workout: false, meals: true, sleep: true, weighIn: true, water: true },
  };
  const now = new Date(2026, 9, 21, 12, 30); // Wednesday

  it('spaces water every 2 hours from an hour after waking until an hour before bed', () => {
    const today = waterTimes(profile, now, 0).filter((d) => d.getDate() === 21);
    expect(today.map((d) => d.getHours())).toEqual([14, 16, 18, 20, 22]);
  });

  it('drops the rest of today’s water once the goal is met', () => {
    expect(waterTimes(profile, now, 8).every((d) => d.getDate() === 22)).toBe(true);
  });

  it('plans meal, wind-down and Sunday weigh-in nudges in the future', () => {
    const specs = planReminders(profile, now, 0);
    const byId = Object.fromEntries(specs.map((s) => [s.id, s]));
    expect(byId['meal-breakfast'].at.getDate()).toBe(22);
    expect(byId.sleep.at).toEqual(new Date(2026, 9, 21, 22, 30));
    expect(byId['weigh-in'].at).toEqual(new Date(2026, 9, 25, 7, 15));
    expect(specs.every((s) => s.at.getTime() > now.getTime())).toBe(true);
  });

  it('plans nothing when every nudge is off', () => {
    expect(planReminders({ ...profile, reminders: { workout: true, meals: false, sleep: false, weighIn: false } }, now, 0)).toEqual([]);
  });
});

describe('voice cues', () => {
  const { cueRestOver, formCue, spokenTarget } = require('@/domain/voice-cues') as typeof import('@/domain/voice-cues');
  const squat = { id: 'sq', name: 'Bodyweight Squat', category: 'strength', force: 'push', primaryMuscles: ['quadriceps'] } as never;
  const item = { exerciseId: 'sq', sets: 3, target: '8–12', restSec: 60 };

  it('reads targets the way people say them', () => {
    expect(spokenTarget('8–12')).toBe('8 to 12');
    expect(spokenTarget('30 s')).toBe('30 seconds');
  });

  it('picks a form cue that fits the movement', () => {
    expect(formCue(squat)).toMatch(/knees/i);
    expect(formCue({ category: 'stretching', force: null, primaryMuscles: [] })).toMatch(/no bouncing/i);
  });

  it('announces the next set, or the next exercise with its form cue', () => {
    expect(cueRestOver(squat, item, 2)).toBe('Rest complete! Set 2 of 3, 8 to 12.');
    expect(cueRestOver(squat, item, 1)).toBe('Rest complete! Next exercise: Bodyweight Squat. Set 1 of 3, 8 to 12. Chest up, knees in line with your toes.');
  });
});

describe('adaptive reminders', () => {
  const { selfLoggedDays } = require('@/domain/reminders') as typeof import('@/domain/reminders');
  const profile = {
    wakeTime: '07:00',
    sleepTime: '23:00',
    reminders: { workout: false, meals: true, sleep: false, weighIn: false, water: false },
  };
  const morning = new Date(2026, 9, 21, 6, 0);

  it('drops today’s reminder for a meal already logged, but keeps the daily one', () => {
    const ids = planReminders(profile, morning, 0, { loggedToday: ['breakfast'] }).map((s) => s.id);
    expect(ids).not.toContain('meal-breakfast-today');
    expect(ids).toContain('meal-breakfast');
    expect(ids).toContain('meal-lunch-today');
  });

  it('stops reminding about a meal the user logs on their own most days', () => {
    const ids = planReminders(profile, morning, 0, { selfLoggedDays: { lunch: 5, dinner: 4 } }).map((s) => s.id);
    expect(ids.some((id) => id.startsWith('meal-lunch'))).toBe(false);
    expect(ids).toContain('meal-dinner');
  });

  it('counts days a meal was logged before its reminder', () => {
    const item = (date: string, time: string) => ({
      id: date, date, slot: 'breakfast' as const, position: 0, foodKey: 'poha', unitKey: 'plate', quantity: 1, status: 'eaten' as const,
      updatedAt: new Date(`${date}T${time}:00`).toISOString(),
    });
    const plans = { '2026-10-20': [item('2026-10-20', '07:45')], '2026-10-19': [item('2026-10-19', '13:00')] };
    expect(selfLoggedDays(plans, profile, '2026-10-21').breakfast).toBe(1);
  });

  it('sends one welcome-back note after a few quiet days', () => {
    expect(planReminders(profile, morning, 0, { lastActive: '2026-10-17' }).map((s) => s.id)).toContain('welcome-back');
    expect(planReminders(profile, morning, 0, { lastActive: '2026-10-20' }).map((s) => s.id)).not.toContain('welcome-back');
  });
});
