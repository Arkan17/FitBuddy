import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useCatalog } from '@/catalog/catalog-store';
import {
  AppText,
  Chip,
  Screen,
  Tile,
  TileHead,
  radius,
  space,
  useColors,
} from '@/design';
import {
  dayMarks,
  daySummary,
  exerciseVolumeHistory,
  frequentExercises,
  monthGrid,
  workoutsInMonth,
  type HistoryData,
} from '@/domain/history';
import { FREE_HISTORY_DAYS } from '@/domain/premium';
import { movingAverage } from '@/domain/progress';
import { addDays, toISODate, type ISODate } from '@/domain/streaks';
import { dayLabel } from '@/features/common/DayPicker';
import { WeightChart } from '@/features/progress/charts';
import { ProUpsell } from '@/features/premium/ProGate';
import { useIsPro } from '@/features/premium/use-premium';
import { WeightTrend } from '@/features/progress/ProgressTiles';
import { useAppStore } from '@/store/app-store';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const MEASURES = [
  { key: 'waistCm', label: 'Waist' },
  { key: 'hipCm', label: 'Hip' },
  { key: 'chestCm', label: 'Chest' },
  { key: 'armCm', label: 'Arm' },
] as const;

/** Month calendar of what was logged, each day's details, and long-term charts. */
export function HistoryScreen() {
  const c = useColors();
  const { foodsByKey, exercisesById } = useCatalog();
  const mealPlans = useAppStore(s => s.mealPlans);
  const habitChecks = useAppStore(s => s.habitChecks);
  const workoutLog = useAppStore(s => s.workoutLog);
  const weightLogs = useAppStore(s => s.weightLogs);
  const sleepLogs = useAppStore(s => s.sleepLogs);
  const waterLogs = useAppStore(s => s.waterLogs);
  const exerciseLogs = useAppStore(s => s.exerciseLogs);
  const measurements = useAppStore(s => s.measurements);
  const data: HistoryData = useMemo(
    () => ({
      mealPlans,
      habitChecks,
      workoutLog,
      weightLogs,
      sleepLogs,
      waterLogs,
      exerciseLogs,
    }),
    [
      mealPlans,
      habitChecks,
      workoutLog,
      weightLogs,
      sleepLogs,
      waterLogs,
      exerciseLogs,
    ],
  );

  const today = toISODate(new Date());
  const isPro = useIsPro();
  // Free: the last FREE_HISTORY_DAYS days in full; older days need Pro.
  const freeFrom = addDays(today, -(FREE_HISTORY_DAYS - 1));
  const now = new Date();
  const [month, setMonth] = useState({
    year: now.getFullYear(),
    month: now.getMonth(),
  });
  const [selected, setSelected] = useState<ISODate>(today);
  const locked = !isPro && selected < freeFrom;
  const grid = useMemo(() => monthGrid(month.year, month.month), [month]);
  const isCurrentMonth =
    month.year === now.getFullYear() && month.month === now.getMonth();
  const monthName = new Date(month.year, month.month, 1).toLocaleDateString(
    'en-IN',
    { month: 'long', year: 'numeric' },
  );
  const shiftMonth = (delta: number) =>
    setMonth(({ year, month: m }) => {
      const d = new Date(year, m + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });

  const summary = daySummary(selected, data, foodsByKey);

  const topExercises = useMemo(
    () => frequentExercises(exerciseLogs).filter(id => exercisesById[id]),
    [exerciseLogs, exercisesById],
  );
  const [exerciseId, setExerciseId] = useState<string | null>(null);
  const shownExercise =
    exerciseId && topExercises.includes(exerciseId)
      ? exerciseId
      : topExercises[0];
  const volume = shownExercise
    ? exerciseVolumeHistory(exerciseLogs, shownExercise)
    : [];

  const [measure, setMeasure] =
    useState<(typeof MEASURES)[number]['key']>('waistCm');
  const measurePoints = measurements
    .filter(m => m[measure] !== undefined)
    .map(m => ({ date: m.date, value: m[measure]! }));

  return (
    <Screen edgeTop={false}>
      <Tile>
        <View style={styles.monthHeader}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Previous month"
            hitSlop={12}
            onPress={() => shiftMonth(-1)}
          >
            <Ionicons name="chevron-back" size={22} color={c.primary} />
          </Pressable>
          <View style={styles.monthTitle}>
            <AppText variant="heading">{monthName}</AppText>
            <AppText variant="caption" color="textMuted">
              {workoutsInMonth(workoutLog, month.year, month.month)} workout
              days
            </AppText>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next month"
            accessibilityState={{ disabled: isCurrentMonth }}
            disabled={isCurrentMonth}
            hitSlop={12}
            onPress={() => shiftMonth(1)}
          >
            <Ionicons
              name="chevron-forward"
              size={22}
              color={isCurrentMonth ? c.border : c.primary}
            />
          </Pressable>
        </View>

        <View style={styles.week}>
          {WEEKDAYS.map((d, i) => (
            <AppText
              key={i}
              variant="caption"
              color="textMuted"
              align="center"
              style={styles.cell}
            >
              {d}
            </AppText>
          ))}
        </View>
        {grid.map((week, w) => (
          <View key={w} style={styles.week}>
            {week.map((date, i) => {
              if (!date) return <View key={i} style={styles.cell} />;
              const marks = dayMarks(date, data);
              const future = date > today;
              const isSelected = date === selected;
              const day = Number(date.slice(8));
              const what = [
                marks.workout && 'workout',
                marks.food && 'food logged',
                marks.habits && 'habits',
              ]
                .filter(Boolean)
                .join(', ');
              return (
                <Pressable
                  key={date}
                  accessibilityRole="button"
                  accessibilityState={{
                    selected: isSelected,
                    disabled: future,
                  }}
                  accessibilityLabel={`${dayLabel(date, today)}, ${day}${
                    what ? `: ${what}` : ''
                  }`}
                  disabled={future}
                  onPress={() => setSelected(date)}
                  style={[
                    styles.cell,
                    styles.day,
                    isSelected && {
                      backgroundColor: c.primarySoft,
                      borderColor: c.primary,
                    },
                  ]}
                >
                  <AppText
                    variant="small"
                    color={
                      future ? 'textMuted' : date === today ? 'primary' : 'text'
                    }
                  >
                    {day}
                  </AppText>
                  <View style={styles.dots}>
                    <View
                      style={[
                        styles.dot,
                        marks.workout && { backgroundColor: c.primary },
                      ]}
                    />
                    <View
                      style={[
                        styles.dot,
                        marks.food && { backgroundColor: c.accent },
                      ]}
                    />
                    <View
                      style={[
                        styles.dot,
                        marks.habits && { backgroundColor: c.protein },
                      ]}
                    />
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}
        <View style={styles.legend}>
          <Legend color={c.primary} label="Workout" />
          <Legend color={c.accent} label="Food" />
          <Legend color={c.protein} label="Habits" />
        </View>
      </Tile>

      <Tile>
        <TileHead
          icon="calendar"
          label={dayLabel(selected, today)}
          color="primary"
        />
        {locked ? (
          <ProUpsell feature="full_history" compact />
        ) : (
          <>
        <SummaryRow
          icon="restaurant"
          label="Food"
          value={
            summary.eaten
              ? `${summary.eaten.kcal} kcal · ${summary.eaten.proteinG} g protein · ${summary.eaten.items} items`
              : 'Nothing logged'
          }
        />
        <SummaryRow
          icon="barbell"
          label="Workout"
          value={
            summary.workout === 'done'
              ? 'Done'
              : summary.workout === 'skipped'
              ? 'Skipped'
              : '—'
          }
        />
        {summary.exercises.map(e => (
          <AppText
            key={e.exerciseId}
            variant="caption"
            color="textMuted"
            style={styles.indent}
          >
            {exercisesById[e.exerciseId]?.name ?? e.exerciseId}: {e.summary}
          </AppText>
        ))}
        <SummaryRow
          icon="scale"
          label="Weight"
          value={summary.weightKg ? `${summary.weightKg} kg` : '—'}
        />
        <SummaryRow
          icon="moon"
          label="Sleep"
          value={summary.sleepHours ? `${summary.sleepHours} h` : '—'}
        />
        <SummaryRow
          icon="water"
          label="Water"
          value={summary.waterGlasses ? `${summary.waterGlasses} glasses` : '—'}
        />
        <SummaryRow
          icon="checkmark-done"
          label="Habits"
          value={summary.habitsDone ? `${summary.habitsDone} done` : '—'}
        />
        {selected >= addDays(today, -6) ? (
          <AppText variant="caption" color="textMuted">
            To change this day, pick it at the top of the Food or Habits tab.
          </AppText>
        ) : null}
          </>
        )}
      </Tile>

      <Tile>
        <TileHead icon="scale" label="Weight" color="primary" />
        {weightLogs.length >= 2 ? (
          <WeightTrend />
        ) : (
          <AppText variant="small" color="textMuted">
            Log your weight twice to see a trend.
          </AppText>
        )}
      </Tile>

      {!isPro ? <ProUpsell feature="full_history" /> : null}

      {isPro && measurements.length ? (
        <Tile>
          <TileHead icon="body" label="Measurements" color="primary" />
          <View style={styles.chips}>
            {MEASURES.map(m => (
              <Chip
                key={m.key}
                role="radio"
                label={m.label}
                selected={measure === m.key}
                onPress={() => setMeasure(m.key)}
              />
            ))}
          </View>
          {measurePoints.length >= 2 ? (
            <WeightChart
              points={measurePoints}
              trend={movingAverage(measurePoints, 28)}
              unit="cm"
              pointLabel="Measurement"
              trendLabel="4-week trend"
              minSpan={2}
            />
          ) : (
            <AppText variant="small" color="textMuted">
              Two or more entries make a chart.
            </AppText>
          )}
        </Tile>
      ) : null}

      {isPro ? (
      <Tile>
        <TileHead
          icon="trending-up"
          label="Strength over time"
          color="primary"
        />
        {shownExercise && volume.length >= 2 ? (
          <>
            <View style={styles.chips}>
              {topExercises.map(id => (
                <Chip
                  key={id}
                  role="radio"
                  label={exercisesById[id].name}
                  selected={id === shownExercise}
                  onPress={() => setExerciseId(id)}
                />
              ))}
            </View>
            <WeightChart
              points={volume}
              trend={movingAverage(volume, 21)}
              unit="pts"
              pointLabel="Session volume"
              trendLabel="3-week trend"
              minSpan={10}
            />
            <AppText variant="caption" color="textMuted">
              Volume = reps × load (bodyweight counts as 1). Going up means
              you’re getting stronger.
            </AppText>
          </>
        ) : (
          <AppText variant="small" color="textMuted">
            Log sets in the guided workout. After a couple of sessions of the
            same exercise you’ll see it here.
          </AppText>
        )}
      </Tile>
      ) : null}
    </Screen>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <AppText variant="caption" color="textMuted">
        {label}
      </AppText>
    </View>
  );
}

function SummaryRow({
  icon,
  label,
  value,
}: {
  icon:
    | 'restaurant'
    | 'barbell'
    | 'scale'
    | 'moon'
    | 'water'
    | 'checkmark-done';
  label: string;
  value: string;
}) {
  const c = useColors();
  return (
    <View
      style={styles.row}
      accessible
      accessibilityLabel={`${label}: ${value}`}
    >
      <Ionicons name={icon} size={16} color={c.textMuted} />
      <AppText variant="small" color="textMuted" style={styles.rowLabel}>
        {label}
      </AppText>
      <AppText variant="small" style={styles.flex}>
        {value}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  monthTitle: { alignItems: 'center' },
  week: { flexDirection: 'row' },
  cell: { flex: 1, minHeight: 44 },
  day: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: 'transparent',
    gap: 2,
  },
  dots: { flexDirection: 'row', gap: 2 },
  dot: { width: 5, height: 5, borderRadius: 3 },
  legend: { flexDirection: 'row', gap: space.lg, justifyContent: 'center' },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  rowLabel: { width: 64 },
  indent: { marginLeft: 24 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
});
