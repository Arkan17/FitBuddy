import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { useCatalog } from '@/catalog/catalog-store';
import type { Food, MealSlot } from '@/catalog/types';
import {
  AppText,
  Button,
  Card,
  Chip,
  Field,
  Sheet,
  Stepper,
  radius,
  space,
  useColors,
} from '@/design';
import {
  DISH_KINDS,
  PORTIONS,
  estimateFood,
  type DishKind,
  type PortionSize,
} from '@/domain/food-estimate';
import {
  CUSTOM_FOOD_PREFIX,
  savedMealTotals,
  type CustomFood,
} from '@/domain/foods';
import type { MealPlanItem } from '@/domain/meal-plan';
import { addDays, toISODate, type ISODate } from '@/domain/streaks';
import { dayLabel } from '@/features/common/DayPicker';
import { SLOT_META } from '@/features/meals/MealChecklist';
import { newId } from '@/services/sync';
import { useAppStore } from '@/store/app-store';

const SLOTS: MealSlot[] = ['breakfast', 'lunch', 'snack', 'dinner'];
// Stable fallback: a fresh [] in a store selector re-renders forever.
const NO_ITEMS: MealPlanItem[] = [];

type Filter = 'all' | 'mine' | 'outside';
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'mine', label: 'My foods & meals' },
  { key: 'outside', label: 'Eating out' },
];

interface Props {
  visible: boolean;
  date: ISODate;
  onClose: () => void;
  /** Meal to log into when the sheet opens. */
  initialSlot?: MealSlot;
}

const isCustom = (f: Food) => f.key.startsWith(CUSTOM_FOOD_PREFIX);
const customId = (f: Food) => f.key.slice(CUSTOM_FOOD_PREFIX.length);

