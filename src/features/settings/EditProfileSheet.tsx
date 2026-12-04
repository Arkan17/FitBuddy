import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Chip, Sheet, Stepper, space } from '@/design';
import {
  GOAL_LABELS,
  type Goal,
  type Profile,
  type TrainingLocation,
} from '@/domain/profile';
import { useAppStore } from '@/store/app-store';

type Draft = Pick<
  Profile,
  | 'weightKg'
  | 'heightCm'
  | 'age'
  | 'goal'
  | 'location'
  | 'daysPerWeek'
  | 'sessionMinutes'
>;

const draftFrom = (p: Profile): Draft => ({
  weightKg: p.weightKg,
  heightCm: p.heightCm,
  age: p.age,
  goal: p.goal,
  location: p.location,
  daysPerWeek: p.daysPerWeek,
  sessionMinutes: p.sessionMinutes,
});

/**
 * Edits the profile's numbers and training preferences. The draft is reloaded from the
 * profile every time the sheet opens, so closing without saving discards the changes and
 * saving never writes back values that changed elsewhere since the screen was opened.
 */
export function EditProfileSheet({
  profile,
  visible,
  onClose,
}: {
  profile: Profile;
  visible: boolean;
  onClose: () => void;
}) {
  const updateProfile = useAppStore(s => s.updateProfile);
  const [draft, setDraft] = useState<Draft>(() => draftFrom(profile));

  useEffect(() => {
    // Only on opening: the profile changing while the sheet is open must not wipe edits.
    if (visible) setDraft(draftFrom(profile));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const set = <K extends keyof Draft>(key: K, next: (v: Draft[K]) => Draft[K]) =>
    setDraft(d => ({ ...d, [key]: next(d[key]) }));

  const save = () => {
    updateProfile(draft);
    onClose();
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Edit Profile"
      subtitle="Update your stats and training preferences. Targets will adjust automatically."
    >
      <Stepper
        label="Weight (kg)"
        value={`${draft.weightKg} kg`}
        onDecrement={() =>
          set('weightKg', w => Math.max(30, Math.round((w - 0.5) * 10) / 10))
        }
        onIncrement={() =>
          set('weightKg', w => Math.min(250, Math.round((w + 0.5) * 10) / 10))
        }
      />
      <Stepper
        label="Height (cm)"
        value={`${draft.heightCm} cm`}
        onDecrement={() => set('heightCm', h => Math.max(120, h - 1))}
        onIncrement={() => set('heightCm', h => Math.min(220, h + 1))}
      />
      <Stepper
        label="Age"
        value={`${draft.age} yrs`}
        onDecrement={() => set('age', a => Math.max(18, a - 1))}
        onIncrement={() => set('age', a => Math.min(80, a + 1))}
      />

      <AppText variant="bodyStrong" style={styles.label}>
        Primary Goal:
      </AppText>
      <View style={styles.wrap}>
        {(['fat_loss', 'muscle_gain', 'recomposition'] as Goal[]).map(g => (
          <Chip
            key={g}
            label={GOAL_LABELS[g]}
            selected={draft.goal === g}
            onPress={() => set('goal', () => g)}
          />
        ))}
      </View>

      <AppText variant="bodyStrong" style={styles.label}>
        Training Location:
      </AppText>
      <View style={styles.wrap}>
        {(['home', 'gym'] as TrainingLocation[]).map(loc => (
          <Chip
            key={loc}
            label={loc === 'home' ? 'Home' : 'Gym'}
            selected={draft.location === loc}
            onPress={() => set('location', () => loc)}
          />
        ))}
      </View>

      <Stepper
        label="Workout days / week"
        value={`${draft.daysPerWeek} days`}
        onDecrement={() => set('daysPerWeek', d => Math.max(2, d - 1))}
        onIncrement={() => set('daysPerWeek', d => Math.min(6, d + 1))}
      />

      <Stepper
        label="Session duration"
        value={`${draft.sessionMinutes} min`}
        onDecrement={() =>
          set('sessionMinutes', m => (m === 60 ? 45 : m === 45 ? 30 : 20))
        }
        onIncrement={() =>
          set('sessionMinutes', m => (m === 20 ? 30 : m === 30 ? 45 : 60))
        }
      />

      <Button label="Save Changes" icon="checkmark" onPress={save} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  label: { marginTop: space.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
