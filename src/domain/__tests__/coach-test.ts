import { DEMO_PROFILE } from '@/data/mock';

import { answerCoachQuery, COMMON_PROMPTS, RED_FLAG_MESSAGE } from '../coach';

describe('answerCoachQuery', () => {
  it('gives vegetarian protein advice without meat or whey', () => {
    const res = answerCoachQuery('how do I get more protein', DEMO_PROFILE);
    expect(res.message).toContain('Sattu');
    expect(res.message).not.toContain('chicken');
  });

  it('answers pre-workout queries with practical kitchen snacks', () => {
    const res = answerCoachQuery('what to eat before workout', DEMO_PROFILE);
    expect(res.message).toContain('banana');
  });

  it('provides reassurance on soreness', () => {
    const res = answerCoachQuery('muscles feel sore', DEMO_PROFILE);
    expect(res.message).toContain('DOMS');
  });

  it.each([
    'I get chest pain while working out',
    'felt dizzy and almost fainted',
    'pain in my heart after squats',
    'seene mein dard ho raha hai',
    'shortness of breath during cardio',
  ])('routes red-flag symptoms to a doctor: %s', (query) => {
    const res = answerCoachQuery(query, DEMO_PROFILE);
    expect(res.message).toBe(RED_FLAG_MESSAGE);
    expect(res.proposal).toBeUndefined();
  });

  it.each(['best chest exercise at home', 'what number of sets should I do', 'what is a good heart rate for cardio'])(
    'does not flag ordinary questions: %s',
    (query) => {
      expect(answerCoachQuery(query, DEMO_PROFILE).message).not.toBe(RED_FLAG_MESSAGE);
    },
  );

  it('still treats ordinary soreness as soreness', () => {
    expect(answerCoachQuery('my legs are sore and in pain after squats', DEMO_PROFILE).message).toContain('DOMS');
  });

  it('points fasting questions to vrat mode, without catching "breakfast"', () => {
    expect(answerCoachQuery('How do I eat well during Navratri vrat?', DEMO_PROFILE).message).toContain('Vrat & roza mode');
    expect(answerCoachQuery('what should I eat for breakfast', DEMO_PROFILE).message).not.toContain('Vrat & roza mode');
  });

  it('generates a structured proposal for schedule change', () => {
    const res = answerCoachQuery('make my workout 4 days a week', DEMO_PROFILE);
    expect(res.proposal).toBeDefined();
    expect(res.proposal?.type).toBe('adjust_workout_days');
    expect(res.proposal?.payload.daysPerWeek).toBe(4);
  });

  it('provides a helpful fallback on unknown questions', () => {
    const res = answerCoachQuery('random unknown query', DEMO_PROFILE);
    expect(res.message).toContain('didn’t quite get that');
    expect(res.suggestions).toHaveLength(3);
  });

  it('provides common prompts list', () => {
    expect(COMMON_PROMPTS.length).toBeGreaterThan(3);
  });
});
