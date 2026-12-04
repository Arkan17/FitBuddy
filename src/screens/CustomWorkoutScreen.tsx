import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { useCatalog } from '@/catalog/catalog-store';
import {
  AppText,
  Button,
  Card,
  Field,
  Screen,
  radius,
  space,
  useColors,
} from '@/design';
import type { CustomWorkout, Profile } from '@/domain/profile';
import { usableExercises } from '@/domain/workouts';
import type { RootScreenProps } from '@/navigation/types';
import { newId } from '@/services/sync';
import { useAppStore } from '@/store/app-store';

const MAX_EXERCISES = 15;

export function CustomWorkoutScreen(props: RootScreenProps<'CustomWorkout'>) {
  const profile = useAppStore(s => s.profile);
  if (!profile) return null;
  return <Builder {...props} profile={profile} />;
}

/** Build or edit one of the user's own workouts from exercises their equipment and limits allow. */
function Builder({
  navigation,
  route,
  profile,
}: RootScreenProps<'CustomWorkout'> & { profile: Profile }) {
  const c = useColors();
  const catalog = useCatalog();
  const updateProfile = useAppStore(s => s.updateProfile);
  const existing = profile.customWorkouts?.find(
    w => w.id === route.params?.workoutId,
  );

  const [name, setName] = useState(existing?.name ?? '');
  const [ids, setIds] = useState<string[]>(existing?.exerciseIds ?? []);
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);

  const usable = useMemo(
    () => usableExercises(profile, catalog.exercises),
    [profile, catalog.exercises],
  );
  const results = useMemo(() => {
    const q = query.toLowerCase().trim();
    const pool = usable.filter(e => !ids.includes(e.id));
    const hits = q
      ? pool.filter(
          e =>
            e.name.toLowerCase().includes(q) ||
            e.primaryMuscles.some(m => m.includes(q)),
        )
      : pool.filter(e => e.priority > 0);
    return hits.slice(0, 12);
  }, [query, usable, ids]);

  const move = (i: number, delta: -1 | 1) =>
    setIds(prev => {
      const j = i + delta;
      if (j < 0 || j >= prev.length) return prev;
      const next = [...prev];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  const save = () => {
    if (!name.trim()) return setError('Give your workout a name.');
    if (!ids.length) return setError('Add at least one exercise.');
    const workout: CustomWorkout = {
      id: existing?.id ?? newId(),
      name: name.trim().slice(0, 30),
      exerciseIds: ids,
    };
    const others = (profile.customWorkouts ?? []).filter(
      w => w.id !== workout.id,
    );
    if (!existing && others.length >= 20)
      return setError('You can keep up to 20 workouts. Delete one first.');
    updateProfile({ customWorkouts: [...others, workout] });
    navigation.goBack();
  };

  const remove = () =>
    Alert.alert('Delete this workout?', existing?.name, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          updateProfile({
            customWorkouts: (profile.customWorkouts ?? []).filter(
              w => w.id !== existing?.id,
            ),
          });
          navigation.goBack();
        },
      },
    ]);

  return (
    <Screen edgeTop={false}>
      <Field
        label="Name"
        value={name}
        onChangeText={setName}
        placeholder="e.g. Quick morning arms"
      />

      <AppText variant="overline" color="textMuted">
        Exercises · {ids.length} of {MAX_EXERCISES}
      </AppText>
      {ids.length ? (
        <Card padded={false}>
          {ids.map((id, i) => {
            const ex = catalog.exercisesById[id];
            return (
              <View
                key={id}
                style={[
                  styles.row,
                  i > 0 && {
                    borderTopColor: c.border,
                    borderTopWidth: StyleSheet.hairlineWidth,
                  },
                ]}
              >
                <AppText variant="small" color="textMuted" style={styles.num}>
                  {i + 1}
                </AppText>
                <View style={styles.flex}>
                  <AppText variant="bodyStrong" numberOfLines={2}>
                    {ex?.name ?? id}
                  </AppText>
                  <AppText
                    variant="caption"
                    color="textMuted"
                    numberOfLines={1}
                  >
                    {ex?.primaryMuscles.join(', ')}
                  </AppText>
                </View>
                <IconButton
                  icon="arrow-up"
                  label={`Move ${ex?.name} up`}
                  disabled={i === 0}
                  onPress={() => move(i, -1)}
                />
                <IconButton
                  icon="arrow-down"
                  label={`Move ${ex?.name} down`}
                  disabled={i === ids.length - 1}
                  onPress={() => move(i, 1)}
                />
                <IconButton
                  icon="close"
                  label={`Remove ${ex?.name}`}
                  onPress={() => setIds(p => p.filter(x => x !== id))}
                />
              </View>
            );
          })}
        </Card>
      ) : (
        <AppText variant="small" color="textMuted">
          Search below and tap + to add. Sets, reps and rest are set for your
          goal and level.
        </AppText>
      )}

      {ids.length < MAX_EXERCISES ? (
        <>
          <View
            style={[
              styles.searchBox,
              { borderColor: c.border, backgroundColor: c.surfaceAlt },
            ]}
          >
            <Ionicons name="search" size={18} color={c.textMuted} />
            <TextInput
              style={[styles.input, { color: c.text }]}
              placeholder="Search by name or muscle (chest, glutes…)"
              placeholderTextColor={c.textMuted}
              accessibilityLabel="Search exercises"
              value={query}
              onChangeText={setQuery}
            />
          </View>
          <View style={styles.results}>
            {results.map(e => (
              <Pressable
                key={e.id}
                accessibilityRole="button"
                accessibilityLabel={`Add ${e.name}`}
                onPress={() => setIds(p => [...p, e.id])}
                style={({ pressed }) => [
                  styles.result,
                  {
                    borderColor: c.border,
                    backgroundColor: pressed ? c.surfaceAlt : c.surface,
                  },
                ]}
              >
                <View style={styles.flex}>
                  <AppText variant="bodyStrong">{e.name}</AppText>
                  <AppText variant="caption" color="textMuted">
                    {e.primaryMuscles.join(', ')} · {e.equipment}
                  </AppText>
                </View>
                <Ionicons
                  name="add-circle-outline"
                  size={24}
                  color={c.primary}
                />
              </Pressable>
            ))}
            {!results.length ? (
              <AppText variant="small" color="textMuted">
                No match among exercises that fit your equipment and limits.
              </AppText>
            ) : null}
          </View>
        </>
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
      <Button label="Save workout" icon="checkmark" onPress={save} />
      {existing ? (
        <Button
          label="Delete workout"
          variant="ghost"
          compact
          onPress={remove}
        />
      ) : null}
    </Screen>
  );
}

function IconButton({
  icon,
  label,
  onPress,
  disabled,
}: {
  icon: 'arrow-up' | 'arrow-down' | 'close';
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={6}
      onPress={onPress}
      style={styles.iconButton}
    >
      <Ionicons
        name={icon}
        size={20}
        color={disabled ? c.border : c.textMuted}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    padding: space.md,
  },
  num: { width: 20 },
  iconButton: {
    width: 36,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    height: 44,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: space.md,
  },
  input: { flex: 1, height: 44, fontSize: 15 },
  results: { gap: space.xs },
  result: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
  },
});
