import { challengeFor, challengeProgress, sharedStreak, weekStart, weeklyBoard, type Member } from '../challenges';

// 2026-10-24 is a Saturday; its week starts Monday 2026-10-19.
const TODAY = '2026-10-24';

const member = (id: string, workouts: string[], active: string[] = workouts, isMe = false): Member => ({
  id,
  name: id,
  isMe,
  workoutDates: workouts,
  activeDates: active,
});

describe('challenges', () => {
  it('weeks start on Monday', () => {
    expect(weekStart(TODAY)).toBe('2026-10-19');
    expect(weekStart('2026-10-19')).toBe('2026-10-19');
    expect(weekStart('2026-10-25')).toBe('2026-10-19');
  });

  it('ranks this week only, and ties share a rank', () => {
    const board = weeklyBoard(
      [
        member('me', ['2026-10-19', '2026-10-21'], undefined, true),
        member('asha', ['2026-10-20', '2026-10-22']),
        member('ravi', ['2026-10-12', '2026-10-13', '2026-10-14', '2026-10-20']),
      ],
      TODAY,
    );
    expect(board.map((r) => [r.id, r.workouts, r.rank])).toEqual([
      ['asha', 2, 1],
      ['me', 2, 1],
      ['ravi', 1, 3],
    ]);
  });

  it('counts a shared streak only on days both were active', () => {
    const mine = ['2026-10-21', '2026-10-22', '2026-10-23', '2026-10-24'];
    expect(sharedStreak(mine, ['2026-10-22', '2026-10-23', '2026-10-24'], TODAY)).toBe(3);
    expect(sharedStreak(mine, [], TODAY)).toBe(0);
  });

  it('rotates the challenge weekly and is the same all week', () => {
    expect(challengeFor('2026-10-19').key).toBe(challengeFor('2026-10-25').key);
    const keys = new Set(['2026-10-19', '2026-10-26', '2026-11-02'].map((d) => challengeFor(d).key));
    expect(keys.size).toBe(3);
  });

  it('adds up team progress, capping each person at the target', () => {
    // On Sunday every challenge (the weekend one included) can be finished.
    const days = ['2026-10-19', '2026-10-20', '2026-10-21', '2026-10-22', '2026-10-23', '2026-10-24', '2026-10-25'];
    const p = challengeProgress([member('me', days, days, true), member('asha', [], [])], '2026-10-25');
    expect(p.people[0].done).toBe(true);
    expect(p.people[1].value).toBe(0);
    expect(p.team).toBe(0.5);
    expect(p.complete).toBe(false);
  });
});
