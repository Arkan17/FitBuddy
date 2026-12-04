import { bundledCatalogData } from '@/catalog/bundled';
import { DEMO_PROFILE } from '@/data/mock';

import { answerCoachQuery } from '../coach';
import { findExercise, findFood } from '../coach-lookup';

const { foods, exercises } = bundledCatalogData;
const ctx = { foods, exercises };

describe('food look-up', () => {
  it.each([
    ['how much protein in paneer?', 'paneer'],
    ['paneer tikka calories', 'paneer_tikka'],
    ['1 roti kitni calorie', 'roti'],
    ['chapati mein kitna protein', 'roti'],
    ['protein in 2 eggs', 'boiled_egg'],
    ['anda kitna protein', 'boiled_egg'],
    ['samosa', 'samosa'],
    ['chawal kitni calorie', 'rice'],
  ])('%s → %s', (q, key) => {
    expect(findFood(q, foods)?.key).toBe(key);
  });

  it('answers with portion, calories and protein', () => {
    const res = answerCoachQuery('how much protein in paneer?', DEMO_PROFILE, ctx);
    expect(res.message).toContain('**Paneer');
    expect(res.message).toMatch(/\d+ kcal/);
    expect(res.message).toMatch(/g protein/);
    expect(res.message).not.toContain('≈');
  });

  it('leaves advice questions to the coach topics', () => {
    expect(answerCoachQuery('How do I get more protein at home?', DEMO_PROFILE, ctx).message.startsWith('**')).toBe(false);
    expect(answerCoachQuery('Is rice okay at night?', DEMO_PROFILE, ctx).message).toMatch(/rice/i);
    expect(answerCoachQuery('Is rice okay at night?', DEMO_PROFILE, ctx).message.startsWith('**Rice')).toBe(false);
  });
});

describe('exercise look-up', () => {
  it.each([
    ['how to do a squat', 'Bodyweight Squat'],
    ['squat kaise karte hain', 'Bodyweight Squat'],
    ['how do I do push ups', 'Pushups'],
    ['plank', 'Plank'],
    ['how to do mountain climbers', 'Mountain Climbers'],
  ])('%s → %s', (q, name) => {
    expect(findExercise(q, exercises)?.name).toBe(name);
  });

  it('answers with steps and plain muscle names', () => {
    const res = answerCoachQuery('how to do a squat', DEMO_PROFILE, ctx);
    expect(res.message).toContain('**Bodyweight Squat**');
    expect(res.message).toContain('\n1. ');
    expect(res.message).toContain('front of thighs');
  });

  it('still routes red flags to a doctor first', () => {
    expect(answerCoachQuery('chest pain during squat', DEMO_PROFILE, ctx).message).toContain('doctor');
  });
});

describe('did-you-mean', () => {
  it('offers three starter questions when it does not understand', () => {
    const res = answerCoachQuery('tell me something interesting about my cousin', DEMO_PROFILE, ctx);
    expect(res.message).toContain('didn’t quite get that');
    expect(res.suggestions).toHaveLength(3);
  });});
