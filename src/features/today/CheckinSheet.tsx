import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Banner, Button, Card, Chip, Field, Sheet, space } from '@/design';
import {
  ENERGY_LEVELS,
  HUNGER_LEVELS,
  recommendAdjustment,
  weeklyWeightRate,
  type CheckinRecommendation,
  type EnergyLevel,
  type HungerLevel,
} from '@/domain/checkin';
import { calculateTargets } from '@/domain/energy';
import type { Profile } from '@/domain/profile';
import { assessProfileSafety } from '@/domain/safety';
import { toISODate } from '@/domain/streaks';
import { cycleStatus, waterWeightLikely } from '@/domain/womens-health';
import { useAppStore } from '@/store/app-store';

const ENERGY_LABELS: Record<EnergyLevel, string> = { low: 'Low 😴', ok: 'Okay 🙂', good: 'Great ⚡' };
const HUNGER_LABELS: Record<HungerLevel, string> = { often: 'Often hungry', sometimes: 'Sometimes', rarely: 'Rarely' };

interface Props {
  visible: boolean;
  profile: Profile;
  onClose: () => void;
}

/** Weekly check-in: weigh in, say how the week felt, and accept (or skip) one small calorie change. */
export function CheckinSheet({ visible, profile, onClose }: Props) {
  const logWeight = useAppStore((s) => s.logWeight);
  const submitCheckin = useAppStore((s) => s.submitCheckin);
  const updateProfile = useAppStore((s) => s.updateProfile);
  const latest = useAppStore((s) => s.weightLogs.at(-1)?.weightKg ?? s.profile?.weightKg);

  const [weight, setWeight] = useState('');
  const [energy, setEnergy] = useState<EnergyLevel>('ok');
  const [hunger, setHunger] = useState<HungerLevel>('sometimes');
  const [error, setError] = useState<string>();
  const [result, setResult] = useState<{ rec: CheckinRecommendation; weightKg: number; rate: string | null } | null>(null);

  useEffect(() => {
    if (!visible) return;
    setWeight(latest ? String(latest) : '');
    setResult(null);
    setError(undefined);
    // Only reset when the sheet opens, not on every weight change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const today = toISODate(new Date());
  const currentOffset = profile.calorieOffsetKcal ?? 0;
  const currentTarget = calculateTargets(profile).calories.mid;

  const review = () => {
    const w = Number.parseFloat(weight.replace(',', '.'));
    if (!Number.isFinite(w) || w < 30 || w > 250) {
      setError('Enter your weight in kg (30–250)');
      return;
    }
    const weightKg = Math.round(w * 10) / 10;
    logWeight(today, weightKg);
    const trend = weeklyWeightRate(useAppStore.getState().weightLogs, today);
    const rec = recommendAdjustment({
      goal: profile.goal,
      weightKg,
      kgPerWeek: trend?.kgPerWeek ?? null,
      energy,
      hunger,
      currentOffsetKcal: currentOffset,
      noDeficit: assessProfileSafety(profile).noDeficit,
    });
    const rate = trend ? `${trend.kgPerWeek > 0 ? '+' : ''}${trend.kgPerWeek} kg/week over ${trend.spanDays} days (${trend.points} weigh-ins)` : null;
    setResult({ rec, weightKg, rate });
  };

  const finish = (apply: boolean) => {
    if (!result) return;
    const delta = apply ? result.rec.deltaKcal : 0;
    submitCheckin({ date: today, weightKg: result.weightKg, energy, hunger, appliedDeltaKcal: delta });
    if (delta) updateProfile({ calorieOffsetKcal: currentOffset + delta });
    onClose();
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Weekly check-in" subtitle="Two minutes once a week keeps your plan matched to how your body is actually responding.">
      {!result ? (
        <>
          <Field label="Today’s weight" value={weight} onChangeText={setWeight} unit="kg" numeric error={error} helper="Best before breakfast, after the toilet." />
          <AppText variant="bodyStrong">Energy this week</AppText>
          <View style={styles.chips}>
            {ENERGY_LEVELS.map((e) => (
              <Chip key={e} role="radio" label={ENERGY_LABELS[e]} selected={energy === e} onPress={() => setEnergy(e)} />
            ))}
          </View>
          <AppText variant="bodyStrong">Hunger between meals</AppText>
          <View style={styles.chips}>
            {HUNGER_LEVELS.map((h) => (
              <Chip key={h} role="radio" label={HUNGER_LABELS[h]} selected={hunger === h} onPress={() => setHunger(h)} />
            ))}
          </View>
          <Button label="See my recommendation" icon="analytics-outline" onPress={review} />
        </>
      ) : (
        <>
          <Card tone={result.rec.deltaKcal ? 'accentSoft' : 'primarySoft'}>
            <AppText variant="heading">{result.rec.headline}</AppText>
            {result.rate ? (
              <AppText variant="caption" color="textMuted">
                Trend: {result.rate}
              </AppText>
            ) : null}
            <AppText variant="body" style={styles.mtSm}>
              {result.rec.detail}
            </AppText>
          </Card>
          {profile.cycle && !profile.pregnancy && waterWeightLikely(cycleStatus(profile.cycle, today)) ? (
            <Banner tone="info" title="Your cycle may be adding water weight">
              Around your period the scale often reads 0.5–2 kg higher. If this week looks off, keep your plan and check the trend next week.
            </Banner>
          ) : null}
          {result.rec.deltaKcal ? (
            <>
              <AppText variant="small" color="textMuted" align="center">
                Daily target: {currentTarget} → about {currentTarget + result.rec.deltaKcal} kcal
              </AppText>
              <Button
                label={`Apply ${result.rec.deltaKcal > 0 ? '+' : ''}${result.rec.deltaKcal} kcal`}
                icon="checkmark"
                onPress={() => finish(true)}
              />
              <Button label="Keep my current plan" variant="secondary" onPress={() => finish(false)} />
            </>
          ) : (
            <Button label="Done" icon="checkmark" onPress={() => finish(false)} />
          )}
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginBottom: space.sm },
  mtSm: { marginTop: space.sm },
});
