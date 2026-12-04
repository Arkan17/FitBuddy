import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useCatalog } from '@/catalog/catalog-store';
import type { MealSlot } from '@/catalog/types';
import {
  AppText,
  Banner,
  Button,
  Card,
  Screen,
  SectionHeader,
  radius,
  space,
  useColors,
  useWarmup,
} from '@/design';
import { formatQuantity } from '@/domain/foods';
import { WATER_GOAL } from '@/domain/habits';
import type { MealPlanItem } from '@/domain/meal-plan';
import { formatMinutes, mealWindows } from '@/domain/meal-time';
import { estimateMeal } from '@/domain/nutrition';
import type { Profile } from '@/domain/profile';
import { enrollmentId } from '@/domain/program';
import { WELCOME_BACK_AFTER_DAYS } from '@/domain/reminders';
import { tipForDate } from '@/domain/tips';
import { dismissNudges, useNudges } from '@/features/buddies/use-nudges';
import { FastingCard } from '@/features/fasting/FastingCard';
import { FastingSheet } from '@/features/fasting/FastingSheet';
import { GuideTarget, ScreenGuide } from '@/features/guide/Guide';
import { GUIDES } from '@/features/guide/steps';
import { HealthCard } from '@/features/health/HealthCard';
import { AddFoodSheet } from '@/features/meals/AddFoodSheet';
import { SLOT_META, SkipSheet } from '@/features/meals/MealChecklist';
import { TodaySkeleton } from '@/features/skeletons/ScreenSkeletons';
import { CheckinSheet } from '@/features/today/CheckinSheet';
import {
  DayPlan,
  DaySummary,
  ProgramStrip,
  ShortcutRow,
  TipCard,
  countsTowardDay,
  type PlanItem,
} from '@/features/today/DayPlan';
import { LogMealSheet, MealNowCard, useMealClock } from '@/features/today/MealNow';
import { greeting, useToday } from '@/features/today/use-today';
import { WeeklyReportSheet } from '@/features/today/WeeklyReportSheet';
import type { TabScreenProps } from '@/navigation/types';
import { useAppStore } from '@/store/app-store';

export function TodayScreen() {
  const profile = useAppStore(s => s.profile);
  const warming = useWarmup('today');
  // The root stack only shows tabs once a profile exists; this guards the render in between.
  if (!profile) return null;
  if (warming) {
    return <TodaySkeleton />;
  }
  return <Today profile={profile} />;
}

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

/** "Roti / chapati" → "Roti", "Rice (cooked)" → "Rice": short enough for a one-line summary. */
const shortFoodName = (name: string) => name.split(' / ')[0].split(' (')[0];

/**
 * Home: what is happening today, in the order it happens. One card for "what now", one ring
 * for "how is today going", then the day as a checklist. Everything else is a tap away.
 */
