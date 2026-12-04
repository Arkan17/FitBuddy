import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { useCatalog } from '@/catalog/catalog-store';
import {
  AppText,
  BentoRow,
  Button,
  CounterTile,
  Screen,
  SectionHeader,
  Tile,
  TileHead,
  radius,
  space,
  useColors,
  useWarmup,
} from '@/design';
import { renderHabit } from '@/domain/habits';
import { toISODate } from '@/domain/streaks';
import { DayPicker, dayLabel } from '@/features/common/DayPicker';
import { GuideTarget } from '@/features/guide/Guide';
import { HabitsSkeleton } from '@/features/skeletons/ScreenSkeletons';
import { formatTime } from '@/features/onboarding/flow';
import {
  BodyTile,
  IntakeTile,
  WeightTrend,
} from '@/features/progress/ProgressTiles';
import { WATER_GOAL } from '@/features/today/bento';
import type { TabScreenProps } from '@/navigation/types';
import { useAppStore } from '@/store/app-store';

export function HabitsScreen() {
  const c = useColors();
  const navigation = useNavigation<TabScreenProps<'Habits'>['navigation']>();
  const catalog = useCatalog();
  const profile = useAppStore(s => s.profile);
  const habitChecks = useAppStore(s => s.habitChecks);
  const toggleHabit = useAppStore(s => s.toggleHabit);
  const weightLogs = useAppStore(s => s.weightLogs);
  const logWeight = useAppStore(s => s.logWeight);
  const waterLogs = useAppStore(s => s.waterLogs);
  const logWater = useAppStore(s => s.logWater);
  const sleepLogs = useAppStore(s => s.sleepLogs);
  const logSleep = useAppStore(s => s.logSleep);
  const workoutLog = useAppStore(s => s.workoutLog);
  const mealPlans = useAppStore(s => s.mealPlans);
  const warming = useWarmup('habits');

  const today = toISODate(new Date());
  // Earlier days can be opened to fill in or fix what happened.
  const [date, setDate] = useState(today);
  const isToday = date === today;
  const todayHabits = habitChecks[date] ?? [];
  const todayWater = waterLogs[date] ?? 0;
  const todaySleep = sleepLogs[date] ?? 7.5;

  const [weightInput, setWeightInput] = useState(
    profile ? String(profile.weightKg) : '70',
  );
  const [weightSavedNotice, setWeightSavedNotice] = useState(false);
  // Show what was logged on the chosen day, if anything.
  const loggedOnDate = weightLogs.find(w => w.date === date)?.weightKg;
  useEffect(() => {
    if (loggedOnDate !== undefined) setWeightInput(String(loggedOnDate));
  }, [date, loggedOnDate]);

  if (!profile) return null;
  if (warming) {
    return <HabitsSkeleton />;
  }

  const renderedHabits = catalog.habits.map(h => renderHabit(h, profile));

  const handleSaveWeight = () => {
    const val = parseFloat(weightInput);
    if (!isNaN(val) && val >= 30 && val <= 250) {
      logWeight(date, Math.round(val * 10) / 10);
      setWeightSavedNotice(true);
      setTimeout(() => setWeightSavedNotice(false), 2500);
    }
  };

  const latestWeight = weightLogs.length
    ? weightLogs[weightLogs.length - 1].weightKg
    : profile.weightKg;
  const initialWeight = weightLogs.length
    ? weightLogs[0].weightKg
    : profile.weightKg;
  const weightDiff = Math.round((latestWeight - initialWeight) * 10) / 10;
  // Highlight change that matches the goal; anything else stays neutral, never red.
  const onTrack =
    profile.goal === 'fat_loss'
      ? weightDiff < 0
      : profile.goal === 'muscle_gain'
      ? weightDiff > 0
      : Math.abs(weightDiff) <= 1;

  const workoutsDone = workoutLog.filter(w => w.status === 'done').length;
  const mealsCount = Object.values(mealPlans)
    .flat()
    .filter(i => i.status === 'eaten').length;

  const badges = [
    {
      title: 'Water champ',
      desc: '8 glasses of water in a day',
      icon: 'water',
      unlocked: Object.values(waterLogs).some(g => g >= WATER_GOAL),
    },
    {
      title: 'First workout',
      desc: 'Finished a workout',
      icon: 'barbell',
      unlocked: workoutsDone >= 1,
    },
    {
      title: 'Home cook',
      desc: 'Ate 3 planned meals',
      icon: 'restaurant',
      unlocked: mealsCount >= 3,
    },
    {
      title: 'First weigh-in',
      desc: 'Logged your weight',
      icon: 'scale',
      unlocked: weightLogs.length >= 1,
    },
  ] as const;

  const habitsDone = renderedHabits.filter(h =>
    todayHabits.includes(h.key),
  ).length;

  return (
    <Screen>
      <View style={styles.titleRow}>
        <View style={styles.flex}>
          <AppText variant="title">Habits</AppText>
          <AppText variant="small" color="textMuted">
            Small things, done daily, add up. Tap one when it’s done.
          </AppText>
        </View>
        <View style={[styles.pill, { backgroundColor: c.primarySoft }]}>
          <AppText variant="caption" color="primary">
            {habitsDone} / {renderedHabits.length}{' '}
            {isToday ? 'today' : dayLabel(date, today)}
          </AppText>
        </View>
      </View>

      <GuideTarget id="habits.days">
        <View style={styles.titleRow}>
          <View style={styles.flex}>
            <DayPicker value={date} today={today} onChange={setDate} />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="History and calendar"
            hitSlop={8}
            onPress={() => navigation.navigate('History')}
            style={[styles.historyButton, { backgroundColor: c.primarySoft }]}
          >
            <Ionicons name="calendar" size={18} color={c.primary} />
          </Pressable>
        </View>
      </GuideTarget>

      {/* Habit checklist as a grid: each tile is one tap to tick. */}
      <GuideTarget id="habits.grid">
        <View style={styles.grid}>
          {renderedHabits.map(habit => {
            const checked = todayHabits.includes(habit.key);
            return (
              <Pressable
                key={habit.key}
                accessibilityRole="checkbox"
                accessibilityState={{ checked }}
                accessibilityLabel={habit.title}
                onPress={() => toggleHabit(date, habit.key)}
                style={({ pressed }) => [
                  styles.habitTile,
                  {
                    backgroundColor: checked ? c.primarySoft : c.surface,
                    borderColor: checked ? c.primary : c.border,
                  },
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons
                  name={checked ? 'checkmark-circle' : 'ellipse-outline'}
                  size={24}
                  color={checked ? c.primary : c.textMuted}
                />
                <AppText
                  variant="bodyStrong"
                  numberOfLines={3}
                >
                  {habit.title}
                </AppText>
                <AppText variant="caption" color="textMuted" numberOfLines={2}>
                  {habit.hint}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </GuideTarget>

      <SectionHeader
        title="Water & sleep"
        caption="Tap + or − to update. 8 glasses and 7–8 hours make a good day."
      />
      <GuideTarget id="habits.counters">
        <BentoRow>
          <CounterTile
            icon="water"
            label="Water"
            value={todayWater}
            unit={`/ ${WATER_GOAL} glasses`}
            noun="water"
            canDecrement={todayWater > 0}
            onDecrement={() => logWater(date, Math.max(0, todayWater - 1))}
            onIncrement={() => logWater(date, todayWater + 1)}
          />
          <CounterTile
            icon="moon"
            label="Sleep"
            value={todaySleep}
            unit="hrs"
            noun="sleep"
            tone="accentSoft"
            canDecrement={todaySleep > 4}
            onDecrement={() =>
              logSleep(
                date,
                Math.max(4, Math.round((todaySleep - 0.5) * 10) / 10),
              )
            }
            onIncrement={() =>
              logSleep(
                date,
                Math.min(12, Math.round((todaySleep + 0.5) * 10) / 10),
              )
            }
          />
        </BentoRow>
      </GuideTarget>

      <SectionHeader
        title="Your body"
        caption="Weigh once a week, same time of day. Watch the trend, not one number."
      />
      {/* Weight: current value, change, quick log and a short history strip. */}
      <GuideTarget id="habits.weight">
        <Tile>
          <TileHead icon="scale" label="Weight" color="primary" />
          <View style={styles.weightTop}>
            <View style={styles.flex}>
              <AppText variant="metric">{latestWeight} kg</AppText>
              {weightLogs.length > 1 ? (
                <AppText
                  variant="caption"
                  color={onTrack ? 'primary' : 'textMuted'}
                >
                  {weightDiff > 0 ? `+${weightDiff}` : `${weightDiff}`} kg since
                  you started
                </AppText>
              ) : (
                <AppText variant="caption" color="textMuted">
                  Your latest weight
                </AppText>
              )}
            </View>
            <View style={styles.weightLog}>
              <TextInput
                accessibilityLabel={`${
                  isToday ? 'Today' : dayLabel(date, today)
                }’s weight in kg`}
                style={[
                  styles.input,
                  {
                    borderColor: c.border,
                    color: c.text,
                    backgroundColor: c.surfaceAlt,
                  },
                ]}
                keyboardType="decimal-pad"
                value={weightInput}
                onChangeText={setWeightInput}
                placeholder="78.5"
                placeholderTextColor={c.textMuted}
              />
              <Button
                label={weightSavedNotice ? 'Saved' : 'Log'}
                icon={weightSavedNotice ? 'checkmark' : undefined}
                compact
                onPress={handleSaveWeight}
              />
            </View>
          </View>
          <WeightTrend />
        </Tile>
      </GuideTarget>

      <IntakeTile profile={profile} />
      <BodyTile />

      {/* Badges: four across, unlocked ones in colour. */}
      <Tile>
        <TileHead
          icon="trophy"
          label={`Rewards · ${badges.filter(b => b.unlocked).length} of ${
            badges.length
          }`}
          color="accent"
        />
        <View style={styles.badges}>
          {badges.map(b => (
            <View
              key={b.title}
              style={styles.badge}
              accessible
              accessibilityLabel={`${b.title}: ${b.desc}. ${
                b.unlocked ? 'Unlocked' : 'Locked'
              }`}
            >
              <View
                style={[
                  styles.badgeIcon,
                  {
                    backgroundColor: b.unlocked ? c.primarySoft : c.surfaceAlt,
                    borderColor: b.unlocked ? c.primary : c.surfaceAlt,
                  },
                ]}
              >
                <Ionicons
                  name={b.unlocked ? b.icon : 'lock-closed'}
                  size={22}
                  color={b.unlocked ? c.primary : c.textMuted}
                />
              </View>
              <AppText
                variant="caption"
                align="center"
                color={b.unlocked ? 'text' : 'textMuted'}
                numberOfLines={2}
              >
                {b.title}
              </AppText>
              <AppText
                variant="caption"
                align="center"
                color="textMuted"
                numberOfLines={2}
              >
                {b.desc}
              </AppText>
            </View>
          ))}
        </View>
      </Tile>

      <AppText variant="caption" color="textMuted" align="center">
        Bedtime {formatTime(profile.sleepTime)} · Wake up{' '}
        {formatTime(profile.wakeTime)}
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  historyButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: {
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  habitTile: {
    width: '47.5%',
    flexGrow: 1,
    minHeight: 128,
    padding: space.lg,
    gap: space.xs,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  pressed: { opacity: 0.85, transform: [{ scale: 0.985 }] },
  weightTop: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  weightLog: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  input: {
    width: 76,
    height: 40,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: space.sm,
    fontSize: 16,
    textAlign: 'center',
  },
  badges: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  badge: { flex: 1, alignItems: 'center', gap: space.xs },
  badgeIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
  },
});
