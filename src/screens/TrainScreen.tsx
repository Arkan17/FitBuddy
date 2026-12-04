import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useCatalog } from '@/catalog/catalog-store';
import {
  AppText,
  Banner,
  BentoRow,
  Button,
  Card,
  Screen,
  Tile,
  TileHead,
  radius,
  space,
  useColors,
  useWarmup,
} from '@/design';
import type { Profile } from '@/domain/profile';
import {
  cycleStatus,
  phaseAdvice,
  pregnancyNote,
} from '@/domain/womens-health';
import { CUSTOM_SESSION_PREFIX, type WorkoutSession } from '@/domain/workouts';
import { GuideTarget, ScreenGuide } from '@/features/guide/Guide';
import { TrainSkeleton } from '@/features/skeletons/ScreenSkeletons';
import { GUIDES } from '@/features/guide/steps';
import { formatTime } from '@/features/onboarding/flow';
import { ExerciseImage } from '@/features/train/ExerciseImage';
import { useTodayWorkout } from '@/features/train/use-today-workout';
import type { TabScreenProps } from '@/navigation/types';
import { useAppStore } from '@/store/app-store';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function TrainScreen() {
  const profile = useAppStore(s => s.profile);
  const warming = useWarmup('train');
  if (!profile) return null;
  if (warming) {
    return <TrainSkeleton />;
  }
  return <Train profile={profile} />;
}

