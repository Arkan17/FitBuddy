import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Vibration, View } from 'react-native';

import { useCatalog } from '@/catalog/catalog-store';
import {
  AppText,
  Button,
  Card,
  ProgressBar,
  Screen,
  Sheet,
  Stepper,
  radius,
  space,
  useColors,
} from '@/design';
import type { Profile } from '@/domain/profile';
import {
  cueExerciseStart,
  cueFinished,
  cueGetReady,
  cueRest,
  cueRestOver,
} from '@/domain/voice-cues';
import {
  isPersonalBest,
  isWeighted,
  parseTarget,
  suggestNextSets,
  weightStepFor,
  type SetLog,
} from '@/domain/progression';
import {
  CUSTOM_SESSION_PREFIX,
  customSession,
  moveToEnd,
  swapOptions,
  type WorkoutSession,
} from '@/domain/workouts';
import { ExerciseImage } from '@/features/train/ExerciseImage';
import { useTodayWorkout } from '@/features/train/use-today-workout';
import type { RootScreenProps } from '@/navigation/types';
import { say, stopSpeaking } from '@/services/voice';
import { useAppStore } from '@/store/app-store';

export function WorkoutSessionScreen(props: RootScreenProps<'WorkoutSession'>) {
  const profile = useAppStore(s => s.profile);
  if (!profile) {
    return (
      <Screen>
        <AppText variant="title">Session not found</AppText>
        <Button label="Go back" onPress={() => props.navigation.goBack()} />
      </Screen>
    );
  }
  return <WorkoutPlayer {...props} profile={profile} />;
}

