import type { ISODate } from './streaks';

/** One short lesson for people new to fitness: what to do, and why, in plain words. */
export interface DailyTip {
  key: string;
  topic: 'food' | 'training' | 'body' | 'habit';
  title: string;
  body: string;
}

/**
 * Beginner lessons shown one per day on Today, in a fixed order so everyone learns the basics
 * first. Plain words, Indian food, no jargon without an explanation.
 */
export const DAILY_TIPS: DailyTip[] = [
  {
    key: 'calories',
    topic: 'food',
    title: 'What is a calorie?',
    body: 'A calorie is the energy in food. Eat a little less than your body uses and you lose fat slowly. Your plan already does this maths for you.',
  },
  {
    key: 'protein',
    topic: 'food',
    title: 'Why protein matters',
    body: 'Protein keeps you full and protects your muscles while you lose fat. Dal, paneer, curd, eggs, chana and chicken are easy ways to get it.',
  },
  {
    key: 'plate',
    topic: 'food',
    title: 'The simple plate',
    body: 'Fill half your plate with sabzi or salad, a quarter with dal, paneer or chicken, and a quarter with roti or rice.',
  },
  {
    key: 'slow',
    topic: 'body',
    title: 'Slow is the fast way',
    body: 'Losing 0.5 kg a week is healthy. Faster than that usually comes back. Small steps every day beat big steps once a week.',
  },
  {
    key: 'reps',
    topic: 'training',
    title: 'Sets and reps, explained',
    body: '“2 × 12” means do the move 12 times, rest, then 12 times again. One round of 12 is a set; each single move is a rep.',
  },
  {
    key: 'form',
    topic: 'training',
    title: 'Form first, weight later',
    body: 'Doing a move slowly and correctly matters more than doing it heavy. Open any exercise to see how it should look.',
  },
  {
    key: 'water',
    topic: 'habit',
    title: 'Water before you snack',
    body: 'Thirst often feels like hunger. Drink a glass of water first, wait 10 minutes, then decide if you still want the snack.',
  },
  {
    key: 'sleep',
    topic: 'habit',
    title: 'Sleep is part of the plan',
    body: 'Less than 6 hours of sleep makes you hungrier the next day. Aim for 7–8 hours at the same time each night.',
  },
  {
    key: 'soreness',
    topic: 'training',
    title: 'Sore muscles are normal',
    body: 'Feeling stiff a day or two after a new workout is normal and goes away. Sharp pain is not: stop and rest if a move hurts.',
  },
  {
    key: 'weight-swings',
    topic: 'body',
    title: 'Your weight goes up and down',
    body: 'Weight can change 1–2 kg in a day from water and salt. Weigh once a week, same time, and look at the trend, not one number.',
  },
  {
    key: 'oil',
    topic: 'food',
    title: 'Watch the oil and ghee',
    body: 'One spoon of oil or ghee is about 120 calories. Cooking with a little less is the easiest change in an Indian kitchen.',
  },
  {
    key: 'rest-days',
    topic: 'training',
    title: 'Rest days build you up',
    body: 'Muscles get stronger while you rest, not while you train. On rest days a walk or light stretching is enough.',
  },
  {
    key: 'walk',
    topic: 'habit',
    title: 'Walk after meals',
    body: 'A 10–15 minute walk after lunch or dinner helps digestion and blood sugar. It also adds up to a lot of steps.',
  },
  {
    key: 'drinks',
    topic: 'food',
    title: 'Drinks count too',
    body: 'Sugary chai, cold drinks and juice add calories fast. Try less sugar in chai and swap cold drinks for nimbu pani or chaas.',
  },
  {
    key: 'consistency',
    topic: 'habit',
    title: 'Missed a day? Just continue',
    body: 'Everyone misses days. Don’t try to make up for it by eating less or training double. Just do today’s plan.',
  },
];

/** The lesson for a date: one per day, cycling through the list. */
export function tipForDate(date: ISODate): DailyTip {
  const [y, m, d] = date.split('-').map(Number);
  const day = Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
  return DAILY_TIPS[day % DAILY_TIPS.length];
}
