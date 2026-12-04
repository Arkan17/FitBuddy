import { useNavigation } from '@/navigation/nav';
import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useCatalog } from '@/catalog/catalog-store';
import {
  AppText,
  Button,
  Card,
  ProgressBar,
  Screen,
  SectionHeader,
  Tile,
  TileHead,
  space,
  useColors,
  useWarmup,
} from '@/design';
import { FASTING_RULES, isFastingDay } from '@/domain/fasting';
import { estimateItem } from '@/domain/nutrition';
import type { Profile } from '@/domain/profile';
import { toISODate } from '@/domain/streaks';
import { lowGiSwaps } from '@/domain/womens-health';
import { FastingSheet } from '@/features/fasting/FastingSheet';
import { GuideTarget } from '@/features/guide/Guide';
import { FoodSkeleton } from '@/features/skeletons/ScreenSkeletons';
import { DayPicker, dayLabel } from '@/features/common/DayPicker';
import { AddFoodSheet } from '@/features/meals/AddFoodSheet';
import { MealChecklist } from '@/features/meals/MealChecklist';
import { ShoppingListSheet } from '@/features/meals/ShoppingListSheet';
import { useIsPro } from '@/features/premium/use-premium';
import { useDayMeals } from '@/features/meals/use-day-meals';
import { ShortcutRow } from '@/features/today/DayPlan';
import type { TabScreenProps } from '@/navigation/types';
import { useAppStore } from '@/store/app-store';

export function FoodScreen() {
  const profile = useAppStore(s => s.profile);
  const warming = useWarmup('food');
  if (!profile) return null;
  if (warming) {
    return <FoodSkeleton />;
  }
  return <Food profile={profile} />;
}