function WorkoutPlayer({
  navigation,
  route,
  profile,
}: RootScreenProps<'WorkoutSession'> & { profile: Profile }) {
  const c = useColors();
  const catalog = useCatalog();
  const logWorkout = useAppStore(s => s.logWorkout);
  const logExerciseSets = useAppStore(s => s.logExerciseSets);
  const exerciseLogs = useAppStore(s => s.exerciseLogs);
  const voiceCues = useAppStore(s => s.voiceCues);
  const setVoiceCues = useAppStore(s => s.setVoiceCues);
  const updateProfile = useAppStore(s => s.updateProfile);
  const { plan, workout, today } = useTodayWorkout(profile);

  // Today's session already carries comeback and vrat adjustments; other sessions come from the plan
  // or the user's own workouts.
  const { sessionId } = route.params;
  const custom = sessionId.startsWith(CUSTOM_SESSION_PREFIX)
    ? profile.customWorkouts?.find(
        w => `${CUSTOM_SESSION_PREFIX}${w.id}` === sessionId,
      )
    : undefined;
  const customPlan = useMemo(
    () =>
      custom ? customSession(custom, profile, catalog.exercises) : undefined,
    [custom, profile, catalog.exercises],
  );
  const session: WorkoutSession | undefined =
    customPlan ??
    (workout.session.id === sessionId
      ? workout.session
      : plan.sessions.find(s => s.id === sessionId) ?? plan.sessions[0]);

  const [sessionExercises, setSessionExercises] = useState(
    session?.exercises ?? [],
  );
  // Load a session's exercises once. Saving a swap re-plans, but the player keeps today's order and swaps.
  const loadedId = useRef(session?.id);
  useEffect(() => {
    if (!session || loadedId.current === session.id) return;
    loadedId.current = session.id;
    setSessionExercises(session.exercises);
  }, [session]);

  const [exerciseIndex, setExerciseIndex] = useState(0);
  /** Sets done this session, per exercise. */
  const [setLogs, setSetLogs] = useState<Record<string, SetLog[]>>({});
  const [restSecondsRemaining, setRestSecondsRemaining] = useState<
    number | null
  >(null);
  const [showSwapSheet, setShowSwapSheet] = useState(false);

  // Rest timer interval effect with audio/vibration countdown beeps
  useEffect(() => {
    if (restSecondsRemaining === null || restSecondsRemaining <= 0) return;
    const interval = setInterval(() => {
      setRestSecondsRemaining(prev => {
        if (prev === null || prev <= 1) {
          // Final set-ready buzz
          Vibration.vibrate([0, 200, 100, 200]);
          return null;
        }
        // Short beep tick on 3, 2, 1
        if (prev <= 4) {
          Vibration.vibrate(50);
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [restSecondsRemaining]);

  const currentItem = sessionExercises[exerciseIndex];
  const ex = currentItem
    ? catalog.exercisesById[currentItem.exerciseId]
    : undefined;
  const totalExercises = sessionExercises.length;
  const currentSetsDone = setLogs[currentItem?.exerciseId ?? '']?.length ?? 0;
  const isFinished = exerciseIndex >= totalExercises;

  // Voice coach: the latest values, read by the effects below without re-running them.
  const voice = useRef({ on: voiceCues, ex, currentItem, currentSetsDone });
  voice.current = { on: voiceCues, ex, currentItem, currentSetsDone };
  const speak = (text: string) => voice.current.on && say(text);

  // Announce the first exercise, and stop talking when leaving the screen.
  useEffect(() => {
    const { on, ex: first, currentItem: item } = voice.current;
    if (on && first && item) say(cueExerciseStart(first, item));
    return stopSpeaking;
  }, []);

  // "Get ready" with 3 seconds left; when rest ends (or is skipped), what comes next.
  const wasResting = useRef(false);
  useEffect(() => {
    const v = voice.current;
    if (restSecondsRemaining === 3 && v.on) say(cueGetReady);
    if (
      restSecondsRemaining === null &&
      wasResting.current &&
      v.on &&
      v.ex &&
      v.currentItem
    ) {
      say(cueRestOver(v.ex, v.currentItem, v.currentSetsDone + 1));
    }
    wasResting.current = restSecondsRemaining !== null;
  }, [restSecondsRemaining]);

  // What to aim for, from this exercise's history (today excluded).
  const history = useMemo(
    () =>
      currentItem
        ? exerciseLogs.filter(
            l => l.exerciseId === currentItem.exerciseId && l.date < today,
          )
        : [],
    [exerciseLogs, currentItem, today],
  );
  const suggestion = useMemo(
    () =>
      currentItem && ex
        ? suggestNextSets({
            planned: currentItem,
            history,
            equipment: ex.equipment,
            limitIntensity: plan.lowImpact,
          })
        : null,
    [currentItem, ex, history, plan.lowImpact],
  );
  const timed = currentItem
    ? parseTarget(currentItem.target).kind === 'time'
    : false;
  const weighted = ex ? isWeighted(ex.equipment) : false;
  const [entry, setEntry] = useState<{ count: number; weightKg: number }>({
    count: 0,
    weightKg: 0,
  });
  // Pre-fill the entry with the suggestion each time the exercise changes.
  useEffect(() => {
    if (!suggestion) return;
    setEntry({
      count: (timed ? suggestion.seconds : suggestion.reps) ?? 10,
      weightKg: suggestion.weightKg ?? 0,
    });
  }, [suggestion, timed]);
  const countStep = timed ? (entry.count >= 120 ? 60 : 5) : 1;
  const weightStep = ex ? weightStepFor(ex.equipment) : 1;

  // Alternatives that fit the user's equipment, level and safety limits.
  const alternatives = useMemo(
    () => (ex ? swapOptions(ex, profile, catalog.exercises) : []),
    [ex, profile, catalog.exercises],
  );

  if (!session) {
    return (
      <Screen>
        <AppText variant="title">Session not found</AppText>
        <Button label="Go back" onPress={() => navigation.goBack()} />
      </Screen>
    );
  }

  const handleSwap = (newExId: string) => {
    const fromId = currentItem?.exerciseId;
    setSessionExercises(prev =>
      prev.map((item, idx) =>
        idx === exerciseIndex ? { ...item, exerciseId: newExId } : item,
      ),
    );
    setShowSwapSheet(false);
    // Plan sessions can remember the swap; a custom workout is edited in its own screen.
    if (!fromId || custom) return;
    const name = catalog.exercisesById[newExId]?.name ?? 'this one';
    Alert.alert(
      'Use it from now on?',
      `Put ${name} in your plan instead, every time?`,
      [
        { text: 'Just today', style: 'cancel' },
        {
          text: 'Always',
          onPress: () => {
            // Point anything that was swapped *to* the old exercise straight at the new one.
            const swaps = Object.fromEntries(
              Object.entries(profile.exerciseSwaps ?? {}).map(([k, v]) => [
                k,
                v === fromId ? newExId : v,
              ]),
            );
            const original =
              Object.entries(swaps).find(([, v]) => v === newExId)?.[0] ??
              fromId;
            updateProfile({ exerciseSwaps: { ...swaps, [original]: newExId } });
          },
        },
      ],
    );
  };

  const handleDoLater = () => {
    setRestSecondsRemaining(null);
    setSessionExercises(prev => moveToEnd(prev, exerciseIndex));
  };

  const handleCompleteSet = () => {
    if (!currentItem) return;
    const set: SetLog = timed
      ? { seconds: entry.count }
      : { reps: entry.count };
    if (weighted && entry.weightKg > 0) set.weightKg = entry.weightKg;
    const nextLogs = {
      ...setLogs,
      [currentItem.exerciseId]: [
        ...(setLogs[currentItem.exerciseId] ?? []),
        set,
      ],
    };
    setSetLogs(nextLogs);
    const nextDone = nextLogs[currentItem.exerciseId].length;

    if (nextDone >= currentItem.sets) {
      // Completed all sets for current exercise
      if (exerciseIndex + 1 < totalExercises) {
        setExerciseIndex(i => i + 1);
        setRestSecondsRemaining(currentItem.restSec ?? 45);
        speak(cueRest(currentItem.restSec ?? 45));
      } else {
        // Workout complete!
        speak(cueFinished);
        handleFinishWorkout(nextLogs);
      }
    } else {
      // Rest between sets of same exercise
      setRestSecondsRemaining(currentItem.restSec ?? 45);
      speak(cueRest(currentItem.restSec ?? 45));
    }
  };

  /** Saves every exercise's sets so the next session can build on them. Returns new personal bests. */
  const saveSets = (logs: Record<string, SetLog[]>) => {
    const bests: string[] = [];
    for (const [exerciseId, sets] of Object.entries(logs)) {
      if (!sets.length) continue;
      const past = exerciseLogs.filter(
        l => l.exerciseId === exerciseId && l.date < today,
      );
      if (isPersonalBest(sets, past))
        bests.push(catalog.exercisesById[exerciseId]?.name ?? exerciseId);
      logExerciseSets({ date: today, exerciseId, sets });
    }
    return bests;
  };

  const handleFinishWorkout = (logs: Record<string, SetLog[]>) => {
    const bests = saveSets(logs);
    logWorkout({ date: today, sessionId: session.id, status: 'done' });
    const pbLine = bests.length
      ? `\n\n🏆 New personal best: ${bests.join(', ')}`
      : '';
    Alert.alert(
      'Workout Completed! 🎉',
      `Great job finishing ${session.title}! Keep up the consistency.${pbLine}`,
      [
        {
          text: 'Awesome',
          onPress: () => navigation.replace('Tabs', { screen: 'Train' }),
        },
      ],
    );
  };

  const handleQuit = () => {
    Alert.alert(
      'Leave Workout?',
      'Sets you finished are saved, but today won’t be marked as complete.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Leave',
          style: 'destructive',
          onPress: () => {
            saveSets(setLogs);
            navigation.goBack();
          },
        },
      ],
    );
  };

  if (!currentItem || !ex || isFinished) {
    return (
      <Screen>
        <View style={styles.centerHero}>
          <View style={[styles.bigIcon, { backgroundColor: c.primarySoft }]}>
            <Ionicons name="checkmark-circle" size={56} color={c.primary} />
          </View>
          <AppText variant="title" align="center">
            You crushed it!
          </AppText>
          <AppText variant="body" color="textMuted" align="center">
            {session.title} is marked as done for today.
          </AppText>
          <Button
            label="Done"
            onPress={() => navigation.replace('Tabs', { screen: 'Train' })}
          />
        </View>
      </Screen>
    );
  }

  const progress =
    (exerciseIndex + currentSetsDone / currentItem.sets) / totalExercises;

  return (
    <Screen
      footer={
        <View style={styles.footer}>
          {restSecondsRemaining !== null ? (
            <View style={[styles.restBar, { backgroundColor: c.accentSoft }]}>
              <View style={styles.restInfo}>
                <Ionicons name="timer-outline" size={24} color={c.accent} />
                <View>
                  <AppText variant="caption" color="accent">
                    REST TIMER
                  </AppText>
                  <AppText variant="title">
                    {restSecondsRemaining}s{' '}
                    {restSecondsRemaining <= 3 ? '⚡ GET READY!' : ''}
                  </AppText>
                </View>
              </View>
              <View style={styles.restControls}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setRestSecondsRemaining(s => (s ?? 0) + 15)}
                  style={[styles.smallBtn, { backgroundColor: c.surfaceAlt }]}
                >
                  <AppText variant="caption">+15s</AppText>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setRestSecondsRemaining(null)}
                  style={[styles.smallBtn, { backgroundColor: c.accent }]}
                >
                  <AppText variant="caption" color="onHero">
                    Skip
                  </AppText>
                </Pressable>
              </View>
            </View>
          ) : (
            <Button
              label={
                currentSetsDone + 1 >= currentItem.sets &&
                exerciseIndex + 1 >= totalExercises
                  ? 'Finish Workout'
                  : `Complete Set ${currentSetsDone + 1} of ${currentItem.sets}`
              }
              icon="checkmark"
              onPress={handleCompleteSet}
            />
          )}
        </View>
      }
    >
      {/* Top Header */}
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Leave workout"
          onPress={handleQuit}
          hitSlop={12}
        >
          <Ionicons name="close" size={26} color={c.text} />
        </Pressable>
        <View style={styles.flex}>
          <AppText variant="caption" color="textMuted">
            Exercise {exerciseIndex + 1} of {totalExercises}
          </AppText>
          <ProgressBar value={progress} />
        </View>
        <Pressable
          accessibilityRole="switch"
          accessibilityLabel="Voice coach"
          accessibilityState={{ checked: voiceCues }}
          onPress={() => {
            if (voiceCues) stopSpeaking();
            setVoiceCues(!voiceCues);
          }}
          hitSlop={12}
          style={[
            styles.infoBtn,
            { backgroundColor: voiceCues ? c.primarySoft : c.surfaceAlt },
          ]}
        >
          <Ionicons
            name={voiceCues ? 'volume-high' : 'volume-mute'}
            size={18}
            color={voiceCues ? c.primary : c.textMuted}
          />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Exercise instructions"
          onPress={() => navigation.navigate('Exercise', { exerciseId: ex.id })}
          hitSlop={12}
          style={[styles.infoBtn, { backgroundColor: c.surfaceAlt }]}
        >
          <Ionicons name="information" size={18} color={c.text} />
        </Pressable>
      </View>

      {/* Exercise Visual */}
      <ExerciseImage exercise={ex} animate style={styles.image} />

      {/* Exercise Details Card */}
      <Card>
        <View style={styles.exHeader}>
          <View style={styles.flex}>
            <AppText variant="title">{ex.name}</AppText>
            <AppText variant="body" color="textMuted">
              Target:{' '}
              <AppText variant="bodyStrong">{currentItem.target}</AppText>
            </AppText>
          </View>
          <Button
            label="Swap"
            variant="secondary"
            compact
            icon="swap-horizontal"
            onPress={() => setShowSwapSheet(true)}
          />
        </View>

        {suggestion ? (
          <View style={[styles.coachBox, { backgroundColor: c.primarySoft }]}>
            {suggestion.lastSummary ? (
              <AppText variant="caption" color="textMuted">
                Last time: {suggestion.lastSummary}
              </AppText>
            ) : null}
            <AppText variant="small" color="primary">
              {suggestion.note}
            </AppText>
          </View>
        ) : null}

        <Stepper
          label={timed ? 'Seconds this set' : 'Reps this set'}
          value={`${entry.count}`}
          onDecrement={() =>
            setEntry(e => ({
              ...e,
              count: Math.max(timed ? 5 : 1, e.count - countStep),
            }))
          }
          onIncrement={() =>
            setEntry(e => ({
              ...e,
              count: Math.min(timed ? 3600 : 100, e.count + countStep),
            }))
          }
        />
        {weighted ? (
          <Stepper
            label="Weight"
            value={entry.weightKg ? `${entry.weightKg} kg` : 'Bodyweight'}
            onDecrement={() =>
              setEntry(e => ({
                ...e,
                weightKg: Math.max(
                  0,
                  Math.round((e.weightKg - weightStep) * 10) / 10,
                ),
              }))
            }
            onIncrement={() =>
              setEntry(e => ({
                ...e,
                weightKg: Math.min(
                  300,
                  Math.round((e.weightKg + weightStep) * 10) / 10,
                ),
              }))
            }
          />
        ) : null}

        <View style={styles.setsRow}>
          {Array.from({ length: currentItem.sets }).map((_, idx) => {
            const isDone = idx < currentSetsDone;
            const isCurrent = idx === currentSetsDone;
            return (
              <View
                key={idx}
                style={[
                  styles.setDot,
                  {
                    backgroundColor: isDone
                      ? c.primary
                      : isCurrent
                      ? c.accentSoft
                      : c.surfaceAlt,
                  },
                  isCurrent && [
                    styles.setDotCurrent,
                    { borderColor: c.accent },
                  ],
                ]}
              >
                <AppText
                  variant="caption"
                  color={
                    isDone ? 'onPrimary' : isCurrent ? 'accent' : 'textMuted'
                  }
                >
                  {isDone
                    ? setLogs[currentItem.exerciseId]?.[idx]?.reps ??
                      setLogs[currentItem.exerciseId]?.[idx]?.seconds ??
                      idx + 1
                    : idx + 1}
                </AppText>
              </View>
            );
          })}
        </View>
      </Card>

      {/* Navigation Controls */}
      <View style={styles.navRow}>
        <Button
          label="Previous"
          variant="secondary"
          compact
          disabled={exerciseIndex === 0}
          onPress={() => {
            setRestSecondsRemaining(null);
            setExerciseIndex(i => Math.max(0, i - 1));
          }}
        />
        <Button
          label="Do later"
          variant="ghost"
          compact
          icon="arrow-down"
          disabled={exerciseIndex + 1 >= totalExercises || currentSetsDone > 0}
          onPress={handleDoLater}
        />
        <Button
          label="Skip Exercise"
          variant="ghost"
          compact
          disabled={exerciseIndex + 1 >= totalExercises}
          onPress={() => {
            setRestSecondsRemaining(null);
            setExerciseIndex(i => Math.min(totalExercises - 1, i + 1));
          }}
        />
      </View>

      {/* Swap Exercise Sheet */}
      <Sheet
        visible={showSwapSheet}
        onClose={() => setShowSwapSheet(false)}
        title="Swap Exercise"
        subtitle={`Same muscles (${ex.primaryMuscles.join(
          ', ',
        )}), with equipment you have.`}
      >
        {alternatives.map(alt => (
          <Pressable
            key={alt.id}
            accessibilityRole="button"
            onPress={() => handleSwap(alt.id)}
            style={({ pressed }) => [
              styles.altRow,
              {
                borderColor: c.border,
                backgroundColor: pressed ? c.surfaceAlt : c.surface,
              },
            ]}
          >
            <View style={styles.flex}>
              <AppText variant="bodyStrong">{alt.name}</AppText>
              <AppText variant="caption" color="textMuted">
                {alt.equipment} · {alt.level}
              </AppText>
            </View>
            <Ionicons name="swap-horizontal" size={20} color={c.primary} />
          </Pressable>
        ))}
        {alternatives.length === 0 ? (
          <AppText variant="body" color="textMuted">
            Nothing else fits your equipment and limits for these muscles.
          </AppText>
        ) : null}
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  setDotCurrent: { borderWidth: 2 },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1, gap: space.xs },
  exHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  infoBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: { width: '100%', height: 260, borderRadius: radius.lg },
  coachBox: {
    gap: space.xxs,
    padding: space.md,
    borderRadius: radius.md,
    marginVertical: space.sm,
  },
  setsRow: { flexDirection: 'row', gap: space.sm, marginTop: space.sm },
  setDot: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  footer: { gap: space.sm },
  restBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: space.md,
    borderRadius: radius.md,
  },
  restInfo: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  restControls: { flexDirection: 'row', gap: space.sm },
  smallBtn: {
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.pill,
  },
  centerHero: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 380,
    gap: space.md,
  },
  bigIcon: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.sm,
  },
  altRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    marginVertical: space.xs,
  },
});
