import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { create } from 'zustand';

import { useCatalog } from '@/catalog/catalog-store';
import { AppText, Button, Screen, radius, space, useColors } from '@/design';
import { toISODate } from '@/domain/streaks';
import { generateWeeklyPlan, getTodayWorkout } from '@/domain/workouts';
import type { RootScreenProps } from '@/navigation/types';
import { SNOOZE_MINUTES, snoozeAlarm, stopRinging } from '@/services/alarm';
import { useAppStore } from '@/store/app-store';

/** Id of the alarm notification that opened this screen, so it can be silenced. */
export const useActiveAlarm = create<{ id: string | null }>(() => ({
  id: null,
}));

export function AlarmScreen({ navigation }: RootScreenProps<'Alarm'>) {
  const c = useColors();
  const catalog = useCatalog();
  const profile = useAppStore(s => s.profile);
  const workoutLog = useAppStore(s => s.workoutLog);
  const alarmId = useActiveAlarm(s => s.id);

  const session = useMemo(() => {
    if (!profile) return null;
    return getTodayWorkout(
      generateWeeklyPlan(profile, catalog),
      toISODate(new Date()),
      workoutLog,
    ).session;
  }, [profile, catalog, workoutLog]);

  const finish = async (then: () => void) => {
    await stopRinging(alarmId ?? undefined);
    useActiveAlarm.setState({ id: null });
    then();
  };

  return (
    <Screen
      scroll={false}
      footer={
        <View style={styles.actions}>
          <Button
            label="Start workout"
            icon="play"
            onPress={() =>
              finish(() => {
                if (session)
                  navigation.replace('WorkoutSession', {
                    sessionId: session.id,
                  });
                else navigation.replace('Tabs', { screen: 'Train' });
              })
            }
          />
          <Button
            label={`Snooze ${SNOOZE_MINUTES} min`}
            variant="secondary"
            onPress={() =>
              finish(async () => {
                await snoozeAlarm();
                navigation.goBack();
              })
            }
          />
          <Button
            label="Not today"
            variant="ghost"
            onPress={() => finish(() => navigation.goBack())}
          />
        </View>
      }
    >
      <View style={[styles.hero, { backgroundColor: c.hero }]}>
        <View style={[styles.icon, { backgroundColor: c.accent }]}>
          <Ionicons name="alarm" size={40} color={c.hero} />
        </View>
        <AppText variant="display" color="onHero" align="center">
          Workout time
        </AppText>
        {session ? (
          <AppText variant="body" color="onHeroMuted" align="center">
            {session.title} · about {session.estMinutes} minutes ·{' '}
            {session.exercises.length} exercises
          </AppText>
        ) : null}
        <AppText variant="small" color="onHeroMuted" align="center">
          Even 10 minutes counts. Start small.
        </AppText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: {
    minHeight: 420,
    borderRadius: radius.xl,
    padding: space.xl,
    gap: space.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.md,
  },
  actions: { gap: space.sm },
});
