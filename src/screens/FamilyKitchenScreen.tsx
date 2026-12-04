import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { useCatalog } from '@/catalog/catalog-store';
import type { MealSlot } from '@/catalog/types';
import {
  AppText,
  Banner,
  Button,
  Card,
  Chip,
  EmptyState,
  Field,
  Screen,
  SectionHeader,
  Sheet,
  space,
  useColors,
} from '@/design';
import { calculateTargets } from '@/domain/energy';
import {
  familyCookingPlan,
  FamilyMemberSchema,
  MEMBER_GOAL_LABELS,
  MEMBER_GOALS,
  memberTargets,
  RELATIONS,
  type FamilyMember,
} from '@/domain/family';
import { FASTING_RULES, isFastingDay } from '@/domain/fasting';
import { formatQuantity } from '@/domain/foods';
import {
  ACTIVITY_LEVELS,
  DIET_TYPES,
  SEXES,
  type ActivityLevel,
  type DietType,
  type Profile,
  type Sex,
} from '@/domain/profile';
import { toISODate } from '@/domain/streaks';
import { SLOT_META } from '@/features/meals/MealChecklist';
import { useDayMeals } from '@/features/meals/use-day-meals';
import { shareOnWhatsApp } from '@/services/share';
import { newId } from '@/services/sync';
import { useAppStore } from '@/store/app-store';

const SLOT_ORDER: MealSlot[] = ['breakfast', 'lunch', 'snack', 'dinner'];
const SEX_LABELS: Record<Sex, string> = {
  female: 'Female',
  male: 'Male',
  unspecified: 'Prefer not to say',
};
const ACTIVITY_LABELS: Record<ActivityLevel, string> = {
  sedentary: 'Mostly sitting',
  light: 'Light',
  moderate: 'Moderate',
  active: 'Very active',
};
const DIET_LABELS: Record<DietType, string> = {
  vegetarian: 'Veg',
  eggetarian: 'Egg',
  non_vegetarian: 'Non-veg',
  vegan: 'Vegan',
};

export function FamilyKitchenScreen() {
  const profile = useAppStore(s => s.profile);
  if (!profile) return null;
  return <FamilyKitchen profile={profile} />;
}

