import { addDays, computeStreak, type ISODate } from './streaks';
import { weekdayOf } from './workouts';

/**
 * Buddy challenges, shared streaks and the weekly board. Built only from what buddies already
 * share (which days were active, which had a workout), so nothing new leaves anyone's phone.
 */

export interface Member {
  id: string;
  name: string;
  isMe: boolean;
  activeDates: ISODate[];
  workoutDates: ISODate[];
}

/** Monday of the week containing `date`. */
export const weekStart = (date: ISODate) => addDays(date, -((weekdayOf(date) + 6) % 7));

const inWeek = (dates: ISODate[], today: ISODate) => {
  const from = weekStart(today);
  return new Set(dates.filter((d) => d >= from && d <= today)).size;
};

export interface BoardRow {
  id: string;
  name: string;
  isMe: boolean;
  workouts: number;
  activeDays: number;
  rank: number;
}

/** This week's workouts and active days per person; ties share a rank. */
export function weeklyBoard(members: Member[], today: ISODate): BoardRow[] {
  const rows = members
    .map((m) => ({ id: m.id, name: m.name, isMe: m.isMe, workouts: inWeek(m.workoutDates, today), activeDays: inWeek(m.activeDates, today), rank: 0 }))
    .sort((a, b) => b.workouts - a.workouts || b.activeDays - a.activeDays || a.name.localeCompare(b.name));
  rows.forEach((r, i) => {
    const prev = rows[i - 1];
    r.rank = prev && prev.workouts === r.workouts && prev.activeDays === r.activeDays ? prev.rank : i + 1;
  });
  return rows;
}

/** Days in a row you and a buddy were both active, with the usual one grace day a week. */
export function sharedStreak(mine: ISODate[], theirs: ISODate[], today: ISODate): number {
  const them = new Set(theirs);
  return computeStreak(
    mine.filter((d) => them.has(d)),
    today,
  ).days;
}

export interface Challenge {
  key: 'workouts' | 'active_days' | 'weekend';
  title: string;
  description: string;
  /** Per person. */
  target: number;
  metric: (m: Member, today: ISODate) => number;
}

const CHALLENGES: Challenge[] = [
  {
    key: 'workouts',
    title: 'Three for three',
    description: 'Everyone gets 3 workouts in this week.',
    target: 3,
    metric: (m, today) => inWeek(m.workoutDates, today),
  },
  {
    key: 'active_days',
    title: 'Five good days',
    description: 'Everyone has 5 active days: a workout, a logged meal or a habit ticked.',
    target: 5,
    metric: (m, today) => inWeek(m.activeDates, today),
  },
  {
    key: 'weekend',
    title: 'Don’t skip the weekend',
    description: 'Everyone stays active on Saturday and Sunday.',
    target: 2,
    metric: (m, today) => {
      const sat = addDays(weekStart(today), 5);
      return [sat, addDays(sat, 1)].filter((d) => d <= today && m.activeDates.includes(d)).length;
    },
  },
];

/** A different team challenge each week, the same for every buddy group. */
export function challengeFor(today: ISODate): Challenge {
  const weekNumber = Math.floor(Date.parse(`${weekStart(today)}T00:00:00Z`) / (7 * 86_400_000));
  return CHALLENGES[weekNumber % CHALLENGES.length];
}

export interface ChallengeProgress {
  challenge: Challenge;
  people: { id: string; name: string; isMe: boolean; value: number; done: boolean }[];
  /** 0–1 across everyone; each person counts up to the target. */
  team: number;
  complete: boolean;
}

export function challengeProgress(members: Member[], today: ISODate): ChallengeProgress {
  const challenge = challengeFor(today);
  const people = members.map((m) => {
    const value = Math.min(challenge.target, challenge.metric(m, today));
    return { id: m.id, name: m.name, isMe: m.isMe, value, done: value >= challenge.target };
  });
  const team = people.length ? people.reduce((s, p) => s + p.value, 0) / (people.length * challenge.target) : 0;
  return { challenge, people, team, complete: people.length > 0 && people.every((p) => p.done) };
}