export function AddFoodSheet({
  visible,
  date,
  onClose,
  initialSlot = 'lunch',
}: Props) {
  const c = useColors();
  const catalog = useCatalog();
  const addCustomMealItem = useAppStore(s => s.addCustomMealItem);
  const repeatMeal = useAppStore(s => s.repeatMeal);
  const customFoods = useAppStore(s => s.customFoods);
  const saveCustomFood = useAppStore(s => s.saveCustomFood);
  const removeCustomFood = useAppStore(s => s.removeCustomFood);
  const existingItems = useAppStore(s => s.mealPlans[date] ?? NO_ITEMS);
  const yesterday = addDays(date, -1);
  const yesterdayItems = useAppStore(s => s.mealPlans[yesterday] ?? NO_ITEMS);

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [selectedSlot, setSelectedSlot] = useState<MealSlot>('lunch');
  const [selectedFood, setSelectedFood] = useState<Food | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [mode, setMode] = useState<'pick' | 'create' | 'saveMeal'>('pick');

  useEffect(() => {
    if (visible) {
      setSelectedSlot(initialSlot);
      setMode('pick');
    }
  }, [visible, initialSlot]);

  const filteredFoods = useMemo(() => {
    const q = query.toLowerCase().trim();
    const pool =
      filter === 'mine'
        ? catalog.customFoods
        : filter === 'outside'
        ? catalog.foods.filter(f => f.category === 'outside')
        : [...catalog.customFoods, ...catalog.foods];
    if (!q) return pool.slice(0, filter === 'all' ? 8 : 30);
    return pool
      .filter(
        f =>
          f.name.toLowerCase().includes(q) ||
          f.category.toLowerCase().includes(q),
      )
      .slice(0, 15);
  }, [query, filter, catalog.foods, catalog.customFoods]);

  const eatenAt = (items: MealPlanItem[]) =>
    items.filter(
      i =>
        i.slot === selectedSlot &&
        i.status === 'eaten' &&
        catalog.foodsByKey[i.foodKey],
    );
  const yesterdayMeal = eatenAt(yesterdayItems);
  const thisMeal = eatenAt(existingItems);
  const slotName = SLOT_META[selectedSlot].label.toLowerCase();

  const close = () => {
    setSelectedFood(null);
    setQuery('');
    setQuantity(1);
    setMode('pick');
    onClose();
  };

  const nextPosition = () =>
    existingItems
      .filter(i => i.slot === selectedSlot)
      .reduce((m, i) => Math.max(m, i.position), 0) + 1;

  const handleAdd = () => {
    if (!selectedFood) return;
    const saved = isCustom(selectedFood)
      ? customFoods.find(f => f.id === customId(selectedFood))
      : undefined;
    const now = new Date().toISOString();
    // A saved meal goes in as its foods, so each one can still be adjusted or skipped.
    const lines = saved?.items?.length
      ? saved.items.map(i => ({
          ...i,
          quantity: Math.round(i.quantity * quantity * 10) / 10,
        }))
      : [
          {
            foodKey: selectedFood.key,
            unitKey: selectedFood.units[0].key,
            quantity,
          },
        ];
    const start = nextPosition();
    lines
      .filter(l => catalog.foodsByKey[l.foodKey])
      .forEach((l, n) =>
        addCustomMealItem(date, {
          id: newId(),
          date,
          slot: selectedSlot,
          position: start + n,
          foodKey: l.foodKey,
          unitKey: l.unitKey,
          quantity: Math.min(20, Math.max(0.5, l.quantity)),
          status: 'eaten',
          updatedAt: now,
        }),
      );
    close();
  };

  const handleRepeat = () => {
    repeatMeal(yesterday, date, selectedSlot);
    close();
  };

  const confirmRemove = (f: Food) =>
    Alert.alert(
      `Delete “${f.name}”?`,
      'Days you already logged it keep their totals in your backup.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => removeCustomFood(customId(f)),
        },
      ],
    );

  return (
    <Sheet
      visible={visible}
      onClose={close}
      title={
        mode === 'create'
          ? 'Add your own food'
          : mode === 'saveMeal'
          ? 'Save as a meal'
          : 'Add to your food log'
      }
      subtitle={
        mode === 'create'
          ? 'For a dish that isn’t in the list. Just tell us what it is, and we’ll estimate the calories and protein.'
          : mode === 'saveMeal'
          ? `Log this ${slotName} again in one tap.`
          : `${dayLabel(
              date,
              toISODate(new Date()),
            )} · log anything you ate at home or outside.`
      }
    >
      {mode === 'create' ? (
        <CustomFoodForm
          onCancel={() => setMode('pick')}
          onSave={food => {
            saveCustomFood(food);
            setMode('pick');
            setFilter('mine');
          }}
          defaultSlot={selectedSlot}
        />
      ) : mode === 'saveMeal' ? (
        <SaveMealForm
          items={thisMeal}
          slot={selectedSlot}
          onCancel={() => setMode('pick')}
          onSave={food => {
            saveCustomFood(food);
            close();
          }}
        />
      ) : (
        <>
          <View style={styles.chipsRow}>
            {SLOTS.map(slot => (
              <Chip
                key={slot}
                label={SLOT_META[slot].label}
                role="radio"
                selected={selectedSlot === slot}
                onPress={() => setSelectedSlot(slot)}
              />
            ))}
          </View>

          {!selectedFood ? (
            <>
              {yesterdayMeal.length || thisMeal.length > 1 ? (
                <View style={styles.quickRow}>
                  {yesterdayMeal.length ? (
                    <View style={styles.flex}>
                      <Button
                        label={`Same as yesterday (${yesterdayMeal.length})`}
                        icon="repeat"
                        compact
                        variant="secondary"
                        onPress={handleRepeat}
                      />
                    </View>
                  ) : null}
                  {thisMeal.length > 1 ? (
                    <View style={styles.flex}>
                      <Button
                        label={`Save this ${slotName}`}
                        icon="bookmark-outline"
                        compact
                        variant="secondary"
                        onPress={() => setMode('saveMeal')}
                      />
                    </View>
                  ) : null}
                </View>
              ) : null}

              <View
                style={[
                  styles.searchBox,
                  { borderColor: c.border, backgroundColor: c.surfaceAlt },
                ]}
              >
                <Ionicons name="search" size={18} color={c.textMuted} />
                <TextInput
                  style={[styles.input, { color: c.text }]}
                  placeholder="Search foods (roti, dal, dosa, biryani...)"
                  placeholderTextColor={c.textMuted}
                  accessibilityLabel="Search foods"
                  value={query}
                  onChangeText={setQuery}
                />
                {query ? (
                  <Pressable
                    accessibilityLabel="Clear search"
                    onPress={() => setQuery('')}
                    hitSlop={8}
                  >
                    <Ionicons
                      name="close-circle"
                      size={18}
                      color={c.textMuted}
                    />
                  </Pressable>
                ) : null}
              </View>

              <View style={styles.chipsRow}>
                {FILTERS.map(f => (
                  <Chip
                    key={f.key}
                    label={f.label}
                    role="radio"
                    selected={filter === f.key}
                    onPress={() => setFilter(f.key)}
                  />
                ))}
              </View>

              <View style={styles.resultsList}>
                {filteredFoods.map(f => (
                  <Pressable
                    key={f.key}
                    accessibilityRole="button"
                    accessibilityHint={
                      isCustom(f) ? 'Long press to delete' : undefined
                    }
                    onPress={() => setSelectedFood(f)}
                    onLongPress={
                      isCustom(f) ? () => confirmRemove(f) : undefined
                    }
                    style={({ pressed }) => [
                      styles.foodRow,
                      {
                        borderColor: c.border,
                        backgroundColor: pressed ? c.surfaceAlt : c.surface,
                      },
                    ]}
                  >
                    <View style={styles.flex}>
                      <AppText variant="bodyStrong">
                        {f.name}
                        {isCustom(f) ? (
                          <AppText variant="caption" color="primary">
                            {'  '}Yours
                          </AppText>
                        ) : null}
                      </AppText>
                      <AppText variant="caption" color="textMuted">
                        {f.units[0].label} · {f.units[0].kcal} kcal ·{' '}
                        {f.units[0].proteinG}g protein
                      </AppText>
                    </View>
                    <Ionicons
                      name="add-circle-outline"
                      size={24}
                      color={c.primary}
                    />
                  </Pressable>
                ))}
                {!filteredFoods.length ? (
                  <AppText variant="small" color="textMuted">
                    {filter === 'mine'
                      ? 'Nothing saved yet. Add a dish below, or save a meal you ate.'
                      : 'No match. Add it as your own food below.'}
                  </AppText>
                ) : null}
              </View>

              <Button
                label="Add your own food"
                icon="create-outline"
                variant="ghost"
                compact
                onPress={() => setMode('create')}
              />
            </>
          ) : (
            <Card>
              <View style={styles.chosenHeader}>
                <View style={styles.flex}>
                  <AppText variant="bodyStrong">{selectedFood.name}</AppText>
                  <AppText variant="caption" color="textMuted">
                    {selectedFood.units[0].label}
                  </AppText>
                </View>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setSelectedFood(null)}
                  hitSlop={8}
                >
                  <AppText variant="small" color="primary">
                    Change
                  </AppText>
                </Pressable>
              </View>

              <Stepper
                label="Quantity"
                value={`${quantity}`}
                onDecrement={() =>
                  setQuantity(q =>
                    Math.max(
                      0.5,
                      Math.round((q - (q <= 1 ? 0.5 : 1)) * 10) / 10,
                    ),
                  )
                }
                onIncrement={() =>
                  setQuantity(q =>
                    Math.min(10, Math.round((q + (q < 1 ? 0.5 : 1)) * 10) / 10),
                  )
                }
              />

              <AppText variant="small" color="textMuted">
                Total: about {Math.round(selectedFood.units[0].kcal * quantity)}{' '}
                kcal ·{' '}
                {Math.round(selectedFood.units[0].proteinG * quantity * 10) /
                  10}{' '}
                g protein
                {selectedFood.category === 'outside'
                  ? ' · restaurant portions vary a lot'
                  : ''}
              </AppText>

              <Button
                label="Add as eaten"
                icon="checkmark"
                onPress={handleAdd}
              />
            </Card>
          )}
        </>
      )}
    </Sheet>
  );
}

