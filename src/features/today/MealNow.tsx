import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  AppState,
  Easing,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';

import { useCatalog } from '@/catalog/catalog-store';
import type { MealSlot } from '@/catalog/types';
import {
  AppText,
  Button,
  ChoiceCard,
  Sheet,
  radius,
  space,
  useColors,
  useReduceMotion,
} from '@/design';
import { formatQuantity } from '@/domain/foods';
import type { MealPlanItem } from '@/domain/meal-plan';
import { formatMinutes, minutesOf, type MealMoment } from '@/domain/meal-time';
import { estimateItem, estimateMeal } from '@/domain/nutrition';
import type { ISODate } from '@/domain/streaks';
import { SLOT_META } from '@/features/meals/MealChecklist';
import { useAppStore } from '@/store/app-store';

/** Minutes after midnight, refreshed every minute and when the app comes back to the foreground. */
export function useMealClock(): number {
  const [now, setNow] = useState(() => minutesOf(new Date()));
  useEffect(() => {
    const tick = () => setNow(minutesOf(new Date()));
    const timer = setInterval(tick, 60_000);
    const sub = AppState.addEventListener(
      'change',
      s => s === 'active' && tick(),
    );
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);
  return now;
}

type SlotLabels = Partial<Record<MealSlot, string>> | undefined;
const slotName = (slot: MealSlot, labels: SlotLabels) =>
  labels?.[slot] ?? SLOT_META[slot].label;

const MOOD: Record<
  MealSlot,
  { icon: 'sunny' | 'restaurant' | 'cafe' | 'moon'; hello: string }
> = {
  breakfast: { icon: 'sunny', hello: 'Start the day right' },
  lunch: { icon: 'restaurant', hello: 'Refuel for the afternoon' },
  snack: { icon: 'cafe', hello: 'A small bite keeps hunger in check' },
  dinner: { icon: 'moon', hello: 'Keep it light, sleep better' },
};

interface MealNowProps {
  date: ISODate;
  now: number;
  moment: MealMoment;
  items: MealPlanItem[];
  slotLabels?: SlotLabels;
  /** "Didn't eat this" on one item: opens the reason → alternatives flow. */
  onSwap: (item: MealPlanItem) => void;
  /** Ate something different or skipped the whole meal. */
  onOther: (slot: MealSlot) => void;
}

/** The time-aware hero: what meal it is, what to eat from the plan, and "have you eaten?". */
export function MealNowCard({
  date,
  now,
  moment,
  items,
  slotLabels,
  onSwap,
  onOther,
}: MealNowProps) {
  const c = useColors();
  const { foodsByKey } = useCatalog();
  const setMealStatus = useAppStore(s => s.setMealStatus);

  if (moment.kind === 'done') {
    const eaten = estimateMeal(
      items.filter(i => i.status === 'eaten'),
      foodsByKey,
    );
    const pending = items.some(i => i.status === 'pending');
    return (
      <View style={[styles.card, { backgroundColor: c.hero }]}>
        <Header
          c={c}
          overline={`${formatMinutes(now)} · Kitchen closed`}
          icon="moon"
        />
        <AppText variant="title" color="onHero">
          {pending ? 'Finish today’s log' : 'That’s a wrap for today'}
        </AppText>
        <AppText variant="body" color="onHeroMuted">
          {pending
            ? 'Some meals are still unlogged. Mark them below before bed so tomorrow’s plan stays accurate.'
            : `About ${eaten.kcal.mid} kcal and ${Math.round(
                eaten.proteinG.mid,
              )} g protein today. Sleep well, tomorrow’s plan is ready.`}
        </AppText>
      </View>
    );
  }

  const { slot, start, end } = moment.window;
  const inSlot = items.filter(i => i.slot === slot);
  const pending = inSlot.filter(i => i.status === 'pending');
  const name = slotName(slot, slotLabels);
  const isNow = moment.kind === 'now';
  const allLogged = isNow && pending.length === 0;
  const plate = estimateMeal(
    inSlot.filter(i => i.status !== 'skipped'),
    foodsByKey,
  );
  const eatAll = () => pending.forEach(i => setMealStatus(date, i.id, 'eaten'));

  return (
    <View style={[styles.card, { backgroundColor: c.hero }]}>
      <Header
        c={c}
        overline={
          isNow
            ? `${formatMinutes(now)} · ${name} time`
            : `Next · ${name} at ${formatMinutes(start)}`
        }
        icon={MOOD[slot].icon}
      />
      <View style={styles.gapXs}>
        <AppText variant="title" color="onHero">
          {allLogged
            ? `${name} logged`
            : isNow
            ? `Have you eaten ${name.toLowerCase()}?`
            : `${name} is coming up`}
        </AppText>
        <AppText variant="small" color="onHeroMuted">
          {allLogged
            ? 'Nicely done. We’ll remind you when the next meal is due.'
            : isNow
            ? `${MOOD[slot].hello}. Eat by ${formatMinutes(
                end,
              )}. Here’s your plate:`
            : `Here’s what your plan has for ${name.toLowerCase()}. About ${
                plate.kcal.mid
              } kcal · ${Math.round(plate.proteinG.mid)} g protein`}
        </AppText>
      </View>

      <View style={styles.plate}>
        {inSlot.map(item => (
          <PlateRow
            key={item.id}
            date={date}
            item={item}
            canAct={isNow}
            onSwap={onSwap}
          />
        ))}
      </View>

      {isNow && !allLogged ? (
        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            onPress={eatAll}
            style={({ pressed }) => [
              styles.primary,
              { backgroundColor: c.heroAccent, opacity: pressed ? 0.9 : 1 },
            ]}
          >
            <Ionicons name="checkmark-circle" size={20} color={c.hero} />
            <AppText variant="bodyStrong" style={{ color: c.hero }}>
              {pending.length === inSlot.length
                ? 'Yes, ate all of it'
                : 'Ate the rest'}
            </AppText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => onOther(slot)}
            style={({ pressed }) => [
              styles.secondary,
              { borderColor: c.onHeroMuted, opacity: pressed ? 0.8 : 1 },
            ]}
          >
            <AppText variant="bodyStrong" color="onHero">
              No / something else
            </AppText>
          </Pressable>
        </View>
      ) : null}
      {isNow && !allLogged ? (
        <AppText variant="caption" color="onHeroMuted">
          Ate only part of it? Tick items one by one, or tap “Swap” to get an
          alternative.
        </AppText>
      ) : null}
    </View>
  );
}

