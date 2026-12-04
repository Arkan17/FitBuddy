import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  AppText,
  fonts,
  radius,
  space,
  useColors,
  useReduceMotion,
} from '@/design';
import {
  adherence,
  PROGRAMS,
  programEndDate,
  type ProgramEnrollment,
} from '@/domain/program';
import { toISODate } from '@/domain/streaks';
import type { RootScreenProps } from '@/navigation/types';
import { selectActiveDates, useAppStore } from '@/store/app-store';

export function ProgramCompleteScreen() {
  // Snapshot: "Repeat" starts a new run, and that new run must not be marked as celebrated.
  const [program] = useState(() => useAppStore.getState().profile?.program);
  const navigation =
    useNavigation<RootScreenProps<'ProgramComplete'>['navigation']>();
  useEffect(() => {
    if (!program) navigation.goBack();
  }, [program, navigation]);
  return program ? <Celebration program={program} /> : null;
}

function Celebration({ program }: { program: ProgramEnrollment }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const navigation =
    useNavigation<RootScreenProps<'ProgramComplete'>['navigation']>();
  const name = useAppStore(s => s.profile?.displayName);
  const habitChecks = useAppStore(s => s.habitChecks);
  const workoutLog = useAppStore(s => s.workoutLog);
  const mealPlans = useAppStore(s => s.mealPlans);
  const weightLogs = useAppStore(s => s.weightLogs);
  const markProgramCelebrated = useAppStore(s => s.markProgramCelebrated);
  const startProgram = useAppStore(s => s.startProgram);
  const def = PROGRAMS[program.key];

  const stats = useMemo(() => {
    const today = toISODate(new Date());
    const active = selectActiveDates({ habitChecks, workoutLog, mealPlans });
    const end = programEndDate(program);
    const inRange = (d: string) => d >= program.startDate && d <= end;
    const workouts = workoutLog.filter(
      w => w.status === 'done' && inRange(w.date),
    ).length;
    const weights = weightLogs.filter(w => w.date <= end);
    const before =
      [...weights].reverse().find(w => w.date <= program.startDate) ??
      weights[0];
    const after = weights[weights.length - 1];
    const change =
      before && after && after.date > before.date
        ? Math.round((after.weightKg - before.weightKg) * 10) / 10
        : null;
    return {
      share: adherence(active, program, today),
      activeDays: Math.round(
        adherence(active, program, today) * program.weeks * 7,
      ),
      workouts,
      change,
    };
  }, [habitChecks, workoutLog, mealPlans, weightLogs, program]);

  // Leaving by any route counts as celebrated, so this screen shows once per program run.
  useEffect(
    () => () => markProgramCelebrated(program),
    [markProgramCelebrated, program],
  );

  const dedicated = stats.share >= 0.7;
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(pop, {
      toValue: 1,
      friction: 4,
      tension: 60,
      delay: 200,
      useNativeDriver: true,
    }).start();
  }, [pop]);

  const weightLabel =
    stats.change == null
      ? '—'
      : `${stats.change > 0 ? '+' : ''}${stats.change} kg`;

  return (
    <View style={[styles.root, { backgroundColor: c.hero }]}>
      <Confetti />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: insets.top + space.xxl,
            paddingBottom: insets.bottom + space.xl,
          },
        ]}
      >
        <Animated.View
          style={[
            styles.trophy,
            {
              backgroundColor: c.heroAccent,
              transform: [
                { scale: pop },
                {
                  rotate: pop.interpolate({
                    inputRange: [0, 1],
                    outputRange: ['-30deg', '0deg'],
                  }),
                },
              ],
            },
          ]}
        >
          <Ionicons name="trophy" size={64} color={c.hero} />
        </Animated.View>

        <AppText variant="overline" color="heroAccent" align="center">
          Shabaash{name ? `, ${name}` : ''}!
        </AppText>
        <AppText
          variant="display"
          color="onHero"
          align="center"
          style={styles.headline}
        >
          You finished your {program.weeks}-week {def.title.toLowerCase()}{' '}
          program
        </AppText>
        <AppText variant="body" color="onHeroMuted" align="center">
          {dedicated
            ? 'You followed FitBuddy with real dedication: the meals, the workouts, the daily logs. Look in the mirror today. That change is yours, and you earned every bit of it.'
            : 'You reached the finish line. If you followed the plan with full dedication, the results will show in the mirror. If some weeks slipped, that’s normal. Run it again and make this round your best.'}
        </AppText>

        <View style={styles.stats}>
          <Stat
            label="Days active"
            value={`${stats.activeDays}/${program.weeks * 7}`}
          />
          <Stat label="Workouts" value={String(stats.workouts)} />
          <Stat label="Weight change" value={weightLabel} />
        </View>

        <View style={styles.note}>
          <Ionicons name="camera-outline" size={18} color={c.heroAccent} />
          <AppText variant="small" color="onHeroMuted" style={styles.flex}>
            Take a photo and your waist measurement today. Next time, compare
            against this one.
          </AppText>
        </View>

        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            onPress={() => navigation.replace('Programs')}
            style={({ pressed }) => [
              styles.primary,
              { backgroundColor: c.heroAccent, opacity: pressed ? 0.9 : 1 },
            ]}
          >
            <AppText variant="bodyStrong" style={{ color: c.hero }}>
              Choose my next program
            </AppText>
            <Ionicons name="arrow-forward" size={18} color={c.hero} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              markProgramCelebrated(program);
              startProgram({ key: program.key, weeks: program.weeks });
              navigation.goBack();
            }}
            style={({ pressed }) => [
              styles.secondary,
              { borderColor: c.onHeroMuted, opacity: pressed ? 0.8 : 1 },
            ]}
          >
            <AppText variant="bodyStrong" color="onHero">
              Repeat this program
            </AppText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => navigation.goBack()}
            hitSlop={8}
            style={styles.later}
          >
            <AppText variant="small" color="onHeroMuted">
              Maybe later
            </AppText>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <AppText variant="metric" color="onHero">
        {value}
      </AppText>
      <AppText variant="caption" color="onHeroMuted">
        {label}
      </AppText>
    </View>
  );
}