function Train({ profile }: { profile: Profile }) {
  const c = useColors();
  const navigation = useNavigation<TabScreenProps<'Train'>['navigation']>();
  const logWorkout = useAppStore(s => s.logWorkout);
  const catalog = useCatalog();
  const { plan, workout: todays, today } = useTodayWorkout(profile);

  const [openId, setOpenId] = useState<string | null>(null);
  const weekday = new Date().getDay();
  const others = plan.sessions.filter(s => s.id !== todays.session.id);
  const opened = others.find(s => s.id === openId);
  const openExercise = (id: string) =>
    navigation.navigate('Exercise', { exerciseId: id });
  const cycleNow =
    profile.cycle && !profile.pregnancy
      ? cycleStatus(profile.cycle, today)
      : null;
  const cycleAdvice = cycleNow ? phaseAdvice(cycleNow) : null;

  return (
    <Screen>
      <ScreenGuide guideKey="train" steps={GUIDES.train} />
      <AppText variant="title">Train</AppText>

      <GuideTarget id="train.week">
        <BentoRow>
          <Tile
            tone={profile.reminders.workout ? 'primarySoft' : 'surface'}
            onPress={() => navigation.navigate('Settings')}
            accessibilityLabel="Workout alarm. Change in settings"
          >
            <TileHead icon="alarm" label="Alarm" color="primary" chevron />
            <AppText variant="heading">
              {profile.reminders.workout
                ? formatTime(profile.workoutTime)
                : 'Off'}
            </AppText>
            <AppText variant="caption" color="textMuted">
              {profile.reminders.workout
                ? 'Rings on training days'
                : 'Turn on in settings'}
            </AppText>
          </Tile>
          <Tile
            onPress={() => navigation.navigate('History')}
            accessibilityLabel="This week. Open workout history"
          >
            <TileHead
              icon="calendar"
              label="This week"
              color="primary"
              chevron
            />
            <View
              style={styles.week}
              accessibilityLabel={`Training on ${plan.trainingWeekdays
                .map(d => DAY_NAMES[d])
                .join(', ')}`}
            >
              {DAY_NAMES.map((name, d) => {
                const training = plan.trainingWeekdays.includes(d);
                return (
                  <View key={name} style={styles.weekDay}>
                    <View
                      style={[
                        styles.weekDot,
                        {
                          backgroundColor: training ? c.primary : c.surfaceAlt,
                        },
                        d === weekday && [
                          styles.todayDot,
                          { borderColor: c.accent },
                        ],
                      ]}
                    />
                    <AppText
                      variant="caption"
                      color={d === weekday ? 'text' : 'textMuted'}
                      style={styles.weekLetter}
                    >
                      {name.charAt(0)}
                    </AppText>
                  </View>
                );
              })}
            </View>
            <AppText variant="caption" color="textMuted">
              {plan.trainingWeekdays.length} training days · rest the others
            </AppText>
          </Tile>
        </BentoRow>
      </GuideTarget>

      {profile.pregnancy ? (
        <Banner
          tone="caution"
          title={
            profile.pregnancy.stage === 'pregnant'
              ? 'Pregnancy-safe plan'
              : 'After-birth plan'
          }
        >
          {pregnancyNote(profile.pregnancy, today)}
        </Banner>
      ) : plan.lowImpact ? (
        <Banner tone="caution" title="Low-impact plan">
          Based on your safety answers, we’ve chosen gentle, controllable
          movements.
        </Banner>
      ) : null}
      {cycleAdvice?.goEasyOk ? (
        <Banner tone="info" title={cycleAdvice.title}>
          {cycleAdvice.training}
        </Banner>
      ) : null}

      {/* Today's session: the main action, then its exercises. */}
      <GuideTarget id="train.today">
        <Tile tone="hero">
          <TileHead
            icon={todays.kind === 'recovery' ? 'leaf' : 'barbell'}
            label={todays.kind === 'recovery' ? 'Recovery day' : 'Today'}
            color="onHeroMuted"
          />
          <AppText variant="title" color="onHero">
            {todays.session.title}
          </AppText>
          <AppText variant="small" color="onHeroMuted">
            ≈ {todays.session.estMinutes} min ·{' '}
            {todays.session.exercises.length} exercises ·{' '}
            {muscles(todays.session, catalog.exercisesById)}
          </AppText>
          {todays.doneToday ? (
            <View style={[styles.done, { backgroundColor: c.primarySoft }]}>
              <Ionicons name="checkmark-circle" size={18} color={c.primary} />
              <AppText variant="small" color="primary">
                Done for today. Nicely done.
              </AppText>
            </View>
          ) : (
            <View style={styles.actions}>
              <View style={styles.grow}>
                <Button
                  label="Start guided workout"
                  icon="play"
                  onPress={() =>
                    navigation.navigate('WorkoutSession', {
                      sessionId: todays.session.id,
                    })
                  }
                />
              </View>
              <Button
                label="Done"
                variant="secondary"
                icon="checkmark"
                accessibilityHint="Mark done without the timer"
                onPress={() =>
                  logWorkout({
                    date: today,
                    sessionId: todays.session.id,
                    status: 'done',
                  })
                }
              />
            </View>
          )}
        </Tile>
      </GuideTarget>
      <GuideTarget id="train.exercises">
        <SessionList session={todays.session} onOpen={openExercise} />
      </GuideTarget>

      {/* The rest of the rotation: one tile per session; tap to see its exercises. */}
      {others.length ? (
        <>
          <AppText variant="overline" color="textMuted">
            Your rotation
          </AppText>
          <View style={styles.grid}>
            {others.map(s => {
              const open = s.id === openId;
              return (
                <Pressable
                  key={s.id}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: open }}
                  accessibilityLabel={`${s.title}, ${s.exercises.length} exercises`}
                  onPress={() => setOpenId(open ? null : s.id)}
                  style={({ pressed }) => [
                    styles.sessionTile,
                    {
                      backgroundColor: open ? c.primarySoft : c.surface,
                      borderColor: open ? c.primary : c.border,
                    },
                    pressed && styles.pressed,
                  ]}
                >
                  <AppText variant="bodyStrong" numberOfLines={2}>
                    {s.title}
                  </AppText>
                  <AppText variant="caption" color="textMuted">
                    ≈ {s.estMinutes} min · {s.exercises.length} exercises
                  </AppText>
                  <AppText
                    variant="caption"
                    color="textMuted"
                    numberOfLines={1}
                  >
                    {muscles(s, catalog.exercisesById)}
                  </AppText>
                  <Ionicons
                    name={open ? 'chevron-up' : 'chevron-down'}
                    size={16}
                    color={c.textMuted}
                    style={styles.chevron}
                  />
                </Pressable>
              );
            })}
          </View>
          {opened ? (
            <SessionList session={opened} onOpen={openExercise} />
          ) : null}
        </>
      ) : null}

      {/* The user's own workouts, for days they want something different. */}
      <AppText variant="overline" color="textMuted">
        Your workouts
      </AppText>
      {(profile.customWorkouts ?? []).map(w => (
        <Tile key={w.id}>
          <View style={styles.customRow}>
            <View style={styles.flex}>
              <AppText variant="bodyStrong" numberOfLines={1}>
                {w.name}
              </AppText>
              <AppText variant="caption" color="textMuted">
                {w.exerciseIds.length} exercises
              </AppText>
            </View>
            <Button
              label="Edit"
              compact
              variant="ghost"
              onPress={() =>
                navigation.navigate('CustomWorkout', { workoutId: w.id })
              }
            />
            <Button
              label="Start"
              icon="play"
              compact
              onPress={() =>
                navigation.navigate('WorkoutSession', {
                  sessionId: `${CUSTOM_SESSION_PREFIX}${w.id}`,
                })
              }
            />
          </View>
        </Tile>
      ))}
      <GuideTarget id="train.build">
        <Button
          label="Build your own workout"
          icon="add"
          variant="secondary"
          onPress={() => navigation.navigate('CustomWorkout')}
        />
      </GuideTarget>
    </Screen>
  );
}

