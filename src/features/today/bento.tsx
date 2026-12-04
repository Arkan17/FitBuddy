import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { Pressable, StyleSheet, View } from 'react-native';

import { useCatalog } from '@/catalog/catalog-store';
import { AppText, Button, CounterTile, ProgressBar, Tile, TileHead, radius, space, useColors } from '@/design';
import type { DailyTargets } from '@/domain/energy';
import type { MealEstimate, ProteinSuggestion } from '@/domain/nutrition';
import { PROGRAMS, programProgress, type ProgramEnrollment } from '@/domain/program';
import type { ISODate } from '@/domain/streaks';
import { WATER_GOAL } from '@/domain/habits';
import { STEP_GOAL, type HealthDay } from '@/domain/health';
import type { TodayWorkout } from '@/domain/workouts';
import { formatTime } from '@/features/onboarding/flow';

/** Today's bento tiles. Each opens the tab that holds the detail. */

export function EnergyTile({ targets, eaten, onPress }: { targets: DailyTargets; eaten: MealEstimate; onPress: () => void }) {
  return (
    <Tile tone="hero" onPress={onPress} accessibilityLabel="Eaten today. Open the full food plan">
      <TileHead icon="restaurant" label="Eaten today" color="onHeroMuted" chevron />
      <View style={styles.metrics}>
        <View style={styles.metric}>
          <AppText variant="metric" color="onHero">
            {eaten.kcal.mid}
          </AppText>
          <AppText variant="caption" color="onHeroMuted">
            of {targets.calories.mid} kcal
          </AppText>
          <ProgressBar value={eaten.kcal.mid / targets.calories.mid} color="accent" />
        </View>
        <View style={styles.metric}>
          <AppText variant="metric" color="onHero">
            {Math.round(eaten.proteinG.mid)}g
          </AppText>
          <AppText variant="caption" color="onHeroMuted">
            of {targets.protein.mid} g protein
          </AppText>
          <ProgressBar value={eaten.proteinG.mid / targets.protein.mid} color="accent" />
        </View>
      </View>
    </Tile>
  );
}

export function WorkoutTile({
  workout,
  alarmTime,
  onOpen,
  onDone,
}: {
  workout: TodayWorkout;
  alarmTime?: string;
  onOpen: () => void;
  onDone: () => void;
}) {
  const c = useColors();
  const { session } = workout;
  const recovery = workout.kind === 'recovery';
  return (
    <Tile onPress={onOpen} accessibilityLabel={`Today’s movement: ${session.title}. Open the session`}>
      <TileHead icon={recovery ? 'leaf' : 'barbell'} label={recovery ? 'Recovery day' : 'Today’s movement'} color={recovery ? 'accent' : 'primary'} chevron />
      <AppText variant="heading" numberOfLines={2}>
        {session.title}
      </AppText>
      <AppText variant="small" color="textMuted">
        ≈ {session.estMinutes} min · {session.exercises.length} exercises{alarmTime ? ` · ⏰ ${formatTime(alarmTime)}` : ''}
      </AppText>
      {workout.doneToday ? (
        <View style={[styles.done, { backgroundColor: c.primarySoft }]}>
          <Ionicons name="checkmark-circle" size={18} color={c.primary} />
          <AppText variant="small" color="primary">
            Done for today. Nicely done.
          </AppText>
        </View>
      ) : (
        <View style={styles.actions}>
          <View style={styles.flex}>
            <Button label="Start" icon="play" compact onPress={onOpen} />
          </View>
          <View style={styles.flex}>
            <Button label="Mark done" icon="checkmark" variant="secondary" compact onPress={onDone} />
          </View>
        </View>
      )}
    </Tile>
  );
}

export { WATER_GOAL };

export function WaterTile({ glasses, onChange }: { glasses: number; onChange: (glasses: number) => void }) {
  return (
    <CounterTile
      icon="water"
      label="Water"
      value={glasses}
      unit={`/ ${WATER_GOAL} glasses`}
      noun="water"
      canDecrement={glasses > 0}
      onDecrement={() => onChange(Math.max(0, glasses - 1))}
      onIncrement={() => onChange(glasses + 1)}
    />
  );
}