const PIECES = 36;

/** Falling confetti built from plain views. */
function Confetti() {
  const c = useColors();
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReduceMotion();
  const pieces = useMemo(
    () =>
      Array.from({ length: PIECES }, (_, i) => ({
        x: Math.random() * width,
        delay: Math.random() * 1800,
        duration: 2600 + Math.random() * 2200,
        size: 6 + Math.random() * 8,
        spin: Math.random() > 0.5 ? 1 : -1,
        drift: (Math.random() - 0.5) * 80,
        color: [c.heroAccent, c.primary, c.onHero, c.protein][i % 4],
        value: new Animated.Value(0),
      })),
    [width, c],
  );

  useEffect(() => {
    if (reduceMotion) return;
    const anims = pieces.map(p =>
      Animated.loop(
        Animated.timing(p.value, {
          toValue: 1,
          duration: p.duration,
          delay: p.delay,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
      ),
    );
    anims.forEach(a => a.start());
    return () => anims.forEach(a => a.stop());
  }, [pieces, reduceMotion]);

  if (reduceMotion) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {pieces.map((p, i) => (
        <Animated.View
          key={i}
          style={[
            styles.piece,
            {
              left: p.x,
              width: p.size,
              height: p.size * 0.5,
              backgroundColor: p.color,
              transform: [
                {
                  translateY: p.value.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, height + 40],
                  }),
                },
                {
                  translateX: p.value.interpolate({
                    inputRange: [0, 0.5, 1],
                    outputRange: [0, p.drift, 0],
                  }),
                },
                {
                  rotate: p.value.interpolate({
                    inputRange: [0, 1],
                    outputRange: ['0deg', `${p.spin * 720}deg`],
                  }),
                },
              ],
            },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  content: { paddingHorizontal: space.xl, gap: space.lg, alignItems: 'center' },
  trophy: {
    width: 128,
    height: 128,
    borderRadius: 64,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.md,
  },
  headline: { fontFamily: fonts.displayBold },
  stats: { flexDirection: 'row', gap: space.sm, alignSelf: 'stretch' },
  stat: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: space.lg,
    borderRadius: radius.lg,
    backgroundColor: 'rgba(255,255,255,0.08)',
    gap: space.xxs,
  },
  note: {
    flexDirection: 'row',
    gap: space.sm,
    padding: space.lg,
    borderRadius: radius.lg,
    alignSelf: 'stretch',
    alignItems: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  actions: { alignSelf: 'stretch', gap: space.sm, marginTop: space.md },
  primary: {
    minHeight: 56,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  secondary: {
    minHeight: 52,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  later: { alignSelf: 'center', padding: space.sm },
  piece: { position: 'absolute', top: -20, borderRadius: 2 },
});
