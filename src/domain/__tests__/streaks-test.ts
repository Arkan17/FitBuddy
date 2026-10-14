import { addDays, computeStreak, lastSevenDays } from '../streaks';

const today = '2026-10-12';
const daysBack = (...n: number[]) => n.map((d) => addDays(today, -d));

describe('addDays', () => {
  it('crosses month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
});

describe('computeStreak', () => {
  it('counts consecutive active days including today', () => {
    expect(computeStreak(daysBack(0, 1, 2), today).days).toBe(3);
  });

  it('does not break just because today is not done yet', () => {
    expect(computeStreak(daysBack(1, 2, 3), today).days).toBe(3);
  });

  it('bridges a single missed day with a grace day', () => {
    const r = computeStreak(daysBack(0, 1, 3, 4), today);
    expect(r.days).toBe(4);
    expect(r.graceDaysUsed).toBe(1);
  });

  it('stops at a two-day gap', () => {
    expect(computeStreak(daysBack(0, 1, 4, 5), today).days).toBe(2);
  });

  it('is zero for a new user', () => {
    expect(computeStreak([], today)).toEqual({ days: 0, graceDaysUsed: 0 });
  });

  it('allows strict mode with no grace days', () => {
    expect(computeStreak(daysBack(0, 1, 3, 4), today, 0).days).toBe(2);
  });
});

describe('lastSevenDays', () => {
  it('returns 7 entries ending today', () => {
    const w = lastSevenDays(daysBack(0, 6), today);
    expect(w).toHaveLength(7);
    expect(w[6]).toEqual({ date: today, active: true });
    expect(w[0].active).toBe(true);
    expect(w.filter((d) => d.active)).toHaveLength(2);
  });
});