export function HabitsTile({
  habits,
  checked,
  onToggle,
  onPress,
}: {
  habits: { key: string; title: string }[];
  checked: string[];
  onToggle: (key: string) => void;
  onPress: () => void;
}) {
  const c = useColors();
  const done = habits.filter((h) => checked.includes(h.key)).length;
  const next = habits.find((h) => !checked.includes(h.key));
  return (
    <Tile onPress={onPress} accessibilityLabel={`Small wins: ${done} of ${habits.length} done. Open habits`}>
      <TileHead icon="checkmark-done" label="Small wins" chevron />
      <View style={styles.bigLine}>
        <AppText variant="metric">{done}</AppText>
        <AppText variant="small" color="textMuted">
          / {habits.length} done
        </AppText>
      </View>
      {next ? (
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: false }}
          accessibilityLabel={next.title}
          onPress={() => onToggle(next.key)}
          hitSlop={6}
          style={styles.nextHabit}>
          <Ionicons name="ellipse-outline" size={20} color={c.primary} />
          <AppText variant="caption" style={styles.flex} numberOfLines={2}>
            {next.title}
          </AppText>
        </Pressable>
      ) : (
        <AppText variant="caption" color="primary">
          All done today 🎉
        </AppText>
      )}
    </Tile>
  );
}

const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export function StreakTile({ days, week, onHold }: { days: number; week: { date: ISODate; active: boolean }[]; onHold: boolean }) {
  const c = useColors();
  return (
    <Tile tone={onHold ? 'dangerSoft' : 'accentSoft'}>
      <TileHead icon={onHold ? 'pause' : 'flame'} label="Streak" color={onHold ? 'danger' : 'accent'} />
      <View style={styles.bigLine}>
        <AppText variant="metric">{days}</AppText>
        <AppText variant="small" color="textMuted">
          {days === 1 ? 'day' : 'days'}
        </AppText>
      </View>
      <View style={styles.dots} accessibilityLabel={`Active ${week.filter((d) => d.active).length} of the last 7 days`}>
        {week.map((d, i) => {
          const [y, m, day] = d.date.split('-').map(Number);
          return (
            <View key={d.date} style={styles.dotCol}>
              <View
                style={[
                  styles.dot,
                  { backgroundColor: d.active ? c.accent : c.surface },
                  i === week.length - 1 && [styles.todayDot, { borderColor: c.text }],
                ]}
              />
              <AppText variant="caption" color="textMuted" style={styles.dotLetter}>
                {DAY_LETTERS[new Date(y, m - 1, day).getDay()]}
              </AppText>
            </View>
          );
        })}
      </View>
      <AppText variant="caption" color={onHold ? 'danger' : 'textMuted'} numberOfLines={2}>
        {onHold ? 'day streak on hold until you log your meals' : 'day streak · rest days forgiven'}
      </AppText>
    </Tile>
  );
}

export function ProgramTile({ program, today, onPress }: { program?: ProgramEnrollment; today: ISODate; onPress: () => void }) {
  if (!program) {
    return (
      <Tile tone="accentSoft" onPress={onPress} accessibilityLabel="Pick your program">
        <TileHead icon="flag" label="Program" color="accent" chevron />
        <AppText variant="heading">Pick your program</AppText>
        <AppText variant="caption" color="textMuted">
          Choose a goal and a timeline. The whole app follows it.
        </AppText>
      </Tile>
    );
  }
  const def = PROGRAMS[program.key];
  const p = programProgress(program, today);
  return (
    <Tile onPress={onPress} accessibilityLabel={`Program: ${def.title}. Change program`}>
      <TileHead icon={def.icon} label="Program" color="primary" chevron />
      <AppText variant="metric">{p.complete ? 'Done' : `Day ${p.day}`}</AppText>
      <ProgressBar value={p.fraction} />
      <AppText variant="caption" color="textMuted" numberOfLines={2}>
        {def.title} · {program.weeks} weeks
      </AppText>
    </Tile>
  );
}

