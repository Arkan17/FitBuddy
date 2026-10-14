import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Banner, BentoRow, Button, Card, Screen, radius, space, useColors } from '@/design';
import type { MealSlot } from '@/catalog/types';
import type { MealPlanItem } from '@/domain/meal-plan';
import type { Profile } from '@/domain/profile';
import { enrollmentId } from '@/domain/program';
import { FastingCard } from '@/features/fasting/FastingCard';
import { FastingSheet } from '@/features/fasting/FastingSheet';
import { AddFoodSheet } from '@/features/meals/AddFoodSheet';
import { SkipSheet } from '@/features/meals/MealChecklist';
import {
  AddFoodTile,
  EnergyTile,
  HabitsTile,
  ProgramTile,
  ProteinTile,
  StoryTile,
  StreakTile,
  WaterTile,
  WorkoutTile,
} from '@/features/today/bento';
import { CheckinSheet } from '@/features/today/CheckinSheet';
import { LogMealSheet, MealNowCard, MissedLogAlert, useMealClock } from '@/features/today/MealNow';
import { greeting, useToday } from '@/features/today/use-today';
import { WeeklyReportSheet } from '@/features/today/WeeklyReportSheet';
import type { TabScreenProps } from '@/navigation/types';
import { useAppStore } from '@/store/app-store';

export function TodayScreen() {
  const profile = useAppStore((s) => s.profile);
  // The root stack only shows tabs once a profile exists; this guards the render in between.
  if (!profile) return null;
  return <Today profile={profile} />;
}