function FamilyKitchen({ profile }: { profile: Profile }) {
  const c = useColors();
  const { foodsByKey } = useCatalog();
  const family = useAppStore(s => s.family);
  const removeFamilyMember = useAppStore(s => s.removeFamilyMember);
  const today = toISODate(new Date());
  const { items } = useDayMeals(profile, today);
  const [editing, setEditing] = useState<FamilyMember | 'new' | null>(null);

  const myName = profile.displayName || 'You';
  const rows = useMemo(() => {
    const t = calculateTargets(profile);
    return familyCookingPlan({
      items,
      me: {
        name: myName,
        kcal: t.calories.mid,
        proteinG: t.protein.mid,
        dietType: profile.dietType,
      },
      members: family,
      foods: foodsByKey,
    });
  }, [items, profile, family, foodsByKey, myName]);

  const slotLabels = isFastingDay(profile.fasting, today)
    ? FASTING_RULES[profile.fasting.mode].slotLabels
    : {};
  const slots = SLOT_ORDER.filter(s => rows.some(r => r.slot === s));
  const slotName = (s: MealSlot) => slotLabels[s] ?? SLOT_META[s].label;

  const share = async () => {
    const lines = slots.map(slot => {
      const list = rows
        .filter(r => r.slot === slot)
        .map(
          r =>
            `• ${foodsByKey[r.foodKey].name}: ${formatQuantity(r.total)} × ${
              r.unitLabel
            }`,
        )
        .join('\n');
      return `*${slotName(slot)}*\n${list}`;
    });
    await shareOnWhatsApp(
      `🍲 *Aaj ka khana — kitna banana hai* (${
        family.length + 1
      } log)\n\n${lines.join('\n\n')}\n\n_Portions planned with FitBuddy_`,
    );
  };

  const confirmRemove = (m: FamilyMember) =>
    Alert.alert(
      `Remove ${m.name}?`,
      'Their portions will no longer be counted.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => removeFamilyMember(m.id),
        },
      ],
    );

  return (
    <Screen edgeTop={false}>
      <AppText variant="body" color="textMuted">
        One kitchen, everyone’s portion. Add the adults who eat with you and
        we’ll tell you how much to cook — and how to split each plate.
      </AppText>

      <SectionHeader
        title="Family"
        caption="Adults only (18+). Children’s portions should follow a paediatrician’s advice."
      />
      <Card padded={false}>
        {family.map((m, i) => {
          const t = memberTargets(m);
          return (
            <View
              key={m.id}
              style={[
                styles.memberRow,
                i > 0 && {
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: c.border,
                },
              ]}
            >
              <View style={[styles.avatar, { backgroundColor: c.primarySoft }]}>
                <AppText variant="bodyStrong" color="primary">
                  {m.name.slice(0, 1).toUpperCase()}
                </AppText>
              </View>
              <View style={styles.flex}>
                <AppText variant="bodyStrong">{m.name}</AppText>
                <AppText variant="caption" color="textMuted">
                  {MEMBER_GOAL_LABELS[m.goal]} · ≈ {t.kcal} kcal · {t.proteinG}{' '}
                  g protein · {DIET_LABELS[m.dietType]}
                </AppText>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Edit ${m.name}`}
                hitSlop={8}
                onPress={() => setEditing(m)}
              >
                <Ionicons name="create-outline" size={20} color={c.primary} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove ${m.name}`}
                hitSlop={8}
                onPress={() => confirmRemove(m)}
              >
                <Ionicons name="trash-outline" size={20} color={c.textMuted} />
              </Pressable>
            </View>
          );
        })}
        <View style={styles.addRow}>
          <Button
            label="Add family member"
            icon="person-add-outline"
            variant="secondary"
            compact
            onPress={() => setEditing('new')}
          />
        </View>
      </Card>

      <SectionHeader
        title="Today’s cooking"
        caption="Based on today’s plan. Typical home portions, rounded to halves."
      />
      {!family.length ? (
        <Card>
          <EmptyState
            icon="people-outline"
            title="Add your family first"
            message="Then you’ll see the total to cook for each dish, and everyone’s share."
          />
        </Card>
      ) : !rows.length ? (
        <Card>
          <EmptyState
            icon="restaurant-outline"
            title="No meals planned today"
            message="Open the Food tab to see today’s plan."
          />
        </Card>
      ) : (
        <>
          {slots.map(slot => (
            <Card key={slot} padded={false}>
              <View style={styles.slotHeader}>
                <Ionicons
                  name={SLOT_META[slot].icon}
                  size={18}
                  color={c.accent}
                />
                <AppText variant="bodyStrong">{slotName(slot)}</AppText>
              </View>
              {rows
                .filter(r => r.slot === slot)
                .map(r => (
                  <View
                    key={`${r.slot}-${r.foodKey}-${r.unitKey}`}
                    style={[styles.cookRow, { borderTopColor: c.border }]}
                  >
                    <View style={styles.flex}>
                      <AppText variant="bodyStrong">
                        {foodsByKey[r.foodKey].name}
                      </AppText>
                      <AppText variant="caption" color="textMuted">
                        {r.shares
                          .map(
                            s =>
                              `${s.name} ${
                                s.quantity === null
                                  ? '— (diet)'
                                  : formatQuantity(s.quantity)
                              }`,
                          )
                          .join(' · ')}
                      </AppText>
                    </View>
                    <View style={styles.total}>
                      <AppText variant="heading" color="primary">
                        {formatQuantity(r.total)}
                      </AppText>
                      <AppText
                        variant="caption"
                        color="textMuted"
                        align="right"
                      >
                        × {r.unitLabel}
                      </AppText>
                    </View>
                  </View>
                ))}
            </Card>
          ))}
          <Button
            label="Share cooking list on WhatsApp"
            icon="share-social-outline"
            onPress={share}
          />
          <AppText variant="caption" color="textMuted" align="center">
            Rotis and rice follow each person’s calories, dal and paneer their
            protein needs, and everyone gets a full katori of sabzi.
          </AppText>
        </>
      )}

      <MemberSheet member={editing} onClose={() => setEditing(null)} />
    </Screen>
  );
}

const emptyHealth = {
  heartCondition: false,
  pregnantOrPostpartum: false,
  diabetesOrBpMedication: false,
};

function MemberSheet({
  member,
  onClose,
}: {
  member: FamilyMember | 'new' | null;
  onClose: () => void;
}) {
  const save = useAppStore(s => s.saveFamilyMember);
  const existing = member && member !== 'new' ? member : undefined;
  const key = existing?.id ?? (member === 'new' ? 'new' : 'none');
  if (!member) return null;
  const onSave = (m: FamilyMember) => {
    save(m);
    onClose();
  };
  return (
    <MemberForm
      key={key}
      existing={existing}
      onSave={onSave}
      onClose={onClose}
    />
  );
}

