import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useCatalog } from '@/catalog/catalog-store';
import type { MealSlot, SkipReason } from '@/catalog/types';
import { AppText, Button, Card, ChoiceCard, Sheet, radius, space, useColors } from '@/design';
import { formatQuantity } from '@/domain/foods';
import { suggestSubstitutes, type MealPlanItem, type SubstituteOption } from '@/domain/meal-plan';
import { estimateItem, findUnit } from '@/domain/nutrition';
import type { Profile } from '@/domain/profile';
import type { ISODate } from '@/domain/streaks';
import { newId } from '@/services/sync';
import { useAppStore } from '@/store/app-store';

export const SLOT_META: Record<MealSlot, { label: string; icon: 'cafe-outline' | 'sunny-outline' | 'moon-outline' | 'nutrition-outline' }> = {
  breakfast: { label: 'Breakfast', icon: 'cafe-outline' },
  lunch: { label: 'Lunch', icon: 'sunny-outline' },
  dinner: { label: 'Dinner', icon: 'moon-outline' },
  snack: { label: 'Snack', icon: 'nutrition-outline' },
};
const SLOT_ORDER: MealSlot[] = ['breakfast', 'lunch', 'snack', 'dinner'];

interface Props {
  profile: Profile;
  date: ISODate;
  items: MealPlanItem[];
  /** Renames meals on fasting days, e.g. breakfast → Sehri. */
  slotLabels?: Partial<Record<MealSlot, string>>;
}

/** Today's meals as a checklist: tick what you ate; say why you didn't and get a substitute. */
export function MealChecklist({ profile, date, items, slotLabels }: Props) {
  const [skipping, setSkipping] = useState<MealPlanItem | null>(null);
  const slots = SLOT_ORDER.filter((s) => items.some((i) => i.slot === s));

  return (
    <>
      {slots.map((slot) => (
        <SlotCard
          key={slot}
          slot={slot}
          label={slotLabels?.[slot]}
          date={date}
          items={items.filter((i) => i.slot === slot)}
          all={items}
          onSkip={setSkipping}
        />
      ))}
      <SkipSheet profile={profile} date={date} item={skipping} items={items} onClose={() => setSkipping(null)} />
    </>
  );
}

function SlotCard({
  slot,
  label,
  date,
  items,
  all,
  onSkip,
}: {
  slot: MealSlot;
  label?: string;
  date: ISODate;
  items: MealPlanItem[];
  all: MealPlanItem[];
  onSkip: (i: MealPlanItem) => void;
}) {
  const c = useColors();
  const meta = SLOT_META[slot];
  const done = items.filter((i) => i.status !== 'pending').length;
  return (
    <Card padded={false}>
      <View style={styles.slotHeader}>
        <Ionicons name={meta.icon} size={18} color={c.accent} />
        <AppText variant="bodyStrong" style={styles.flex}>
          {label ?? meta.label}
        </AppText>
        <AppText variant="caption" color="textMuted">
          {done}/{items.length} done
        </AppText>
      </View>
      {items.map((item) => (
        <ItemRow key={item.id} date={date} item={item} all={all} onSkip={onSkip} />
      ))}
    </Card>
  );
}