function Today({ profile }: { profile: Profile }) {
  const c = useColors();
  const navigation = useNavigation<TabScreenProps<'Today'>['navigation']>();
  const isDemo = useAppStore((s) => s.isDemo);
  const toggleHabit = useAppStore((s) => s.toggleHabit);
  const logWorkout = useAppStore((s) => s.logWorkout);
  const resetAll = useAppStore((s) => s.resetAll);
  const waterLogs = useAppStore((s) => s.waterLogs);
  const logWater = useAppStore((s) => s.logWater);
  const celebratedPrograms = useAppStore((s) => s.celebratedPrograms);
  const now = useMealClock();
  const t = useToday(profile, now);
  const todayWater = waterLogs[t.today] ?? 0;
  const [showReport, setShowReport] = useState(false);
  const [showCheckin, setShowCheckin] = useState(false);
  const [showFasting, setShowFasting] = useState(false);
  const [swapItem, setSwapItem] = useState<MealPlanItem | null>(null);
  const [logSlot, setLogSlot] = useState<MealSlot | null>(null);
  const [addSlot, setAddSlot] = useState<MealSlot | null>(null);
  const slotLabels = t.fasting?.rule.slotLabels;
  const nowSlot: MealSlot = t.moment.kind === 'done' ? 'dinner' : t.moment.window.slot;

  // The program's last day is over: celebrate once per run.
  const finishedRun = profile.program && t.program?.complete ? enrollmentId(profile.program) : null;
  useEffect(() => {
    if (finishedRun && !isDemo && !celebratedPrograms.includes(finishedRun)) navigation.navigate('ProgramComplete');
  }, [finishedRun, isDemo, celebratedPrograms, navigation]);

  const dateLabel = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <Screen>
      <View style={styles.header}>
        <View style={styles.flex}>
          <AppText variant="small" color="textMuted">
            {dateLabel}
          </AppText>
          <AppText variant="title">
            {greeting()}
            {profile.displayName ? `, ${profile.displayName}` : ''}
          </AppText>
        </View>
        <View
          accessible
          accessibilityLabel={`${t.streak.days} day streak${t.streakOnHold ? ', on hold' : ''}`}
          style={[styles.streakChip, { backgroundColor: t.streakOnHold ? c.dangerSoft : c.accentSoft }]}>
          <Ionicons name={t.streakOnHold ? 'pause' : 'flame'} size={16} color={t.streakOnHold ? c.danger : c.accent} />
          <AppText variant="bodyStrong" color={t.streakOnHold ? 'danger' : 'accent'}>
            {t.streak.days}
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Profile and settings"
          onPress={() => navigation.navigate('Settings')}
          style={[styles.avatar, { backgroundColor: c.surfaceAlt }]}>
          <Ionicons name="person-outline" size={20} color={c.text} />
        </Pressable>
      </View>

      {isDemo ? (
        <Banner tone="info" title="You’re exploring a sample profile">
          <View style={styles.bannerAction}>
            <AppText variant="small">Everything here uses realistic sample data. Set up your own plan in about 2 minutes.</AppText>
            <Button label="Create my plan" variant="secondary" compact onPress={resetAll} />
          </View>
        </Banner>
      ) : null}

      {t.safety.level === 'consult' ? (
        <Banner tone="consult" title="Check with a doctor before pushing harder">
          Your plan is kept gentle and low-impact. Stop and seek medical help if you feel chest pain, faintness or unusual breathlessness.
        </Banner>
      ) : null}

      {t.overdue.length ? (
        <MissedLogAlert slots={t.overdue} slotLabels={slotLabels} streakDays={t.streak.days} onLog={setLogSlot} />
      ) : null}

      <MealNowCard
        date={t.today}
        now={now}
        moment={t.moment}
        items={t.meals.items}
        slotLabels={slotLabels}
        onSwap={setSwapItem}
        onOther={setLogSlot}
      />

      {t.fasting ? <FastingCard rule={t.fasting.rule} day={t.fasting.day} total={t.fasting.total} onManage={() => setShowFasting(true)} /> : null}

      {t.checkinDue ? (
        <Card tone="primarySoft">
          <View style={styles.checkinRow}>
            <Ionicons name="analytics-outline" size={22} color={c.primary} />
            <View style={styles.flex}>
              <AppText variant="bodyStrong">Your weekly check-in is ready</AppText>
              <AppText variant="small" color="textMuted">
                Weigh in and tell us how the week felt. We’ll fine-tune your calories.
              </AppText>
            </View>
          </View>
          <Button label="Start check-in" compact icon="arrow-forward" onPress={() => setShowCheckin(true)} />
        </Card>
      ) : null}

      {/* Bento grid: one glanceable tile per area; each opens the tab with the detail. */}
      <EnergyTile targets={t.targets} eaten={t.meals.totals.eaten} onPress={() => navigation.navigate('Food')} />
      <WorkoutTile
        workout={t.workout}
        alarmTime={profile.reminders.workout ? profile.workoutTime : undefined}
        onOpen={() => navigation.navigate('Train')}
        onDone={() => logWorkout({ date: t.today, sessionId: t.workout.session.id, status: 'done' })}
      />
      <BentoRow>
        <WaterTile glasses={todayWater} onChange={(g) => logWater(t.today, g)} />
        <HabitsTile
          habits={t.habits}
          checked={t.checkedToday}
          onToggle={(k) => toggleHabit(t.today, k)}
          onPress={() => navigation.navigate('Habits')}
        />
      </BentoRow>
      <BentoRow>
        <StreakTile days={t.streak.days} week={t.week} onHold={t.streakOnHold} />
        <ProgramTile program={profile.program} today={t.today} onPress={() => navigation.navigate('Programs')} />
      </BentoRow>
      <BentoRow>
        {t.proteinGap > 0 && t.proteinIdeas.length ? (
          <ProteinTile gap={t.proteinGap} ideas={t.proteinIdeas} onPress={() => setAddSlot(nowSlot)} />
        ) : (
          <AddFoodTile onPress={() => setAddSlot(nowSlot)} />
        )}
        <StoryTile onPress={() => setShowReport(true)} />
      </BentoRow>

      <SkipSheet profile={profile} date={t.today} item={swapItem} items={t.meals.items} onClose={() => setSwapItem(null)} />
      <LogMealSheet
        slot={logSlot}
        date={t.today}
        items={t.meals.items}
        slotLabels={slotLabels}
        onClose={() => setLogSlot(null)}
        onAteOther={setAddSlot}
      />
      <AddFoodSheet visible={addSlot !== null} date={t.today} initialSlot={addSlot ?? undefined} onClose={() => setAddSlot(null)} />
      <CheckinSheet visible={showCheckin} profile={profile} onClose={() => setShowCheckin(false)} />
      <FastingSheet visible={showFasting} profile={profile} onClose={() => setShowFasting(false)} />

      <WeeklyReportSheet
        visible={showReport}
        profile={profile}
        streakDays={t.streak.days}
        onClose={() => setShowReport(false)}
      />

      <AppText variant="caption" color="textMuted" align="center">
        Nutrition values are estimates based on typical home portions. Not medical advice.
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
  streakChip: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingHorizontal: space.md, height: 36, borderRadius: radius.pill },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  bannerAction: { gap: space.md, alignItems: 'flex-start' },
  checkinRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, marginBottom: space.md },
});