export function ProteinTile({ gap, ideas, onPress }: { gap: number; ideas: ProteinSuggestion[]; onPress: () => void }) {
  const { foodsByKey } = useCatalog();
  const top = ideas[0];
  const food = top ? foodsByKey[top.foodKey] : undefined;
  return (
    <Tile tone="accentSoft" onPress={onPress} accessibilityLabel={`About ${gap} grams more protein would help. Add food`}>
      <TileHead icon="sparkles" label="Protein boost" color="accent" />
      <View style={styles.bigLine}>
        <AppText variant="metric">+{gap}g</AppText>
      </View>
      <AppText variant="caption" color="textMuted" numberOfLines={3}>
        {food ? `Try ${food.name.toLowerCase()} (${food.units[0].label}) for +${top.proteinG} g` : 'A little more protein would help today.'}
      </AppText>
    </Tile>
  );
}

export function AddFoodTile({ onPress }: { onPress: () => void }) {
  return (
    <Tile onPress={onPress} accessibilityLabel="Add something I ate">
      <TileHead icon="add-circle" label="Ate something else?" color="primary" />
      <AppText variant="heading">Add food</AppText>
      <AppText variant="caption" color="textMuted">
        Log a snack or a meal that wasn’t on your plan.
      </AppText>
    </Tile>
  );
}

/** Steps from the phone or watch via Health Connect / Apple Health; an invitation to connect otherwise. */
export function StepsTile({ day, linked, onPress }: { day?: HealthDay; linked: boolean; onPress: () => void }) {
  if (!linked) {
    return (
      <Tile onPress={onPress} accessibilityLabel="Connect your phone or watch to see steps">
        <TileHead icon="footsteps" label="Steps" color="primary" chevron />
        <AppText variant="bodyStrong">Connect your watch</AppText>
        <AppText variant="caption" color="textMuted">
          Steps, active calories and sleep, filled in for you.
        </AppText>
      </Tile>
    );
  }
  const steps = day?.steps ?? 0;
  return (
    <Tile onPress={onPress} accessibilityLabel={`${steps} steps today of ${STEP_GOAL}`}>
      <TileHead icon="footsteps" label="Steps" color="primary" />
      <View style={styles.bigLine}>
        <AppText variant="metric">{steps.toLocaleString('en-IN')}</AppText>
      </View>
      <ProgressBar value={steps / STEP_GOAL} />
      <AppText variant="caption" color="textMuted">
        of {STEP_GOAL.toLocaleString('en-IN')}
        {day?.activeKcal ? ` · ${day.activeKcal} kcal active` : ''}
      </AppText>
    </Tile>
  );
}

export function BuddyTile({ onPress }: { onPress: () => void }) {
  return (
    <Tile tone="accentSoft" onPress={onPress} accessibilityLabel="Workout buddies">
      <TileHead icon="people" label="Buddies" color="accent" chevron />
      <AppText variant="heading">Train together</AppText>
      <AppText variant="caption" color="textMuted">
        See your buddy’s streak and nudge them.
      </AppText>
    </Tile>
  );
}

export function StoryTile({ onPress }: { onPress: () => void }) {
  return (
    <Tile tone="hero" onPress={onPress} accessibilityLabel="View and share your weekly story card">
      <TileHead icon="trophy" label="This week" color="onHeroMuted" chevron />
      <AppText variant="heading" color="onHero">
        Weekly story
      </AppText>
      <AppText variant="caption" color="onHeroMuted">
        See your week and share it.
      </AppText>
    </Tile>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  metrics: { flexDirection: 'row', gap: space.lg },
  metric: { flex: 1, gap: space.xs },
  bigLine: { flexDirection: 'row', alignItems: 'baseline', gap: space.xs },
  actions: { flexDirection: 'row', gap: space.sm, marginTop: space.xs },
  done: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.sm, borderRadius: radius.md },
  nextHabit: { flexDirection: 'row', alignItems: 'center', gap: space.xs, marginTop: 'auto' },
  dots: { flexDirection: 'row', justifyContent: 'space-between' },
  dotCol: { alignItems: 'center', gap: 2 },
  dot: { width: 14, height: 14, borderRadius: 7 },
  todayDot: { borderWidth: 1.5 },
  dotLetter: { fontSize: 10, lineHeight: 12 },
});