function Header({
  c,
  overline,
  icon,
}: {
  c: ReturnType<typeof useColors>;
  overline: string;
  icon: (typeof MOOD)[MealSlot]['icon'];
}) {
  return (
    <View style={styles.header}>
      <AppText variant="overline" color="heroAccent" style={styles.flex}>
        {overline}
      </AppText>
      <View style={styles.moodIcon}>
        <Ionicons name={icon} size={20} color={c.heroAccent} />
      </View>
    </View>
  );
}

function PlateRow({
  date,
  item,
  canAct,
  onSwap,
}: {
  date: ISODate;
  item: MealPlanItem;
  canAct: boolean;
  onSwap: (i: MealPlanItem) => void;
}) {
  const c = useColors();
  const { foodsByKey } = useCatalog();
  const setMealStatus = useAppStore(s => s.setMealStatus);
  const food = foodsByKey[item.foodKey];
  if (!food) return null;
  const est = estimateItem(item, foodsByKey);
  const eaten = item.status === 'eaten';
  const skipped = item.status === 'skipped';

  return (
    <View style={styles.row}>
      {canAct && !skipped ? (
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: eaten }}
          accessibilityLabel={`Ate ${food.name} now`}
          hitSlop={8}
          onPress={() =>
            setMealStatus(date, item.id, eaten ? 'pending' : 'eaten')
          }
        >
          <Ionicons
            name={eaten ? 'checkmark-circle' : 'ellipse-outline'}
            size={24}
            color={eaten ? c.heroAccent : c.onHeroMuted}
          />
        </Pressable>
      ) : (
        <Ionicons
          name={
            skipped
              ? 'close-circle'
              : eaten
              ? 'checkmark-circle'
              : 'restaurant-outline'
          }
          size={20}
          color={eaten ? c.heroAccent : c.onHeroMuted}
        />
      )}
      <View style={styles.flex}>
        <AppText
          variant="bodyStrong"
          color={skipped ? 'onHeroMuted' : 'onHero'}
          style={skipped && styles.struck}
        >
          {formatQuantity(item.quantity)} × {food.name}
        </AppText>
        <AppText variant="caption" color="onHeroMuted">
          {est.kcal.mid} kcal · {Math.round(est.proteinG.mid)} g protein
        </AppText>
      </View>
      {canAct && item.status === 'pending' ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Swap ${food.name}`}
          hitSlop={8}
          onPress={() => onSwap(item)}
          style={styles.swap}
        >
          <Ionicons name="swap-horizontal" size={14} color={c.onHero} />
          <AppText variant="caption" color="onHero">
            Swap
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Missed-log warning
// ---------------------------------------------------------------------------

/** Pulsing alert for meals whose time has passed without a log. Streak progress waits until they're logged. */
export function MissedLogAlert({
  slots,
  slotLabels,
  streakDays,
  onLog,
}: {
  slots: MealSlot[];
  slotLabels?: SlotLabels;
  streakDays: number;
  onLog: (slot: MealSlot) => void;
}) {
  const c = useColors();
  const reduceMotion = useReduceMotion();
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduceMotion) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 650,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 650,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, reduceMotion]);

  const names = slots.map(s => slotName(s, slotLabels).toLowerCase());
  const list =
    names.length > 1
      ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
      : names[0];

  return (
    <View
      accessibilityRole="alert"
      style={[
        styles.alert,
        { backgroundColor: c.dangerSoft, borderColor: c.danger },
      ]}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          styles.alertGlow,
          { borderColor: c.danger, opacity: pulse },
        ]}
      />
      <View style={styles.alertHead}>
        <Animated.View
          style={{
            transform: [
              {
                scale: pulse.interpolate({
                  inputRange: [0, 1],
                  outputRange: [1, 1.18],
                }),
              },
            ],
          }}
        >
          <Ionicons name="warning" size={24} color={c.danger} />
        </Animated.View>
        <View style={styles.flex}>
          <AppText variant="bodyStrong" color="danger">
            You haven’t logged {list} yet
          </AppText>
          <AppText variant="small">
            One missed log throws off today’s totals and tomorrow’s plan.{' '}
            {streakDays > 0
              ? `Your ${streakDays}-day streak is on hold until you log it.`
              : 'Your streak can’t start until you log it.'}
          </AppText>
        </View>
      </View>
      <View style={styles.alertActions}>
        {slots.map(s => (
          <Button
            key={s}
            label={`Log ${slotName(s, slotLabels).toLowerCase()}`}
            compact
            icon="create-outline"
            onPress={() => onLog(s)}
          />
        ))}
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// First-day catch-up
// ---------------------------------------------------------------------------

/**
 * For someone who just joined: meals that passed before they started aren't "missed". Greets them,
 * points at the meal that's next, and offers (never demands) to log what they already ate.
 */
export function WelcomeMealsCard({
  name,
  now,
  moment,
  slots,
  slotLabels,
  onLog,
  onDismiss,
}: {
  name?: string;
  now: number;
  moment: MealMoment;
  slots: MealSlot[];
  slotLabels?: SlotLabels;
  onLog: (slot: MealSlot) => void;
  onDismiss: () => void;
}) {
  const c = useColors();
  const names = slots.map(s => slotName(s, slotLabels).toLowerCase());
  const list =
    names.length > 1
      ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
      : names[0];
  const upNext =
    moment.kind === 'done'
      ? 'The kitchen’s closed for today. Tomorrow your plan starts fresh from breakfast.'
      : moment.kind === 'now'
      ? `It’s ${slotName(
          moment.window.slot,
          slotLabels,
        ).toLowerCase()} time at ${formatMinutes(
          now,
        )}. Your plate is ready below.`
      : `${slotName(
          moment.window.slot,
          slotLabels,
        )} is coming up at ${formatMinutes(
          moment.window.start,
        )}. Your plate is ready below.`;

  return (
    <View style={[styles.welcome, { backgroundColor: c.primarySoft }]}>
      <View style={styles.alertHead}>
        <Ionicons name="hand-right-outline" size={24} color={c.primary} />
        <View style={[styles.flex, styles.gapXs]}>
          <AppText variant="heading">Hey {name || 'there'} 👋</AppText>
          <AppText variant="small">{upNext}</AppText>
          <AppText variant="small" color="textMuted">
            Your {list} time already passed today. Had something? Tell us what
            you ate so today’s numbers are right. If not, no worries.
          </AppText>
        </View>
      </View>
      <View style={styles.alertActions}>
        {slots.map(s => (
          <Button
            key={s}
            label={`What I ate for ${slotName(s, slotLabels).toLowerCase()}`}
            compact
            variant="secondary"
            icon="create-outline"
            onPress={() => onLog(s)}
          />
        ))}
        <Button
          label="Skip for today"
          compact
          variant="ghost"
          onPress={onDismiss}
        />
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Quick log for a whole meal
// ---------------------------------------------------------------------------

/** Log a whole meal in one tap: as planned, something different, or skipped (with a reason). */
export function LogMealSheet({
  slot,
  date,
  items,
  slotLabels,
  onClose,
  onAteOther,
}: {
  slot: MealSlot | null;
  date: ISODate;
  items: MealPlanItem[];
  slotLabels?: SlotLabels;
  onClose: () => void;
  onAteOther: (slot: MealSlot) => void;
}) {
  const { skipReasons } = useCatalog();
  const setMealStatus = useAppStore(s => s.setMealStatus);
  const [askingWhy, setAskingWhy] = useState(false);

  const close = () => {
    setAskingWhy(false);
    onClose();
  };
  if (!slot) return null;
  const name = slotName(slot, slotLabels);
  const pending = items.filter(i => i.slot === slot && i.status === 'pending');
  const markAll = (status: 'eaten' | 'skipped', reason?: string) => {
    pending.forEach(i => setMealStatus(date, i.id, status, reason));
    close();
  };

  return (
    <Sheet
      visible
      onClose={close}
      title={
        askingWhy
          ? `Why did you skip ${name.toLowerCase()}?`
          : `What happened at ${name.toLowerCase()}?`
      }
      subtitle={
        askingWhy
          ? 'No judgement. It helps us plan better meals for you.'
          : 'Be honest. An accurate log is what makes the plan work.'
      }
    >
      {askingWhy ? (
        <>
          {skipReasons
            .filter(r => r.strategy !== 'ate_outside')
            .map(r => (
              <ChoiceCard
                key={r.key}
                title={r.label}
                selected={false}
                onPress={() => markAll('skipped', r.key)}
              />
            ))}
          <Button
            label="Back"
            variant="ghost"
            compact
            onPress={() => setAskingWhy(false)}
          />
        </>
      ) : (
        <>
          <ChoiceCard
            icon="checkmark-circle-outline"
            title="Ate it as planned"
            description="Marks everything on the plate as eaten"
            selected={false}
            onPress={() => markAll('eaten')}
          />
          <ChoiceCard
            icon="fast-food-outline"
            title="Ate something different"
            description="Pick what you actually had so totals stay right"
            selected={false}
            onPress={() => {
              pending.forEach(i =>
                setMealStatus(date, i.id, 'skipped', 'ate_outside'),
              );
              close();
              onAteOther(slot);
            }}
          />
          <ChoiceCard
            icon="close-circle-outline"
            title="Skipped this meal"
            description="We’ll balance it across the rest of your day"
            selected={false}
            onPress={() => setAskingWhy(true)}
          />
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gapXs: { gap: space.xs },
  card: {
    borderRadius: radius.xl,
    padding: space.xl,
    gap: space.lg,
    overflow: 'hidden',
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  moodIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  plate: {
    borderRadius: radius.lg,
    padding: space.md,
    gap: space.md,
    backgroundColor: 'rgba(255,255,255,0.07)',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  struck: { textDecorationLine: 'line-through' },
  swap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  actions: { gap: space.sm },
  primary: {
    minHeight: 52,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  secondary: {
    minHeight: 48,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alert: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: space.lg,
    gap: space.md,
    overflow: 'hidden',
  },
  alertGlow: { borderRadius: radius.lg, borderWidth: 3 },
  welcome: { borderRadius: radius.lg, padding: space.lg, gap: space.md },
  alertHead: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  alertActions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