/** The session's main muscle groups, e.g. "quadriceps, glutes, chest". */
function muscles(
  session: WorkoutSession,
  byId: Record<string, { primaryMuscles: string[] } | undefined>,
) {
  const all = session.exercises.flatMap(
    e => byId[e.exerciseId]?.primaryMuscles ?? [],
  );
  return [...new Set(all)].slice(0, 3).join(', ');
}

function SessionList({
  session,
  onOpen,
}: {
  session: WorkoutSession;
  onOpen: (id: string) => void;
}) {
  const c = useColors();
  const catalog = useCatalog();
  return (
    <Card padded={false}>
      {session.exercises.map((e, i) => {
        const ex = catalog.exercisesById[e.exerciseId];
        if (!ex) return null;
        return (
          <Pressable
            key={e.exerciseId}
            accessibilityRole="button"
            accessibilityLabel={`${ex.name}, ${e.sets} sets of ${e.target}`}
            onPress={() => onOpen(ex.id)}
            style={({ pressed }) => [
              styles.row,
              i > 0 && {
                borderTopColor: c.border,
                borderTopWidth: StyleSheet.hairlineWidth,
              },
              pressed && { backgroundColor: c.surfaceAlt },
            ]}
          >
            <ExerciseImage exercise={ex} style={styles.thumb} />
            <View style={styles.flex}>
              <AppText variant="bodyStrong" numberOfLines={2}>
                {ex.name}
              </AppText>
              <AppText variant="small" color="textMuted">
                {e.sets > 1 ? `${e.sets} × ${e.target}` : e.target}
                {e.restSec ? ` · rest ${e.restSec}s` : ''}
              </AppText>
              <AppText variant="caption" color="textMuted" numberOfLines={1}>
                {ex.primaryMuscles.join(', ')}
              </AppText>
            </View>
            <Ionicons name="chevron-forward" size={18} color={c.textMuted} />
          </Pressable>
        );
      })}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: space.xxs },
  grow: { flex: 1 },
  customRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
  },
  thumb: { width: 88 },
  week: { flexDirection: 'row', justifyContent: 'space-between' },
  weekDay: { alignItems: 'center', gap: 2 },
  weekDot: { width: 14, height: 14, borderRadius: 7 },
  todayDot: { borderWidth: 2 },
  weekLetter: { fontSize: 10, lineHeight: 12 },
  actions: { flexDirection: 'row', gap: space.sm, marginTop: space.xs },
  done: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.sm,
    borderRadius: radius.md,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  sessionTile: {
    width: '47.5%',
    flexGrow: 1,
    minHeight: 112,
    padding: space.lg,
    gap: space.xs,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  pressed: { opacity: 0.85, transform: [{ scale: 0.985 }] },
  chevron: { marginTop: 'auto', alignSelf: 'flex-end' },
});