function Today({ profile }: { profile: Profile }) {
  const c = useColors();
  const navigation = useNavigation<TabScreenProps<'Today'>['navigation']>();
  const { foodsByKey } = useCatalog();
  const isDemo = useAppStore(s => s.isDemo);
  const resetAll = useAppStore(s => s.resetAll);
  const waterLogs = useAppStore(s => s.waterLogs);
  const logWater = useAppStore(s => s.logWater);
  const celebratedPrograms = useAppStore(s => s.celebratedPrograms);
  const nudges = useNudges(s => s.nudges);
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

  const plan = useMemo(() => {
    const rows: (PlanItem & { at: number })[] = [];
    const windows = mealWindows(profile.wakeTime, profile.sleepTime);

    for (const w of windows) {
      const inSlot = t.meals.items.filter(i => i.slot === w.slot);
      if (!inSlot.length) continue;
      const name = slotLabels?.[w.slot] ?? SLOT_META[w.slot].label;
      const pending = inSlot.filter(i => i.status === 'pending');
      const eaten = inSlot.filter(i => i.status === 'eaten');
      const foods = inSlot
        .filter(i => i.status !== 'skipped')
        .map(i => {
          const food = foodsByKey[i.foodKey];
          return food ? `${formatQuantity(i.quantity)} ${shortFoodName(food.name).toLowerCase()}` : null;
        })
        .filter(Boolean)
        .join(', ');
      const open = () => setLogSlot(w.slot);
      const isNow = t.moment.kind === 'now' && t.moment.window.slot === w.slot;
      const missed = t.overdue.includes(w.slot) || t.catchUp.includes(w.slot);

      let row: PlanItem;
      if (!pending.length) {
        const kcal = estimateMeal(eaten, foodsByKey).kcal.mid;
        row = {
          key: w.slot,
          icon: SLOT_META[w.slot].icon,
          title: name,
          detail: eaten.length ? `Eaten · about ${kcal} kcal` : 'Skipped',
          status: 'done',
          onPress: () => navigation.navigate('Food'),
        };
      } else if (missed) {
        row = {
          key: w.slot,
          icon: SLOT_META[w.slot].icon,
          title: name,
          detail: t.catchUp.includes(w.slot) ? 'Had something? Tell us so today’s numbers are right.' : `Did you eat? Plan was ${foods}.`,
          status: 'missed',
          onPress: open,
          action: { label: 'Log', onPress: open },
        };
      } else {
        row = {
          key: w.slot,
          icon: SLOT_META[w.slot].icon,
          title: name,
          detail: eaten.length ? `${eaten.length} of ${inSlot.length} eaten · ${foods}` : foods,
          status: isNow ? 'now' : 'later',
          time: isNow ? undefined : formatMinutes(w.start),
          onPress: open,
          action: isNow ? { label: 'Log', onPress: open } : undefined,
        };
      }
      rows.push({ ...row, at: w.start });
    }

    // Workout, at the alarm time when there is one, otherwise late afternoon.
    const { session, doneToday } = t.workout;
    const recovery = t.workout.kind === 'recovery';
    const workoutAt = toMinutes(profile.workoutTime);
    const workoutNow = !doneToday && !recovery && now >= workoutAt - 30 && now < workoutAt + 120;
    const startWorkout = () => navigation.navigate('WorkoutSession', { sessionId: session.id });
    rows.push({
      key: 'workout',
      icon: recovery ? 'leaf-outline' : 'barbell-outline',
      title: recovery ? 'Rest day' : 'Workout',
      detail: doneToday
        ? `${session.title} · done`
        : recovery
        ? `Easy day: a short walk or light stretching (${session.estMinutes} min)`
        : `${session.title} · ${session.estMinutes} min · ${session.exercises.length} exercises`,
      status: doneToday ? 'done' : workoutNow ? 'now' : recovery ? 'info' : 'later',
      time: doneToday || workoutNow || recovery ? undefined : formatMinutes(workoutAt),
      onPress: () => navigation.navigate('Train'),
      action: doneToday || recovery ? undefined : workoutNow ? { label: 'Start', icon: 'play', onPress: startWorkout } : undefined,
      at: workoutAt,
    });

    // Water and small habits run all day; they sit at the end of the list.
    const waterDone = todayWater >= WATER_GOAL;
    rows.push({
      key: 'water',
      icon: 'water-outline',
      title: 'Water',
      detail: waterDone ? `${todayWater} glasses · goal reached` : `${todayWater} of ${WATER_GOAL} glasses`,
      status: waterDone ? 'done' : 'later',
      onPress: () => navigation.navigate('Habits'),
      action: waterDone ? undefined : { label: '1 glass', icon: 'add', onPress: () => logWater(t.today, todayWater + 1) },
      at: 2000,
    });
    const habitsDone = t.habits.filter(h => t.checkedToday.includes(h.key)).length;
    if (t.habits.length) {
      rows.push({
        key: 'habits',
        icon: 'checkmark-done-outline',
        title: 'Small habits',
        detail:
          habitsDone === t.habits.length
            ? 'All done today'
            : `${habitsDone} of ${t.habits.length} done · next: ${t.habits.find(h => !t.checkedToday.includes(h.key))?.title ?? ''}`,
        status: habitsDone === t.habits.length ? 'done' : 'later',
        onPress: () => navigation.navigate('Habits'),
        at: 2001,
      });
    }
    if (t.checkinDue) {
      rows.push({
        key: 'checkin',
        icon: 'scale-outline',
        title: 'Weekly check-in',
        detail: 'Weigh in and tell us how the week felt. We’ll adjust your plan.',
        status: 'now',
        onPress: () => setShowCheckin(true),
        action: { label: 'Start', onPress: () => setShowCheckin(true) },
        at: 2002,
      });
    }
    return rows.sort((a, b) => a.at - b.at);
  }, [t, profile, foodsByKey, slotLabels, now, todayWater, navigation, logWater]);

  const counted = plan.filter(countsTowardDay);
  const doneCount = counted.filter(i => i.status === 'done').length;
  const eaten = t.meals.totals.eaten;

  const dateLabel = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });

  // At most one message above the plan, most important first, so the screen never turns into a wall of cards.
  const notice =
    t.safety.level === 'consult' ? (
      <Banner tone="consult" title="Check with a doctor before pushing harder">
        Your plan is kept gentle and low-impact. Stop and seek medical help if you feel chest pain, faintness or unusual breathlessness.
      </Banner>
    ) : nudges.length ? (
      <NoticeCard
        icon="hand-left-outline"
        title={nudges.length === 1 ? `${nudges[0].fromName} nudged you 👋` : `${nudges.length} buddies nudged you 👋`}
        body={t.workout.doneToday ? 'You’ve already trained today. Show them your streak!' : 'Your workout is waiting. Even 20 minutes counts.'}
        action={t.workout.doneToday ? 'See buddies' : 'Let’s go'}
        onPress={() => {
          dismissNudges();
          navigation.navigate(t.workout.doneToday ? 'Buddies' : 'Train');
        }}
      />
    ) : t.daysAway >= WELCOME_BACK_AFTER_DAYS && !isDemo ? (
      <NoticeCard
        icon="sunny-outline"
        title="Welcome back!"
        body={`${t.daysAway} days off is normal. No need to catch up: just do one small thing today.`}
        action="Start easy"
        onPress={() => navigation.navigate('Train')}
      />
    ) : null;

  return (
    <Screen>
      <ScreenGuide guideKey="today" steps={GUIDES.today} />
      <GuideTarget id="today.header">
        <View style={styles.header}>
          <View style={styles.flex}>
            <AppText variant="small" color="textMuted">
              {dateLabel}
            </AppText>
            <AppText variant="title" numberOfLines={1}>
              {greeting()}
              {profile.displayName ? `, ${profile.displayName}` : ''}
            </AppText>
          </View>
          <View
            accessible
            accessibilityLabel={`${t.streak.days} day streak${t.streakOnHold ? ', waiting for a meal log' : ''}`}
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
      </GuideTarget>

      <ProgramStrip program={profile.program} progress={t.program} onPress={() => navigation.navigate('Programs')} />

      {isDemo ? (
        <Banner tone="info" title="You’re exploring a sample profile">
          <View style={styles.bannerAction}>
            <AppText variant="small">This is sample data. Make your own plan in about 2 minutes.</AppText>
            <Button label="Create my plan" variant="secondary" compact onPress={resetAll} />
          </View>
        </Banner>
      ) : null}

      {notice}

      <GuideTarget id="today.meal">
        <MealNowCard
          date={t.today}
          now={now}
          moment={t.moment}
          items={t.meals.items}
          slotLabels={slotLabels}
          onSwap={setSwapItem}
          onOther={setLogSlot}
        />
      </GuideTarget>

      <GuideTarget id="today.progress">
        <DaySummary
          done={doneCount}
          total={counted.length}
          onPress={() => navigation.navigate('Food')}
          stats={[
            { label: 'Calories', value: `${eaten.kcal.mid}`, target: `${t.targets.calories.mid}`, progress: eaten.kcal.mid / t.targets.calories.mid },
            { label: 'Protein', value: `${Math.round(eaten.proteinG.mid)}g`, target: `${t.targets.protein.mid}g`, progress: eaten.proteinG.mid / t.targets.protein.mid },
            { label: 'Water', value: `${todayWater}`, target: `${WATER_GOAL}`, progress: todayWater / WATER_GOAL },
          ]}
        />
      </GuideTarget>

      {t.fasting ? <FastingCard rule={t.fasting.rule} day={t.fasting.day} total={t.fasting.total} onManage={() => setShowFasting(true)} /> : null}
      <HealthCard profile={profile} date={t.today} />

      <SectionHeader
        title="Today’s plan"
        caption={
          t.streakOnHold
            ? 'Your streak is paused until you log the meals marked “Not logged”.'
            : 'Tap anything to log it or see more.'
        }
      />
      <GuideTarget id="today.plan">
        <DayPlan items={plan} />
      </GuideTarget>

      {t.proteinGap > 0 && t.proteinIdeas.length ? (
        <Card tone="accentSoft">
          <View style={styles.noticeRow}>
            <Ionicons name="nutrition-outline" size={22} color={c.accent} />
            <View style={styles.flex}>
              <AppText variant="bodyStrong">Your plan is {t.proteinGap} g short on protein</AppText>
              <AppText variant="small" color="textMuted">
                Easy fix: add{' '}
                {t.proteinIdeas
                  .slice(0, 2)
                  .map(i => shortFoodName(foodsByKey[i.foodKey]?.name ?? i.foodKey).toLowerCase())
                  .join(' or ')}
                .
              </AppText>
            </View>
          </View>
          <Button label="Add to my day" compact variant="secondary" icon="add" onPress={() => setAddSlot(nowSlot)} />
        </Card>
      ) : null}

      <TipCard tip={tipForDate(t.today)} onMore={() => navigation.navigate('Coach')} />

      <ShortcutRow
        items={[
          ...(!isDemo ? [{ key: 'buddies', icon: 'people-outline' as const, label: 'Buddies', onPress: () => navigation.navigate('Buddies') }] : []),
          { key: 'report', icon: 'stats-chart-outline', label: 'Week report', onPress: () => setShowReport(true) },
          { key: 'history', icon: 'calendar-outline', label: 'History', onPress: () => navigation.navigate('History') },
          { key: 'coach', icon: 'chatbubble-ellipses-outline', label: 'Ask coach', onPress: () => navigation.navigate('Coach') },
        ]}
      />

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
      <WeeklyReportSheet visible={showReport} profile={profile} streakDays={t.streak.days} onClose={() => setShowReport(false)} />

      <AppText variant="caption" color="textMuted" align="center">
        Food numbers are estimates for typical home portions. Not medical advice.
      </AppText>
    </Screen>
  );
}

function NoticeCard({
  icon,
  title,
  body,
  action,
  onPress,
}: {
  icon: 'hand-left-outline' | 'sunny-outline';
  title: string;
  body: string;
  action: string;
  onPress: () => void;
}) {
  const c = useColors();
  return (
    <Card tone="accentSoft">
      <View style={styles.noticeRow}>
        <Ionicons name={icon} size={22} color={c.accent} />
        <View style={styles.flex}>
          <AppText variant="bodyStrong">{title}</AppText>
          <AppText variant="small" color="textMuted">
            {body}
          </AppText>
        </View>
      </View>
      <Button label={action} compact icon="arrow-forward" onPress={onPress} />
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
  streakChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.md,
    height: 36,
    borderRadius: radius.pill,
  },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  bannerAction: { gap: space.md, alignItems: 'flex-start' },
  noticeRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, marginBottom: space.md },
});
