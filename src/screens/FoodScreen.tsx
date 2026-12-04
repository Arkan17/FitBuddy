import { useNavigation } from '@react-navigation/native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useCatalog } from '@/catalog/catalog-store';
import {
  AppText,
  BentoRow,
  Button,
  ProgressBar,
  Screen,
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
import { GuideTarget, ScreenGuide } from '@/features/guide/Guide';
import { FoodSkeleton } from '@/features/skeletons/ScreenSkeletons';
import { GUIDES } from '@/features/guide/steps';
import { DayPicker, dayLabel } from '@/features/common/DayPicker';
import { AddFoodSheet } from '@/features/meals/AddFoodSheet';
import { MealChecklist } from '@/features/meals/MealChecklist';
import { ShoppingListSheet } from '@/features/meals/ShoppingListSheet';
import { useDayMeals } from '@/features/meals/use-day-meals';
import { AddFoodTile } from '@/features/today/bento';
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
  const [showFasting, setShowFasting] = useState(false);
  const [showAllKitchen, setShowAllKitchen] = useState(false);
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
      <ScreenGuide guideKey="food" steps={GUIDES.food} />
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
                of {totals.planned.kcal.mid} kcal planned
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
            {eatenCount} of {activeCount} items eaten{isToday ? ' today' : ''}
          </AppText>
        </Tile>
      </GuideTarget>

      <GuideTarget id="food.tools" style={styles.stack}>
        <BentoRow>
          <Tile
            onPress={() => navigation.navigate('FamilyKitchen')}
            accessibilityLabel="Family kitchen"
          >
            <TileHead icon="people" label="Family" color="primary" chevron />
            <AppText variant="heading">Family kitchen</AppText>
            <AppText variant="caption" color="textMuted">
              {familyCount
                ? `How much to cook for ${familyCount + 1}`
                : 'One pot, everyone’s portion'}
            </AppText>
          </Tile>
          <Tile
            tone={fastingToday ? 'accentSoft' : 'surface'}
            onPress={() => setShowFasting(true)}
            accessibilityLabel="Vrat and roza mode"
          >
            <TileHead icon="moon" label="Fasting" color="accent" chevron />
            <AppText variant="heading">Vrat & roza</AppText>
            <AppText variant="caption" color="textMuted">
              {fastingToday
                ? `${fastingToday.label} is on`
                : upcoming
                ? `${upcoming.label} coming up`
                : 'Navratri, Ramadan, Ekadashi…'}
            </AppText>
          </Tile>
        </BentoRow>
        <BentoRow>
          <Tile
            onPress={() => setShowShoppingList(true)}
            accessibilityLabel="Mandi list"
          >
            <TileHead icon="cart" label="Shopping" color="primary" chevron />
            <AppText variant="heading">Mandi list</AppText>
            <AppText variant="caption" color="textMuted">
              What to buy for this week’s meals
            </AppText>
          </Tile>
          <AddFoodTile onPress={() => setShowAddFood(true)} />
        </BentoRow>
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

      {/* Your kitchen: a short preview; the full list on request. */}
      <Tile>
        <TileHead
          icon="home"
          label={`Your kitchen · ${kitchen.length} foods`}
          color="primary"
        />
        {shownKitchen.map(key => {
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
        })}
        {kitchen.length > KITCHEN_PREVIEW ? (
          <Button
            label={showAllKitchen ? 'Show less' : `Show all ${kitchen.length}`}
            variant="ghost"
            compact
            onPress={() => setShowAllKitchen(v => !v)}
          />
        ) : null}
        <AppText variant="caption" color="textMuted">
          Typical home portions. Real values vary with recipe and oil.
        </AppText>
      </Tile>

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
});