function Food({ profile }: { profile: Profile }) {
  const c = useColors();
  const { foodsByKey } = useCatalog();
  const today = toISODate(new Date());
  // Earlier days can be opened to log or fix what was eaten.
  const [date, setDate] = useState(today);
  const isToday = date === today;
  const { items, totals } = useDayMeals(profile, date);
  const eatenCount = items.filter(i => i.status === 'eaten').length;
  const [showAddFood, setShowAddFood] = useState(false);
  const [showShoppingList, setShowShoppingList] = useState(false);
  const isPro = useIsPro();
  const [showFasting, setShowFasting] = useState(false);
  const [showAllKitchen, setShowAllKitchen] = useState(false);
  const [showKitchen, setShowKitchen] = useState(false);
  const navigation = useNavigation<TabScreenProps<'Food'>['navigation']>();
  const familyCount = useAppStore(s => s.family.length);
  const fastingToday = isFastingDay(profile.fasting, date)
    ? FASTING_RULES[profile.fasting.mode]
    : undefined;
  const upcoming =
    profile.fasting && profile.fasting.startDate > today
      ? FASTING_RULES[profile.fasting.mode]
      : undefined;

  const activeCount = items.filter(i => i.status !== 'skipped').length;
  const giSwaps = lowGiSwaps(
    profile.conditions ?? [],
    items.filter(i => i.status === 'pending').map(i => i.foodKey),
    key => !!foodsByKey[key],
  );
  const kitchen = profile.householdFoods.filter(key => foodsByKey[key]);
  const shownKitchen = showAllKitchen
    ? kitchen
    : kitchen.slice(0, KITCHEN_PREVIEW);

  return (
    <Screen>
      <GuideTarget id="food.header">
        <View style={styles.headerRow}>
          <AppText variant="title">Food</AppText>
          <Button
            label="Add food"
            icon="add"
            compact
            variant="secondary"
            onPress={() => setShowAddFood(true)}
          />
        </View>
      </GuideTarget>

      <GuideTarget id="food.days">
        <DayPicker value={date} today={today} onChange={setDate} />
      </GuideTarget>

      <GuideTarget id="food.summary">
        <Tile tone="hero">
          <TileHead
            icon="restaurant"
            label={isToday ? 'Today so far' : dayLabel(date, today)}
            color="onHeroMuted"
          />
          <View style={styles.metrics}>
            <View style={styles.metric}>
              <AppText variant="metric" color="onHero">
                {totals.eaten.kcal.mid}
              </AppText>
              <AppText variant="caption" color="onHeroMuted">
                of {totals.planned.kcal.mid} kcal
              </AppText>
            </View>
            <View style={styles.metric}>
              <AppText variant="metric" color="onHero">
                {Math.round(totals.eaten.proteinG.mid)}g
              </AppText>
              <AppText variant="caption" color="onHeroMuted">
                of {Math.round(totals.planned.proteinG.mid)} g protein
              </AppText>
            </View>
          </View>
          <ProgressBar
            value={activeCount ? eatenCount / activeCount : 0}
            color="accent"
          />
          <AppText variant="caption" color="onHeroMuted">
            {eatenCount} of {activeCount} foods eaten{isToday ? ' today' : ''}
          </AppText>
        </Tile>
      </GuideTarget>

      {giSwaps.length ? (
        <Tile tone="primarySoft">
          <TileHead
            icon="swap-horizontal"
            label="Steadier blood sugar"
            color="primary"
          />
          {giSwaps.map(sw => (
            <AppText key={sw.from} variant="small">
              {foodsByKey[sw.from].name} → {foodsByKey[sw.to].name}
            </AppText>
          ))}
          <AppText variant="caption" color="textMuted">
            Slower-digesting swaps for today’s plan. Tap “Didn’t eat” on an item
            below to pick a swap.
          </AppText>
        </Tile>
      ) : null}

      <GuideTarget id="food.plan" style={styles.stack}>
        <MealChecklist
          profile={profile}
          date={date}
          items={items}
          slotLabels={fastingToday?.slotLabels}
        />
      </GuideTarget>

      <SectionHeader title="Kitchen helpers" />
      <ShortcutRow
        items={[
          {
            key: 'family',
            icon: 'people-outline',
            label: familyCount ? `Cook for ${familyCount + 1}` : 'Family kitchen',
            onPress: () => navigation.navigate('FamilyKitchen'),
          },
          {
            key: 'fasting',
            icon: 'moon-outline',
            label: fastingToday ? `${fastingToday.label} on` : upcoming ? `${upcoming.label} soon` : 'Vrat & roza',
            onPress: () => setShowFasting(true),
          },
          { key: 'shopping', icon: 'cart-outline', label: 'Mandi list', onPress: () => (isPro ? setShowShoppingList(true) : navigation.navigate('Premium', { feature: 'shopping_list' })) },
          { key: 'add', icon: 'add-circle-outline', label: 'Add food', onPress: () => setShowAddFood(true) },
        ]}
      />

      {/* Calories in the foods they cook at home: collapsed until asked for. */}
      <Card>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: showKitchen }}
          onPress={() => setShowKitchen(v => !v)}
          style={styles.kitchenHead}>
          <Ionicons name="home-outline" size={20} color={c.primary} />
          <View style={styles.flex}>
            <AppText variant="bodyStrong">How much is in your food?</AppText>
            <AppText variant="small" color="textMuted">
              Calories and protein in the {kitchen.length} foods you cook at home
            </AppText>
          </View>
          <Ionicons name={showKitchen ? 'chevron-up' : 'chevron-down'} size={18} color={c.textMuted} />
        </Pressable>
        {showKitchen ? shownKitchen.map(key => {
          const food = foodsByKey[key];
          const e = estimateItem(
            { foodKey: key, unitKey: food.units[0].key, quantity: 1 },
            foodsByKey,
          );
          return (
            <View key={key} style={[styles.row, { borderTopColor: c.border }]}>
              <View style={styles.flex}>
                <AppText variant="bodyStrong" numberOfLines={1}>
                  {food.name}
                </AppText>
                <AppText variant="caption" color="textMuted">
                  {food.units[0].label}
                </AppText>
              </View>
              <View style={styles.values}>
                <AppText variant="small">
                  {e.kcal.low}–{e.kcal.high} kcal
                </AppText>
                <AppText variant="small" color="protein">
                  {e.proteinG.low}–{e.proteinG.high} g
                </AppText>
              </View>
            </View>
          );
        }) : null}
        {showKitchen && kitchen.length > KITCHEN_PREVIEW ? (
          <Button
            label={showAllKitchen ? 'Show less' : `Show all ${kitchen.length}`}
            variant="ghost"
            compact
            onPress={() => setShowAllKitchen(v => !v)}
          />
        ) : null}
        {showKitchen ? (
          <AppText variant="caption" color="textMuted">
            Typical home portions. Real values vary with recipe and oil.
          </AppText>
        ) : null}
      </Card>

      <AddFoodSheet
        visible={showAddFood}
        date={date}
        onClose={() => setShowAddFood(false)}
      />
      <ShoppingListSheet
        visible={showShoppingList}
        profile={profile}
        onClose={() => setShowShoppingList(false)}
      />
      <FastingSheet
        visible={showFasting}
        profile={profile}
        onClose={() => setShowFasting(false)}
      />
    </Screen>
  );
}

const KITCHEN_PREVIEW = 4;

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  stack: { gap: space.lg },
  metrics: { flexDirection: 'row', gap: space.lg },
  metric: { flex: 1, gap: space.xxs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingTop: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  flex: { flex: 1 },
  values: { alignItems: 'flex-end', gap: space.xxs },
  kitchenHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
});
