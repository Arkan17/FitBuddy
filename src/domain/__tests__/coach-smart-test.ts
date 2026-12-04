import { DEMO_PROFILE } from '@/data/mock';

import { answerCoachQuery, COMMON_PROMPTS_EN, matchIntent, type CoachContext } from '../coach';
import { editDistance, hasKeyword, isHinglish, normalize } from '../coach-text';

describe('coach text helpers', () => {
  it('normalises Hinglish spellings', () => {
    expect(normalize('Kese khau? Nhi pta!')).toBe('kaise khaun nahi pta');
  });

  it('tolerates one typo in longer words, but not look-alike words', () => {
    expect(hasKeyword(normalize('need motivatoin'), 'motivation')).toBe(true);
    expect(hasKeyword(normalize('eight glasses'), 'weight')).toBe(false);
    expect(editDistance('kitten', 'sitting')).toBe(3);
  });

  it('spots Hinglish without mistaking English', () => {
    expect(isHinglish(normalize('aaj kya khaun'))).toBe(true);
    expect(isHinglish(normalize('what should I eat for dinner'))).toBe(false);
  });
});

describe('intent matching', () => {
  it('answers every English starter question with a topic', () => {
    for (const p of COMMON_PROMPTS_EN) expect([p, matchIntent(p)]).toEqual([p, expect.any(String)]);
  });

  it.each([
    ['Aaj dinner mein kya khaun?', 'what_to_eat'],
    ['bhook lag rahi hai', 'what_to_eat'],
    ['Pet ki charbi kaise kam karun', 'belly_fat'],
    ['how to lose belly fat', 'belly_fat'],
    ['weight kam nahi ho raha 2 hafte se', 'plateau'],
    ['my weight is stuck', 'plateau'],
    ['subah weight badh gaya', 'scale_up'],
    ['aaj gym nahi gaya', 'missed_workout'],
    ['I missed 3 workouts', 'missed_workout'],
    ['time nahi hai aaj', 'no_time'],
    ['aaj ka workout kya hai', 'todays_workout'],
    ['should I take whey protein', 'supplements'],
    ['creatine lena chahiye?', 'supplements'],
    ['ordered pizza from zomato', 'outside_food'],
    ['bahar ka khana kha liya', 'outside_food'],
    ['meetha khane ka mann', 'sweets'],
    ['beer pi sakta hoon?', 'alcohol'],
    ['neend nahi aati', 'sleep'],
    ['no motivation today', 'motivation'],
    ['kitni calorie bachi hai', 'calories_left'],
    ['protin kaise badhaun', 'protein'],
    ['shaadi mein kya karun', 'festival'],
    ['3 din workout kar do', 'schedule'],
    ['namaste', 'greeting'],
    ['thank you', 'thanks'],
    ['how to lose weight fast', 'rice'],
  ])('%s → %s', (query, intent) => {
    expect(matchIntent(query)).toBe(intent);
  });

  it('does not treat breakfast as fasting, or blood sugar as a craving', () => {
    expect(matchIntent('what should I eat for breakfast')).toBe('what_to_eat');
    expect(matchIntent('blood sugar')).not.toBe('sweets');
  });
});

describe('answers use today’s data and the user’s language', () => {
  const ctx: CoachContext = {
    hour: 20,
    targets: { kcal: 1900, proteinG: 95 },
    eaten: { kcal: 1100, proteinG: 45 },
    pending: [{ meal: 'Dinner', foods: ['2 × Roti / chapati', '1 × Dal'] }],
    proteinIdeas: ['Dal (1 katori) +7 g', 'Roasted chana (1 handful) +6 g'],
    workout: { title: 'Full body A', recovery: false, doneToday: false, minutes: 30, exercises: ['Bodyweight Squat', 'Pushups', 'Plank'] },
    waterGlasses: 5,
    streakDays: 6,
    activeDaysThisWeek: 5,
    weightKgPerWeek: -0.1,
  };

  it('answers "what to eat" in Hinglish with the remaining plan', () => {
    const { message } = answerCoachQuery('aaj dinner mein kya khaun', DEMO_PROFILE, ctx);
    expect(message).toContain('Plan mein abhi baaki');
    expect(message).toContain('2 × Roti / chapati');
    expect(message).toContain('1100 / 1900 kcal');
  });

  it('answers in English when asked in English', () => {
    expect(answerCoachQuery('what should I eat now', DEMO_PROFILE, ctx).message).toContain('Still on your plan');
  });

  it('shows today’s protein gap and kitchen ideas', () => {
    const { message } = answerCoachQuery('how do I get more protein', DEMO_PROFILE, ctx);
    expect(message).toContain('50 g');
    expect(message).toContain('Dal (1 katori) +7 g');
  });

  it('uses the weight trend for plateaus and points to the check-in', () => {
    const { message } = answerCoachQuery('my weight is stuck', DEMO_PROFILE, ctx);
    expect(message).toContain('-0.1 kg/week');
    expect(message).toContain('weekly check-in');
  });

  it('builds a 10-minute workout from today’s exercises', () => {
    expect(answerCoachQuery('no time today', DEMO_PROFILE, ctx).message).toContain('Bodyweight Squat');
  });

  it('cheers with the real streak', () => {
    expect(answerCoachQuery('mann nahi kar raha', DEMO_PROFILE, ctx).message).toContain('6 din ka streak');
  });

  it('proposes any 2–6 day schedule', () => {
    // The demo plan is already 3 days, so asking for 3 changes nothing.
    expect(answerCoachQuery('3 din workout kar do', DEMO_PROFILE, ctx).proposal).toBeUndefined();
    expect(answerCoachQuery('4 din workout kar do', DEMO_PROFILE, ctx).proposal?.payload.daysPerWeek).toBe(4);
    expect(answerCoachQuery('make it 5 days a week', DEMO_PROFILE, ctx).proposal?.payload.daysPerWeek).toBe(5);
  });

  it('never talks calorie numbers to someone with an eating-disorder history', () => {
    const profile = { ...DEMO_PROFILE, safety: { ...DEMO_PROFILE.safety, eatingDisorderHistory: true } };
    expect(answerCoachQuery('how many calories left', profile, ctx).message).not.toMatch(/\d+ kcal/);
  });

  it('never recommends supplements', () => {
    expect(answerCoachQuery('should I take whey', DEMO_PROFILE, ctx).message).toContain('don’t need supplements');
  });

  it('works without any context', () => {
    expect(answerCoachQuery('aaj dinner mein kya khaun', DEMO_PROFILE).message.length).toBeGreaterThan(20);
  });
});
