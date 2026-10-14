import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { useCatalog } from '@/catalog/catalog-store';
import { AppText, BentoRow, Button, CounterTile, Screen, Tile, TileHead, radius, space, useColors } from '@/design';
import { renderHabit } from '@/domain/habits';
import { toISODate } from '@/domain/streaks';
import { formatTime } from '@/features/onboarding/flow';
import { WATER_GOAL } from '@/features/today/bento';
import { useAppStore } from '@/store/app-store';

export function HabitsScreen() {
  const c = useColors();
  const catalog = useCatalog();
  const profile = useAppStore((s) => s.profile);
  const habitChecks = useAppStore((s) => s.habitChecks);
  const toggleHabit = useAppStore((s) => s.toggleHabit);
  const weightLogs = useAppStore((s) => s.weightLogs);
  const logWeight = useAppStore((s) => s.logWeight);
  const waterLogs = useAppStore((s) => s.waterLogs);
  const logWater = useAppStore((s) => s.logWater);
  const sleepLogs = useAppStore((s) => s.sleepLogs);
  const logSleep = useAppStore((s) => s.logSleep);
  const workoutLog = useAppStore((s) => s.workoutLog);
  const mealPlans = useAppStore((s) => s.mealPlans);

  const today = toISODate(new Date());
  const todayHabits = habitChecks[today] ?? [];
  const todayWater = waterLogs[today] ?? 0;
  const todaySleep = sleepLogs[today] ?? 7.5;

  const [weightInput, setWeightInput] = useState(profile ? String(profile.weightKg) : '70');
  const [weightSavedNotice, setWeightSavedNotice] = useState(false);

  if (!profile) return null;

  const renderedHabits = catalog.habits.map((h) => renderHabit(h, profile));

  const handleSaveWeight = () => {
    const val = parseFloat(weightInput);
    if (!isNaN(val) && val >= 30 && val <= 250) {
      logWeight(today, Math.round(val * 10) / 10);
      setWeightSavedNotice(true);
      setTimeout(() => setWeightSavedNotice(false), 2500);
    }
  };

  const latestWeight = weightLogs.length ? weightLogs[weightLogs.length - 1].weightKg : profile.weightKg;
  const initialWeight = weightLogs.length ? weightLogs[0].weightKg : profile.weightKg;
  const weightDiff = Math.round((latestWeight - initialWeight) * 10) / 10;
  // Highlight change that matches the goal; anything else stays neutral, never red.
  const onTrack =
    profile.goal === 'fat_loss' ? weightDiff < 0 : profile.goal === 'muscle_gain' ? weightDiff > 0 : Math.abs(weightDiff) <= 1;

  const workoutsDone = workoutLog.filter((w) => w.status === 'done').length;
  const mealsCount = Object.values(mealPlans).flat().filter((i) => i.status === 'eaten').length;

  const badges = [
    { title: 'Hydration Hero', desc: '8 glasses of water in a day', icon: 'water', unlocked: todayWater >= 8 },
    { title: 'Iron Starter', desc: 'First workout completed', icon: 'barbell', unlocked: workoutsDone >= 1 },
    { title: 'Home Nutrition', desc: 'Logged 3 home meals', icon: 'restaurant', unlocked: mealsCount >= 3 },
    { title: 'Scale Master', desc: 'Logged weight entry', icon: 'scale', unlocked: weightLogs.length >= 1 },
  ] as const;

  const habitsDone = renderedHabits.filter((h) => todayHabits.includes(h.key)).length;
  const recentWeights = weightLogs.slice(-5);

  return (
    <Screen>
      <View style={styles.titleRow}>
        <AppText variant="title" style={styles.flex}>
          Habits & Tracking
        </AppText>
        <View style={[styles.pill, { backgroundColor: c.primarySoft }]}>
          <AppText variant="caption" color="primary">
            {habitsDone} / {renderedHabits.length} today
          </AppText>
        </View>
      </View>

      {/* Habit checklist as a grid: each tile is one tap to tick. */}
      <View style={styles.grid}>
        {renderedHabits.map((habit) => {
          const checked = todayHabits.includes(habit.key);
          return (
            <Pressable
              key={habit.key}
              accessibilityRole="checkbox"
              accessibilityState={{ checked }}
              accessibilityLabel={habit.title}
              onPress={() => toggleHabit(today, habit.key)}
              style={({ pressed }) => [
                styles.habitTile,
                { backgroundColor: checked ? c.primarySoft : c.surface, borderColor: checked ? c.primary : c.border },
                pressed && styles.pressed,
              ]}>
              <Ionicons name={checked ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={checked ? c.primary : c.textMuted} />
              <AppText variant="bodyStrong" numberOfLines={3} style={checked && styles.struck}>
                {habit.title}
              </AppText>
              <AppText variant="caption" color="textMuted" numberOfLines={2}>
                {habit.hint}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      <BentoRow>
        <CounterTile
          icon="water"
          label="Water"
          value={todayWater}
          unit={`/ ${WATER_GOAL} glasses`}
          noun="water"
          canDecrement={todayWater > 0}
          onDecrement={() => logWater(today, Math.max(0, todayWater - 1))}
          onIncrement={() => logWater(today, todayWater + 1)}
        />
        <CounterTile
          icon="moon"
          label="Sleep"
          value={todaySleep}
          unit="hrs"
          noun="sleep"
          tone="accentSoft"
          canDecrement={todaySleep > 4}
          onDecrement={() => logSleep(today, Math.max(4, Math.round((todaySleep - 0.5) * 10) / 10))}
          onIncrement={() => logSleep(today, Math.min(12, Math.round((todaySleep + 0.5) * 10) / 10))}
        />
      </BentoRow>

      {/* Weight: current value, change, quick log and a short history strip. */}
      <Tile>
        <TileHead icon="scale" label="Weight" color="primary" />
        <View style={styles.weightTop}>
          <View style={styles.flex}>
            <AppText variant="metric">{latestWeight} kg</AppText>
            {weightLogs.length > 1 ? (
              <AppText variant="caption" color={onTrack ? 'primary' : 'textMuted'}>
                {weightDiff > 0 ? `+${weightDiff}` : `${weightDiff}`} kg since you started
              </AppText>
            ) : (
              <AppText variant="caption" color="textMuted">
                Weigh in once a week, same time of day.
              </AppText>
            )}
          </View>
          <View style={styles.weightLog}>
            <TextInput
              accessibilityLabel="Today’s weight in kg"
              style={[styles.input, { borderColor: c.border, color: c.text, backgroundColor: c.surfaceAlt }]}
              keyboardType="decimal-pad"
              value={weightInput}
              onChangeText={setWeightInput}
              placeholder="78.5"
              placeholderTextColor={c.textMuted}
            />
            <Button label={weightSavedNotice ? 'Saved' : 'Log'} icon={weightSavedNotice ? 'checkmark' : undefined} compact onPress={handleSaveWeight} />
          </View>
        </View>
        {recentWeights.length > 1 ? (
          <View style={styles.history}>
            {recentWeights.map((entry) => (
              <View key={entry.date} style={[styles.historyCell, { backgroundColor: c.surfaceAlt }]}>
                <AppText variant="bodyStrong">{entry.weightKg}</AppText>
                <AppText variant="caption" color="textMuted">
                  {formatDay(entry.date)}
                </AppText>
              </View>
            ))}
          </View>
        ) : null}
      </Tile>

      {/* Badges: four across, unlocked ones in colour. */}
      <Tile>
        <TileHead icon="trophy" label={`Badges · ${badges.filter((b) => b.unlocked).length} of ${badges.length}`} color="accent" />
        <View style={styles.badges}>
          {badges.map((b) => (
            <View key={b.title} style={styles.badge} accessible accessibilityLabel={`${b.title}: ${b.desc}. ${b.unlocked ? 'Unlocked' : 'Locked'}`}>
              <View style={[styles.badgeIcon, { backgroundColor: b.unlocked ? c.primarySoft : c.surfaceAlt, borderColor: b.unlocked ? c.primary : c.surfaceAlt }]}>
                <Ionicons name={b.unlocked ? b.icon : 'lock-closed'} size={22} color={b.unlocked ? c.primary : c.textMuted} />
              </View>
              <AppText variant="caption" align="center" color={b.unlocked ? 'text' : 'textMuted'} numberOfLines={2}>
                {b.title}
              </AppText>
            </View>
          ))}
        </View>
      </Tile>

      <AppText variant="caption" color="textMuted" align="center">
        Bedtime {formatTime(profile.sleepTime)} · Wake up {formatTime(profile.wakeTime)}
      </AppText>
    </Screen>
  );
}

const formatDay = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

const styles = StyleSheet.create({
  flex: { flex: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  pill: { paddingHorizontal: space.md, paddingVertical: space.xs, borderRadius: radius.pill },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  habitTile: { width: '47.5%', flexGrow: 1, minHeight: 128, padding: space.lg, gap: space.xs, borderRadius: radius.lg, borderWidth: 1 },
  pressed: { opacity: 0.85, transform: [{ scale: 0.985 }] },
  struck: { textDecorationLine: 'line-through' },
  weightTop: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  weightLog: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  input: { width: 76, height: 40, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: space.sm, fontSize: 16, textAlign: 'center' },
  history: { flexDirection: 'row', gap: space.xs },
  historyCell: { flex: 1, alignItems: 'center', paddingVertical: space.sm, borderRadius: radius.md },
  badges: { flexDirection: 'row', justifyContent: 'space-between', gap: space.sm },
  badge: { flex: 1, alignItems: 'center', gap: space.xs },
  badgeIcon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
});
