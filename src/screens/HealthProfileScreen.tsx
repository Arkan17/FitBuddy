import { useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';

import {
  AppText,
  Banner,
  Button,
  Chip,
  Screen,
  Stepper,
  Tile,
  TileHead,
  space,
  useColors,
} from '@/design';
import {
  CONDITION_LABELS,
  HEALTH_CONDITIONS,
  type CycleSettings,
  type HealthCondition,
  type PregnancySettings,
  type Profile,
} from '@/domain/profile';
import { addDays, toISODate } from '@/domain/streaks';
import {
  CONDITION_TIPS,
  cycleStatus,
  phaseAdvice,
  pregnancyNote,
} from '@/domain/womens-health';
import { dayLabel } from '@/features/common/DayPicker';
import type { RootScreenProps } from '@/navigation/types';
import { useAppStore } from '@/store/app-store';

export function HealthProfileScreen(props: RootScreenProps<'HealthProfile'>) {
  const profile = useAppStore(s => s.profile);
  if (!profile) return null;
  return <HealthProfile {...props} profile={profile} />;
}

const longDate = (d: string) =>
  new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

/** Conditions, cycle tracking and pregnancy / postpartum mode. All optional. */
function HealthProfile({
  navigation,
  profile,
}: RootScreenProps<'HealthProfile'> & { profile: Profile }) {
  const c = useColors();
  const updateProfile = useAppStore(s => s.updateProfile);
  const today = toISODate(new Date());

  const [conditions, setConditions] = useState<HealthCondition[]>(
    profile.conditions ?? [],
  );

  const [cycleOn, setCycleOn] = useState(!!profile.cycle);
  const [cycle, setCycle] = useState<CycleSettings>(
    profile.cycle ?? {
      lastPeriodStart: addDays(today, -7),
      cycleLength: 28,
      periodLength: 5,
    },
  );
  const daysAgo = Math.round(
    (Date.parse(today) - Date.parse(cycle.lastPeriodStart)) / 86_400_000,
  );

  const [stage, setStage] = useState<PregnancySettings['stage'] | 'none'>(
    profile.pregnancy?.stage ?? 'none',
  );
  // Pregnant: weeks until the due date. Postpartum: weeks since birth.
  const initialWeeks = profile.pregnancy
    ? Math.max(
        0,
        Math.round(
          Math.abs(Date.parse(profile.pregnancy.since) - Date.parse(today)) /
            (7 * 86_400_000),
        ),
      )
    : 20;
  const [weeks, setWeeks] = useState(initialWeeks);
  const pregnancy: PregnancySettings | undefined =
    stage === 'none'
      ? undefined
      : {
          stage,
          since: addDays(today, stage === 'pregnant' ? weeks * 7 : -weeks * 7),
        };

  const toggleCondition = (k: HealthCondition) =>
    setConditions(p => (p.includes(k) ? p.filter(x => x !== k) : [...p, k]));
  const showCycle = profile.sex !== 'male' && stage !== 'pregnant';
  const status = cycleOn && showCycle ? cycleStatus(cycle, today) : null;

  const save = () => {
    updateProfile({
      conditions: conditions.length ? conditions : undefined,
      cycle: cycleOn && showCycle ? cycle : undefined,
      pregnancy,
    });
    navigation.goBack();
  };

  return (
    <Screen edgeTop={false}>
      <AppText variant="small" color="textMuted">
        Optional. This shapes food tips, how hard workouts push and your calorie
        target. It stays private to your account.
      </AppText>

      <Tile>
        <TileHead icon="medkit" label="Ongoing conditions" color="primary" />
        <View style={styles.chips}>
          {HEALTH_CONDITIONS.map(k => (
            <Chip
              key={k}
              label={CONDITION_LABELS[k]}
              selected={conditions.includes(k)}
              onPress={() => toggleCondition(k)}
            />
          ))}
        </View>
        {conditions.map(k => (
          <AppText key={k} variant="caption" color="textMuted">
            • {CONDITION_TIPS[k][0]}
          </AppText>
        ))}
      </Tile>

      {profile.sex !== 'male' ? (
        <Tile>
          <TileHead
            icon="flower"
            label="Pregnancy & after birth"
            color="primary"
          />
          <View style={styles.chips}>
            <Chip
              role="radio"
              label="Not now"
              selected={stage === 'none'}
              onPress={() => setStage('none')}
            />
            <Chip
              role="radio"
              label="Pregnant"
              selected={stage === 'pregnant'}
              onPress={() => setStage('pregnant')}
            />
            <Chip
              role="radio"
              label="Gave birth"
              selected={stage === 'postpartum'}
              onPress={() => setStage('postpartum')}
            />
          </View>
          {pregnancy ? (
            <>
              <Stepper
                label={
                  stage === 'pregnant'
                    ? `Due in ${weeks} weeks · ${longDate(pregnancy.since)}`
                    : `${weeks} weeks ago · ${longDate(pregnancy.since)}`
                }
                value={`${weeks}`}
                onDecrement={() => setWeeks(w => Math.max(0, w - 1))}
                onIncrement={() =>
                  setWeeks(w =>
                    Math.min(stage === 'pregnant' ? 40 : 104, w + 1),
                  )
                }
              />
              <Banner tone="caution" title="Your doctor knows best">
                {pregnancyNote(pregnancy, today)}
              </Banner>
            </>
          ) : null}
        </Tile>
      ) : null}

      {showCycle ? (
        <Tile>
          <View style={styles.switchRow}>
            <View style={styles.flex}>
              <TileHead icon="water" label="Period tracking" color="primary" />
            </View>
            <Switch
              accessibilityLabel="Period tracking"
              value={cycleOn}
              onValueChange={setCycleOn}
              trackColor={{ true: c.primary, false: c.border }}
            />
          </View>
          {cycleOn ? (
            <>
              <Stepper
                label={`Last period started ${dayLabel(
                  cycle.lastPeriodStart,
                  today,
                ).toLowerCase()} · ${longDate(cycle.lastPeriodStart)}`}
                value={`${daysAgo}d`}
                onDecrement={() =>
                  setCycle(x => ({
                    ...x,
                    lastPeriodStart:
                      daysAgo > 0
                        ? addDays(x.lastPeriodStart, 1)
                        : x.lastPeriodStart,
                  }))
                }
                onIncrement={() =>
                  setCycle(x => ({
                    ...x,
                    lastPeriodStart:
                      daysAgo < 60
                        ? addDays(x.lastPeriodStart, -1)
                        : x.lastPeriodStart,
                  }))
                }
              />
              <Stepper
                label="Cycle length (days)"
                value={`${cycle.cycleLength}`}
                onDecrement={() =>
                  setCycle(x => ({
                    ...x,
                    cycleLength: Math.max(21, x.cycleLength - 1),
                  }))
                }
                onIncrement={() =>
                  setCycle(x => ({
                    ...x,
                    cycleLength: Math.min(45, x.cycleLength + 1),
                  }))
                }
              />
              <Stepper
                label="Period length (days)"
                value={`${cycle.periodLength}`}
                onDecrement={() =>
                  setCycle(x => ({
                    ...x,
                    periodLength: Math.max(2, x.periodLength - 1),
                  }))
                }
                onIncrement={() =>
                  setCycle(x => ({
                    ...x,
                    periodLength: Math.min(10, x.periodLength + 1),
                  }))
                }
              />
              {status ? (
                <AppText variant="small" color="textMuted">
                  Today: {phaseAdvice(status).title}. Next period around{' '}
                  {longDate(status.nextPeriod)}.
                </AppText>
              ) : null}
              <AppText variant="caption" color="textMuted">
                FitBuddy uses this to explain water-weight changes and suggest
                lighter days. It is not a contraception or fertility tool.
              </AppText>
            </>
          ) : null}
        </Tile>
      ) : null}

      <Button label="Save" icon="checkmark" onPress={save} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
});
