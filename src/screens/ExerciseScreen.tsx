import { StyleSheet, View } from 'react-native';

import { useCatalog } from '@/catalog/catalog-store';
import {
  AppText,
  Card,
  EmptyState,
  Screen,
  SectionHeader,
  radius,
  space,
  useColors,
} from '@/design';
import { ExerciseImage } from '@/features/train/ExerciseImage';
import { plainMuscle } from '@/domain/plain-words';
import { summarizeSets } from '@/domain/progression';
import type { RootScreenProps } from '@/navigation/types';
import { useAppStore } from '@/store/app-store';

const LEVEL_LABEL = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  expert: 'Advanced',
} as const;

export function ExerciseScreen({ route }: RootScreenProps<'Exercise'>) {
  const c = useColors();
  const { exercisesById } = useCatalog();
  const ex = exercisesById[route.params.exerciseId];
  const allLogs = useAppStore(s => s.exerciseLogs);
  const logs = allLogs
    .filter(l => l.exerciseId === route.params.exerciseId)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 6);

  if (!ex) {
    return (
      <Screen edgeTop={false}>
        <EmptyState
          title="Exercise not found"
          message="It may have been removed from the library."
        />
      </Screen>
    );
  }

  const tags = [
    LEVEL_LABEL[ex.level],
    ex.equipment === 'body only' ? 'No equipment' : ex.equipment,
    ex.mechanic,
  ].filter(Boolean) as string[];

  return (
    <Screen edgeTop={false}>
      <ExerciseImage exercise={ex} animate style={styles.hero} />
      <AppText variant="caption" color="textMuted" align="center">
        Start and end positions alternate to show the movement.
      </AppText>
      <View style={styles.tags}>
        {tags.map(t => (
          <View key={t} style={[styles.tag, { backgroundColor: c.surfaceAlt }]}>
            <AppText variant="caption">{t}</AppText>
          </View>
        ))}
      </View>

      <SectionHeader title="Muscles worked" />
      <View style={styles.tags}>
        {ex.primaryMuscles.map(m => (
          <View
            key={m}
            style={[styles.tag, { backgroundColor: c.primarySoft }]}
          >
            <AppText variant="caption" color="primary">
              {plainMuscle(m)}
            </AppText>
          </View>
        ))}
        {ex.secondaryMuscles.map(m => (
          <View key={m} style={[styles.tag, { backgroundColor: c.surfaceAlt }]}>
            <AppText variant="caption" color="textMuted">
              {plainMuscle(m)}
            </AppText>
          </View>
        ))}
      </View>

      <SectionHeader title="How to do it" />
      <Card style={styles.steps}>
        {ex.instructions.map((step, i) => (
          <View key={i} style={styles.step}>
            <View style={[styles.num, { backgroundColor: c.primary }]}>
              <AppText variant="caption" color="onPrimary">
                {i + 1}
              </AppText>
            </View>
            <AppText variant="body" style={styles.flex}>
              {step}
            </AppText>
          </View>
        ))}
      </Card>
      {logs.length ? (
        <>
          <SectionHeader
            title="Your progress"
            caption="Your last sessions, newest first."
          />
          <Card padded={false}>
            {logs.map((l, i) => (
              <View
                key={l.date}
                style={[
                  styles.logRow,
                  i > 0 && {
                    borderTopWidth: StyleSheet.hairlineWidth,
                    borderTopColor: c.border,
                  },
                ]}
              >
                <AppText variant="small" color="textMuted">
                  {new Date(`${l.date}T00:00:00`).toLocaleDateString('en-IN', {
                    day: 'numeric',
                    month: 'short',
                  })}
                </AppText>
                <AppText variant="bodyStrong">{summarizeSets(l.sets)}</AppText>
              </View>
            ))}
          </Card>
        </>
      ) : null}
      <AppText variant="caption" color="textMuted">
        Stop if you feel sharp pain, dizziness or chest discomfort. Images:
        free-exercise-db (public domain).
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { width: '100%', borderRadius: radius.lg },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  tag: {
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
  },
  steps: { gap: space.md },
  step: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  num: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  flex: { flex: 1 },
  logRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: space.lg,
  },
});