function MemberForm({
  existing,
  onSave,
  onClose,
}: {
  existing?: FamilyMember;
  onSave: (m: FamilyMember) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(existing?.name ?? '');
  const [relation, setRelation] = useState(existing?.relation);
  const [age, setAge] = useState(existing ? String(existing.age) : '');
  const [heightCm, setHeight] = useState(
    existing ? String(existing.heightCm) : '',
  );
  const [weightKg, setWeight] = useState(
    existing ? String(existing.weightKg) : '',
  );
  const [sex, setSex] = useState<Sex>(existing?.sex ?? 'female');
  const [activityLevel, setActivity] = useState<ActivityLevel>(
    existing?.activityLevel ?? 'light',
  );
  const [goal, setGoal] = useState<FamilyMember['goal']>(
    existing?.goal ?? 'maintain',
  );
  const [dietType, setDiet] = useState<DietType>(
    existing?.dietType ?? 'vegetarian',
  );
  const [health, setHealth] = useState(existing?.health ?? emptyHealth);
  const [error, setError] = useState<string>();

  const num = (v: string) => Number.parseFloat(v.replace(',', '.'));
  const submit = () => {
    const parsed = FamilyMemberSchema.safeParse({
      id: existing?.id ?? newId(),
      name,
      relation,
      age: Math.round(num(age)),
      heightCm: num(heightCm),
      weightKg: num(weightKg),
      sex,
      activityLevel,
      goal,
      dietType,
      health,
    });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      setError(
        issue.code === 'invalid_type'
          ? `Please fill in ${String(issue.path[0])}`
          : issue.message,
      );
      return;
    }
    onSave(parsed.data);
  };

  const flags: [keyof typeof emptyHealth, string][] = [
    ['diabetesOrBpMedication', 'Diabetes / BP medicine'],
    ['heartCondition', 'Heart condition'],
    ['pregnantOrPostpartum', 'Pregnant / new mother'],
  ];

  return (
    <Sheet
      visible
      onClose={onClose}
      title={existing ? `Edit ${existing.name}` : 'Add family member'}
      subtitle="Used only to size portions. Stays on your phone and your private account."
    >
      <Field
        label="Name"
        value={name}
        onChangeText={setName}
        placeholder="e.g. Mummy"
      />
      <View style={styles.chips}>
        {RELATIONS.map(r => (
          <Chip
            key={r}
            role="radio"
            label={r}
            selected={relation === r}
            onPress={() => {
              setRelation(r);
              if (!name.trim() && r !== 'Other') setName(r);
            }}
          />
        ))}
      </View>
      <View style={styles.fieldRow}>
        <View style={styles.flex}>
          <Field label="Age" value={age} onChangeText={setAge} numeric />
        </View>
        <View style={styles.flex}>
          <Field
            label="Height"
            value={heightCm}
            onChangeText={setHeight}
            unit="cm"
            numeric
          />
        </View>
        <View style={styles.flex}>
          <Field
            label="Weight"
            value={weightKg}
            onChangeText={setWeight}
            unit="kg"
            numeric
          />
        </View>
      </View>
      <AppText variant="bodyStrong">Sex</AppText>
      <View style={styles.chips}>
        {SEXES.map(s => (
          <Chip
            key={s}
            role="radio"
            label={SEX_LABELS[s]}
            selected={sex === s}
            onPress={() => setSex(s)}
          />
        ))}
      </View>
      <AppText variant="bodyStrong">Daily activity</AppText>
      <View style={styles.chips}>
        {ACTIVITY_LEVELS.map(a => (
          <Chip
            key={a}
            role="radio"
            label={ACTIVITY_LABELS[a]}
            selected={activityLevel === a}
            onPress={() => setActivity(a)}
          />
        ))}
      </View>
      <AppText variant="bodyStrong">Goal</AppText>
      <View style={styles.chips}>
        {MEMBER_GOALS.map(g => (
          <Chip
            key={g}
            role="radio"
            label={MEMBER_GOAL_LABELS[g]}
            selected={goal === g}
            onPress={() => setGoal(g)}
          />
        ))}
      </View>
      <AppText variant="bodyStrong">Eats</AppText>
      <View style={styles.chips}>
        {DIET_TYPES.map(d => (
          <Chip
            key={d}
            role="radio"
            label={DIET_LABELS[d]}
            selected={dietType === d}
            onPress={() => setDiet(d)}
          />
        ))}
      </View>
      <AppText variant="bodyStrong">Health (optional)</AppText>
      <View style={styles.chips}>
        {flags.map(([k, label]) => (
          <Chip
            key={k}
            label={label}
            selected={health[k]}
            onPress={() => setHealth(h => ({ ...h, [k]: !h[k] }))}
          />
        ))}
      </View>
      {health.heartCondition || health.pregnantOrPostpartum ? (
        <Banner tone="consult" title="We won’t suggest eating less">
          Portions stay at maintenance. Please follow their doctor’s diet
          advice.
        </Banner>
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
      <Button
        label={existing ? 'Save changes' : 'Add to family'}
        icon="checkmark"
        onPress={submit}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.lg,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addRow: { padding: space.lg, paddingTop: space.sm },
  slotHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.lg,
    paddingBottom: space.sm,
  },
  cookRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  total: { alignItems: 'flex-end', maxWidth: 140 },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
    marginBottom: space.xs,
  },
  fieldRow: { flexDirection: 'row', gap: space.sm },
});
