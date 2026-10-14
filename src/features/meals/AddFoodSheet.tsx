import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { useCatalog } from '@/catalog/catalog-store';
import type { Food, MealSlot } from '@/catalog/types';
import { AppText, Button, Card, Chip, Sheet, Stepper, radius, space, useColors } from '@/design';
import type { MealPlanItem } from '@/domain/meal-plan';
import type { ISODate } from '@/domain/streaks';
import { SLOT_META } from '@/features/meals/MealChecklist';
import { newId } from '@/services/sync';
import { useAppStore } from '@/store/app-store';

const SLOTS: MealSlot[] = ['breakfast', 'lunch', 'snack', 'dinner'];
// Stable fallback: a fresh [] in a store selector re-renders forever.
const NO_ITEMS: MealPlanItem[] = [];

interface Props {
  visible: boolean;
  date: ISODate;
  onClose: () => void;
  /** Meal to log into when the sheet opens. */
  initialSlot?: MealSlot;
}

export function AddFoodSheet({ visible, date, onClose, initialSlot = 'lunch' }: Props) {
  const c = useColors();
  const catalog = useCatalog();
  const addCustomMealItem = useAppStore((s) => s.addCustomMealItem);
  const existingItems = useAppStore((s) => s.mealPlans[date] ?? NO_ITEMS);

  const [query, setQuery] = useState('');
  const [selectedSlot, setSelectedSlot] = useState<MealSlot>('lunch');
  const [selectedFood, setSelectedFood] = useState<Food | null>(null);
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    if (visible) setSelectedSlot(initialSlot);
  }, [visible, initialSlot]);

  const filteredFoods = useMemo(() => {
    const q = query.toLowerCase().trim();
    if (!q) return catalog.foods.slice(0, 8);
    return catalog.foods.filter((f) => f.name.toLowerCase().includes(q) || f.category.toLowerCase().includes(q)).slice(0, 10);
  }, [query, catalog.foods]);

  const handleAdd = () => {
    if (!selectedFood) return;
    const maxPos = existingItems.filter((i) => i.slot === selectedSlot).reduce((m, i) => Math.max(m, i.position), 0);
    const newItem: MealPlanItem = {
      id: newId(),
      date,
      slot: selectedSlot,
      position: maxPos + 1,
      foodKey: selectedFood.key,
      unitKey: selectedFood.units[0].key,
      quantity,
      status: 'eaten',
      updatedAt: new Date().toISOString(),
    };
    addCustomMealItem(date, newItem);
    setSelectedFood(null);
    setQuery('');
    setQuantity(1);
    onClose();
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Add to your food log" subtitle="Log anything you ate from your kitchen or outside.">
      {/* Slot selector chips */}
      <View style={styles.chipsRow}>
        {SLOTS.map((slot) => (
          <Chip
            key={slot}
            label={SLOT_META[slot].label}
            selected={selectedSlot === slot}
            onPress={() => setSelectedSlot(slot)}
          />
        ))}
      </View>

      {!selectedFood ? (
        <>
          <View style={[styles.searchBox, { borderColor: c.border, backgroundColor: c.surfaceAlt }]}>
            <Ionicons name="search" size={18} color={c.textMuted} />
            <TextInput
              style={[styles.input, { color: c.text }]}
              placeholder="Search foods (roti, dal, curd, egg...)"
              placeholderTextColor={c.textMuted}
              value={query}
              onChangeText={setQuery}
            />
            {query ? (
              <Pressable onPress={() => setQuery('')} hitSlop={8}>
                <Ionicons name="close-circle" size={18} color={c.textMuted} />
              </Pressable>
            ) : null}
          </View>

          <View style={styles.resultsList}>
            {filteredFoods.map((f) => (
              <Pressable
                key={f.key}
                accessibilityRole="button"
                onPress={() => setSelectedFood(f)}
                style={({ pressed }) => [
                  styles.foodRow,
                  { borderColor: c.border, backgroundColor: pressed ? c.surfaceAlt : c.surface },
                ]}>
                <View style={styles.flex}>
                  <AppText variant="bodyStrong">{f.name}</AppText>
                  <AppText variant="caption" color="textMuted">
                    {f.units[0].label} · {f.units[0].kcal} kcal · {f.units[0].proteinG}g protein
                  </AppText>
                </View>
                <Ionicons name="add-circle-outline" size={24} color={c.primary} />
              </Pressable>
            ))}
          </View>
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
            <Pressable accessibilityRole="button" onPress={() => setSelectedFood(null)} hitSlop={8}>
              <AppText variant="small" color="primary">
                Change
              </AppText>
            </Pressable>
          </View>

          <Stepper
            label="Quantity"
            value={`${quantity}`}
            onDecrement={() => setQuantity((q) => Math.max(0.5, Math.round((q - (q <= 1 ? 0.5 : 1)) * 10) / 10))}
            onIncrement={() => setQuantity((q) => Math.min(10, Math.round((q + (q < 1 ? 0.5 : 1)) * 10) / 10))}
          />

          <AppText variant="small" color="textMuted">
            Total: ≈ {Math.round(selectedFood.units[0].kcal * quantity)} kcal ·{' '}
            {Math.round(selectedFood.units[0].proteinG * quantity * 10) / 10} g protein
          </AppText>

          <Button label="Add as eaten" icon="checkmark" onPress={handleAdd} />
        </Card>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  chipsRow: { flexDirection: 'row', gap: space.xs, flexWrap: 'wrap', marginBottom: space.md },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: space.sm, height: 44, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: space.md, marginBottom: space.md },
  input: { flex: 1, height: 44, fontSize: 15 },
  resultsList: { gap: space.xs },
  foodRow: { flexDirection: 'row', alignItems: 'center', padding: space.md, borderRadius: radius.md, borderWidth: 1 },
  chosenHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: space.sm },
});
