import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Banner, Button, ChoiceCard, Sheet, Stepper, space } from '@/design';
import { FASTING_RULES, fastingSafetyNote, isFastingDay } from '@/domain/fasting';
import { FASTING_MODES, type FastingMode, type Profile } from '@/domain/profile';
import { assessSafety } from '@/domain/safety';
import { addDays, toISODate } from '@/domain/streaks';
import { useAppStore } from '@/store/app-store';

const ICONS: Record<FastingMode, 'flame-outline' | 'moon-outline' | 'leaf-outline' | 'sparkles-outline'> = {
  navratri: 'flame-outline',
  ekadashi: 'leaf-outline',
  shravan_somvar: 'leaf-outline',
  karva_chauth: 'sparkles-outline',
  ramadan: 'moon-outline',
};

const formatDay = (date: string) => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
};

interface Props {
  visible: boolean;
  profile: Profile;
  onClose: () => void;
}

/** Switch vrat / roza mode on or off. Meals, calories and workouts follow the fast on those days. */
export function FastingSheet({ visible, profile, onClose }: Props) {
  const updateProfile = useAppStore((s) => s.updateProfile);
  const today = toISODate(new Date());
  const active = profile.fasting && profile.fasting.endDate >= today ? profile.fasting : undefined;

  const [mode, setMode] = useState<FastingMode>('navratri');
  const [startDate, setStartDate] = useState(today);
  const [days, setDays] = useState(FASTING_RULES.navratri.defaultDays);

  useEffect(() => {
    if (!visible) return;
    setMode(active?.mode ?? 'navratri');
    setStartDate(active?.startDate ?? today);
    setDays(FASTING_RULES[active?.mode ?? 'navratri'].defaultDays);
    // Reset only when the sheet opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const pick = (m: FastingMode) => {
    setMode(m);
    setDays(FASTING_RULES[m].defaultDays);
  };

  const safetyNote = fastingSafetyNote(assessSafety(profile.safety, profile.age), {
    diabetesOrBp: profile.safety.diabetesOrBpMedication,
    pregnant: profile.safety.pregnantOrPostpartum,
  });
  const endDate = addDays(startDate, days - 1);
  const todayPlanTouched = useAppStore((s) => (s.mealPlans[today] ?? []).some((i) => i.status !== 'pending'));
  const coversToday = isFastingDay({ mode, startDate, endDate }, today);

  const turnOn = () => {
    updateProfile({ fasting: { mode, startDate, endDate } });
    onClose();
  };
  const turnOff = () => {
    updateProfile({ fasting: undefined });
    onClose();
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Vrat & roza mode" subtitle="Meals, calories and workouts change to suit your fast. Switch it off any time.">
      {safetyNote ? <Banner tone="consult" title="Check with your doctor first">{safetyNote}</Banner> : null}
      {active ? (
        <Banner tone="info" title={`${FASTING_RULES[active.mode].label} is on`}>
          {`${formatDay(active.startDate)} – ${formatDay(active.endDate)}`}
        </Banner>
      ) : null}

      {FASTING_MODES.map((m) => (
        <ChoiceCard key={m} title={FASTING_RULES[m].label} description={FASTING_RULES[m].description} icon={ICONS[m]} selected={mode === m} onPress={() => pick(m)} />
      ))}

      <Stepper
        label="Starts"
        value={formatDay(startDate)}
        onDecrement={() => setStartDate((d) => (d > today ? addDays(d, -1) : d))}
        onIncrement={() => setStartDate((d) => (d < addDays(today, 60) ? addDays(d, 1) : d))}
      />
      <Stepper label="Days" value={`${days}`} onDecrement={() => setDays((d) => Math.max(1, d - 1))} onIncrement={() => setDays((d) => Math.min(40, d + 1))} />
      <AppText variant="caption" color="textMuted">
        Ends {formatDay(endDate)}. Customs differ by family and region — swap any food you don’t eat on your vrat.
      </AppText>
      {coversToday && todayPlanTouched ? (
        <AppText variant="caption" color="textMuted">
          You’ve already ticked food today, so today’s list stays as it is. The vrat plan starts with your next day.
        </AppText>
      ) : null}

      <View style={styles.actions}>
        <Button label={active ? 'Update' : 'Turn on'} icon="checkmark" onPress={turnOn} />
        {active ? <Button label="End fasting mode" variant="secondary" onPress={turnOff} /> : null}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  actions: { gap: space.sm, marginTop: space.sm },
});