function ItemRow({ date, item, all, onSkip }: { date: ISODate; item: MealPlanItem; all: MealPlanItem[]; onSkip: (i: MealPlanItem) => void }) {
  const c = useColors();
  const { foodsByKey, skipReasons } = useCatalog();
  const setMealStatus = useAppStore((s) => s.setMealStatus);
  const updateMealQuantity = useAppStore((s) => s.updateMealQuantity);
  const removeMealItem = useAppStore((s) => s.removeMealItem);
  const food = foodsByKey[item.foodKey];
  const unit = findUnit(food, item.unitKey);
  const est = estimateItem(item, foodsByKey);
  const eaten = item.status === 'eaten';
  const skipped = item.status === 'skipped';
  const replaces = item.substituteFor ? all.find((i) => i.id === item.substituteFor) : undefined;
  const reason = skipped ? skipReasons.find((r) => r.key === item.skipReason)?.label ?? item.skipReason : undefined;

  const undoSkip = () => {
    // Drop replacements that were suggested but not eaten yet.
    all.filter((i) => i.substituteFor === item.id && i.status === 'pending').forEach((i) => removeMealItem(date, i.id));
    setMealStatus(date, item.id, 'pending');
  };

  return (
    <View style={[styles.item, { borderTopColor: c.border }]}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: eaten, disabled: skipped }}
        accessibilityLabel={`Ate ${food.name}`}
        disabled={skipped}
        hitSlop={8}
        onPress={() => setMealStatus(date, item.id, eaten ? 'pending' : 'eaten')}>
        <Ionicons
          name={eaten ? 'checkmark-circle' : skipped ? 'close-circle' : 'ellipse-outline'}
          size={30}
          color={eaten ? c.primary : skipped ? c.danger : c.textMuted}
        />
      </Pressable>
      <View style={styles.flex}>
        <View style={styles.nameAndQty}>
          <AppText variant="bodyStrong" color={skipped ? 'textMuted' : 'text'} style={skipped && styles.struck}>
            {food.name}
          </AppText>
          {!skipped ? (
            <View style={styles.qtyControl}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Decrease quantity"
                hitSlop={6}
                disabled={item.quantity <= 0.5}
                onPress={() => updateMealQuantity(date, item.id, Math.max(0.5, Math.round((item.quantity - (item.quantity <= 1 ? 0.5 : 1)) * 10) / 10))}
                style={[styles.miniBtn, { backgroundColor: c.surfaceAlt }]}>
                <Ionicons name="remove" size={12} color={c.text} />
              </Pressable>
              <AppText variant="caption">{formatQuantity(item.quantity)}</AppText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Increase quantity"
                hitSlop={6}
                disabled={item.quantity >= 10}
                onPress={() => updateMealQuantity(date, item.id, Math.min(10, Math.round((item.quantity + (item.quantity < 1 ? 0.5 : 1)) * 10) / 10))}
                style={[styles.miniBtn, { backgroundColor: c.surfaceAlt }]}>
                <Ionicons name="add" size={12} color={c.text} />
              </Pressable>
            </View>
          ) : null}
        </View>
        <AppText variant="caption" color="textMuted">
          {unit.label.replace(/^1 /, '')} · ≈{est.kcal.mid} kcal · {Math.round(est.proteinG.mid)} g protein
        </AppText>
        {replaces ? (
          <AppText variant="caption" color="accent">
            Instead of {foodsByKey[replaces.foodKey]?.name ?? 'skipped item'}
          </AppText>
        ) : null}
        {skipped ? (
          <AppText variant="caption" color="danger">
            Skipped · {reason}
          </AppText>
        ) : null}
      </View>
      {skipped ? (
        <Pressable accessibilityRole="button" onPress={undoSkip} hitSlop={8} style={styles.textBtn}>
          <AppText variant="small" color="primary">
            Undo
          </AppText>
        </Pressable>
      ) : !eaten ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Didn't eat ${food.name}`}
          onPress={() => onSkip(item)}
          hitSlop={8}
          style={[styles.skipBtn, { backgroundColor: c.surfaceAlt }]}>
          <AppText variant="caption" color="textMuted">
            Didn’t eat
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

export function SkipSheet({
  profile,
  date,
  item,
  items,
  onClose,
}: {
  profile: Profile;
  date: ISODate;
  item: MealPlanItem | null;
  items: MealPlanItem[];
  onClose: () => void;
}) {
  const c = useColors();
  const { foodsByKey, skipReasons } = useCatalog();
  const setMealStatus = useAppStore((s) => s.setMealStatus);
  const addSubstitute = useAppStore((s) => s.addSubstitute);
  const [reason, setReason] = useState<SkipReason | null>(null);

  const close = () => {
    setReason(null);
    onClose();
  };
  if (!item) return null;
  const food = foodsByKey[item.foodKey];

  const options: SubstituteOption[] = reason
    ? suggestSubstitutes({
        item,
        strategy: reason.strategy,
        profile,
        foods: foodsByKey,
        sameMealFoodKeys: items.filter((i) => i.slot === item.slot && i.status !== 'skipped').map((i) => i.foodKey),
        limit: reason.strategy === 'ate_outside' ? 8 : 3,
      })
    : [];
  const ateSomethingElse = reason?.strategy === 'ate_outside';

  const skip = () => {
    setMealStatus(date, item.id, 'skipped', reason!.key);
    close();
  };
  const choose = (o: SubstituteOption) => {
    setMealStatus(date, item.id, 'skipped', reason!.key);
    addSubstitute(date, {
      id: newId(),
      date,
      slot: item.slot,
      position: Math.max(...items.filter((i) => i.slot === item.slot).map((i) => i.position)) + 1,
      foodKey: o.foodKey,
      unitKey: o.unitKey,
      quantity: o.quantity,
      // They already ate the alternative; otherwise it's a suggestion still to eat.
      status: ateSomethingElse ? 'eaten' : 'pending',
      substituteFor: item.id,
      updatedAt: new Date().toISOString(),
    });
    close();
  };

  return (
    <Sheet
      visible
      onClose={close}
      title={reason ? (ateSomethingElse ? 'What did you have instead?' : 'Try one of these instead') : `Why no ${food.name.toLowerCase()}?`}
      subtitle={
        reason
          ? ateSomethingElse
            ? 'Pick the closest match so today’s totals stay roughly right.'
            : `Similar calories and protein to ${formatQuantity(item.quantity)} × ${food.name}.`
          : 'No judgement. Tell us and we’ll suggest something that fits.'
      }>
      {!reason ? (
        skipReasons.map((r) => <ChoiceCard key={r.key} title={r.label} selected={false} onPress={() => setReason(r)} />)
      ) : (
        <>
          {options.map((o) => {
            const f = foodsByKey[o.foodKey];
            return (
              <Pressable
                key={o.foodKey}
                accessibilityRole="button"
                onPress={() => choose(o)}
                style={({ pressed }) => [styles.option, { borderColor: c.border, backgroundColor: pressed ? c.surfaceAlt : c.surface }]}>
                <View style={styles.flex}>
                  <AppText variant="bodyStrong">
                    {formatQuantity(o.quantity)} × {f.name}
                  </AppText>
                  <AppText variant="caption" color="textMuted">
                    {f.units[0].label.replace(/^1 /, '')} · ≈{o.kcal} kcal · {Math.round(o.proteinG)} g protein
                  </AppText>
                </View>
                {o.fromHousehold ? (
                  <View style={[styles.badge, { backgroundColor: c.primarySoft }]}>
                    <AppText variant="caption" color="primary">
                      In your kitchen
                    </AppText>
                  </View>
                ) : null}
              </Pressable>
            );
          })}
          {!options.length ? (
            <AppText variant="body" color="textMuted">
              We couldn’t find a close match in your foods. You can skip this one; tomorrow’s plan adjusts.
            </AppText>
          ) : null}
          <Button label="Skip without a replacement" variant="ghost" onPress={skip} />
          <Button label="Back" variant="ghost" compact onPress={() => setReason(null)} />
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  slotHeader: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.lg, paddingVertical: space.md },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  struck: { textDecorationLine: 'line-through' },
  skipBtn: { paddingHorizontal: space.md, paddingVertical: space.sm, borderRadius: radius.pill },
  textBtn: { paddingHorizontal: space.sm, paddingVertical: space.sm },
  option: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, borderRadius: radius.md, borderWidth: 1 },
  badge: { paddingHorizontal: space.sm, paddingVertical: space.xxs, borderRadius: radius.pill },
  nameAndQty: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  qtyControl: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  miniBtn: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