/** Whole numbers or one decimal; '' when empty or not a number. */
const parseNumber = (s: string) =>
  s.trim() === '' || Number.isNaN(Number(s)) ? NaN : Number(s);

export function validateCustomFood(
  name: string,
  kcal: number,
  proteinG: number,
): string | null {
  if (!name.trim()) return 'Give it a name.';
  if (name.trim().length > 40) return 'Keep the name under 40 letters.';
  if (!(kcal >= 0 && kcal <= 3000))
    return 'Calories should be between 0 and 3000.';
  if (!(proteinG >= 0 && proteinG <= 200))
    return 'Protein should be between 0 and 200 g.';
  // Every gram of protein is 4 kcal, so protein can't carry more energy than the whole serving.
  if (proteinG * 4 > kcal * 1.1 + 4)
    return 'That’s more protein than the calories allow. Check both numbers.';
  return null;
}

function CustomFoodForm({
  onSave,
  onCancel,
  defaultSlot,
}: {
  onSave: (f: CustomFood) => void;
  onCancel: () => void;
  defaultSlot: MealSlot;
}) {
  const c = useColors();
  const { foods } = useCatalog();
  const [name, setName] = useState('');
  const [portion, setPortion] = useState<PortionSize>('regular');
  const [kind, setKind] = useState<DishKind | undefined>();
  const [outside, setOutside] = useState(false);
  // Most people don't know the numbers: we estimate, and only show the fields if they want to type them.
  const [exact, setExact] = useState(false);
  const [unitLabel, setUnitLabel] = useState('1 plate');
  const [kcal, setKcal] = useState('');
  const [protein, setProtein] = useState('');
  const [error, setError] = useState<string | null>(null);

  const estimate = estimateFood({ name, foods, kind, portion, outside });
  const recognised = estimate !== null && !estimate.fromKind;
  const portionLabel = PORTIONS.find(
    p => p.key === portion,
  )!.label.toLowerCase();

  const openExact = () => {
    if (estimate) {
      setKcal(String(estimate.kcal));
      setProtein(String(estimate.proteinG));
    }
    setExact(true);
  };

  const save = () => {
    const k = exact ? parseNumber(kcal) : estimate?.kcal ?? NaN;
    const p = exact
      ? protein.trim() === ''
        ? 0
        : parseNumber(protein)
      : estimate?.proteinG ?? 0;
    if (!exact && name.trim() && !estimate)
      return setError('Pick what kind of food it is, so we can estimate it.');
    const problem = validateCustomFood(name, k, p);
    if (problem) return setError(problem);
    onSave({
      id: newId(),
      name: name.trim(),
      category: outside ? 'outside' : 'snack',
      mealSlots: [defaultSlot],
      unitLabel: exact
        ? unitLabel.trim() || '1 serving'
        : `1 ${portionLabel} serving`,
      kcal: Math.round(k),
      proteinG: Math.round(p * 10) / 10,
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <View style={styles.form}>
      <Field
        label="What did you eat?"
        value={name}
        onChangeText={v => {
          setName(v);
          setError(null);
        }}
        placeholder="e.g. Mom’s aloo paratha, rajma chawal"
      />

      {!exact && name.trim().length >= 3 && !recognised ? (
        <View>
          <AppText variant="small" color="textMuted" style={styles.hint}>
            We don’t know this dish yet. What is it closest to?
          </AppText>
          <View style={styles.chipsRow}>
            {DISH_KINDS.map(d => (
              <Chip
                key={d.key}
                label={d.label}
                role="radio"
                selected={kind === d.key}
                onPress={() => setKind(d.key)}
              />
            ))}
          </View>
        </View>
      ) : null}

      {!exact ? (
        <View>
          <AppText variant="small" color="textMuted" style={styles.hint}>
            How much did you have?
          </AppText>
          <View style={styles.chipsRow}>
            {PORTIONS.map(p => (
              <Chip
                key={p.key}
                label={p.label}
                role="radio"
                selected={portion === p.key}
                onPress={() => setPortion(p.key)}
              />
            ))}
          </View>
        </View>
      ) : null}

      <View style={styles.chipsRow}>
        <Chip
          label="Made at home"
          role="radio"
          selected={!outside}
          onPress={() => setOutside(false)}
        />
        <Chip
          label="From outside"
          role="radio"
          selected={outside}
          onPress={() => setOutside(true)}
        />
      </View>

      {exact ? (
        <>
          <Field
            label="Serving"
            value={unitLabel}
            onChangeText={setUnitLabel}
            placeholder="1 plate, 1 bowl, 100 g"
          />
          <View style={styles.quickRow}>
            <View style={styles.flex}>
              <Field
                label="Calories"
                value={kcal}
                onChangeText={setKcal}
                numeric
                unit="kcal"
              />
            </View>
            <View style={styles.flex}>
              <Field
                label="Protein"
                value={protein}
                onChangeText={setProtein}
                numeric
                unit="g"
              />
            </View>
          </View>
          <Button
            label="Use FitBuddy’s estimate instead"
            variant="ghost"
            compact
            onPress={() => setExact(false)}
          />
        </>
      ) : estimate ? (
        <View
          style={[styles.estimate, { backgroundColor: c.primarySoft }]}
          accessibilityLiveRegion="polite"
        >
          <View style={styles.estimateHead}>
            <Ionicons name="sparkles" size={16} color={c.primary} />
            <AppText variant="overline" color="primary">
              Our estimate · 1 {portionLabel} serving
            </AppText>
          </View>
          <AppText variant="heading">
            About {estimate.kcal} kcal · {estimate.proteinG} g protein
          </AppText>
          <AppText variant="caption" color="textMuted">
            {estimate.fromKind
              ? `Based on a typical ${estimate.basis[0].toLowerCase()}.`
              : `Based on: ${estimate.basis.join(' + ')}.`}{' '}
            Real values vary with oil and portion, and that’s okay.
          </AppText>
        </View>
      ) : null}

      {!exact ? (
        <Pressable accessibilityRole="button" onPress={openExact} hitSlop={8}>
          <AppText variant="small" color="primary">
            Know the exact numbers from a pack label? Enter them
          </AppText>
        </Pressable>
      ) : null}

      {error ? (
        <AppText
          variant="small"
          color="danger"
          accessibilityLiveRegion="polite"
        >
          {error}
        </AppText>
      ) : null}
      <Button label="Save food" icon="checkmark" onPress={save} />
      <Button label="Back" variant="ghost" compact onPress={onCancel} />
    </View>
  );
}

function SaveMealForm({
  items,
  slot,
  onSave,
  onCancel,
}: {
  items: MealPlanItem[];
  slot: MealSlot;
  onSave: (f: CustomFood) => void;
  onCancel: () => void;
}) {
  const { foodsByKey } = useCatalog();
  const [name, setName] = useState(`My ${SLOT_META[slot].label.toLowerCase()}`);
  const lines = items.map(i => ({
    foodKey: i.foodKey,
    unitKey: i.unitKey,
    quantity: i.quantity,
  }));
  const totals = savedMealTotals(lines, foodsByKey);

  const save = () => {
    if (!name.trim()) return;
    onSave({
      id: newId(),
      name: name.trim().slice(0, 40),
      category: 'grain',
      mealSlots: [slot],
      unitLabel: `${lines.length} items`,
      kcal: totals.kcal,
      proteinG: totals.proteinG,
      items: lines,
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <View style={styles.form}>
      <Field label="Meal name" value={name} onChangeText={setName} />
      <Card>
        {items.map(i => (
          <AppText key={i.id} variant="small">
            {i.quantity} × {foodsByKey[i.foodKey]?.name}
          </AppText>
        ))}
        <AppText variant="caption" color="textMuted">
          About {totals.kcal} kcal · {totals.proteinG} g protein
        </AppText>
      </Card>
      <Button label="Save meal" icon="bookmark" onPress={save} />
      <Button label="Back" variant="ghost" compact onPress={onCancel} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  form: { gap: space.md },
  chipsRow: {
    flexDirection: 'row',
    gap: space.xs,
    flexWrap: 'wrap',
    marginBottom: space.md,
  },
  quickRow: { flexDirection: 'row', gap: space.sm, marginBottom: space.md },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    height: 44,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: space.md,
    marginBottom: space.md,
  },
  input: { flex: 1, height: 44, fontSize: 15 },
  resultsList: { gap: space.xs },
  foodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  hint: { marginBottom: space.sm },
  estimate: { borderRadius: radius.md, padding: space.lg, gap: space.xs },
  estimateHead: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  chosenHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: space.sm,
  },
});
