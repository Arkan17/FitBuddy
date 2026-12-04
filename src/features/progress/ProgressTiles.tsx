import { useMemo, useState } from 'react';
import { ActionSheetIOS, Alert, Image, Platform, StyleSheet, View } from 'react-native';

import { useCatalog } from '@/catalog/catalog-store';
import { AppText, Button, Chip, Field, Sheet, Tile, TileHead, radius, space, useColors } from '@/design';
import { calculateTargets } from '@/domain/energy';
import type { Profile } from '@/domain/profile';
import { inWindow, intakeHistory, movingAverage } from '@/domain/progress';
import { toISODate } from '@/domain/streaks';
import { addProgressPhoto, deleteProgressPhoto, progressPhotoUri } from '@/services/progress-photos';
import { useAppStore, type BodyMeasurement } from '@/store/app-store';

import { IntakeBars, WeightChart, shortDate } from './charts';

const RANGES = [
  { label: '30 days', days: 30 },
  { label: '90 days', days: 90 },
  { label: 'All', days: null },
] as const;

/** Weigh-ins and their 14-day trend over the chosen window. */
export function WeightTrend() {
  const weightLogs = useAppStore((s) => s.weightLogs);
  const [range, setRange] = useState<(typeof RANGES)[number]>(RANGES[1]);
  const today = toISODate(new Date());

  const all = useMemo(() => weightLogs.map((w) => ({ date: w.date, value: w.weightKg })), [weightLogs]);
  // The trend uses every weigh-in, so the window's first points still have their history behind them.
  const trend = useMemo(() => movingAverage(inWindow(all, today, null)), [all, today]);
  const points = inWindow(all, today, range.days);
  const trendInRange = trend.filter((t) => points.some((p) => p.date === t.date));

  if (all.length < 2) return null;
  return (
    <View style={styles.gap}>
      <View style={styles.chips}>
        {RANGES.map((r) => (
          <Chip key={r.label} role="radio" label={r.label} selected={r === range} onPress={() => setRange(r)} />
        ))}
      </View>
      {points.length ? (
        <WeightChart points={points} trend={trendInRange} />
      ) : (
        <AppText variant="caption" color="textMuted">
          No weigh-ins in the last {range.days} days.
        </AppText>
      )}
    </View>
  );
}

/** Last 7 days of protein or calories against the targets. */
export function IntakeTile({ profile }: { profile: Profile }) {
  const { foodsByKey } = useCatalog();
  const mealPlans = useAppStore((s) => s.mealPlans);
  const [metric, setMetric] = useState<'protein' | 'kcal'>('protein');
  const today = toISODate(new Date());
  const targets = useMemo(() => calculateTargets(profile), [profile]);
  const days = useMemo(() => intakeHistory(mealPlans, foodsByKey, targets, today, 7), [mealPlans, foodsByKey, targets, today]);

  return (
    <Tile>
      <TileHead icon="stats-chart" label="This week’s eating" color="protein" />
      <View style={styles.chips}>
        <Chip role="radio" label="Protein" selected={metric === 'protein'} onPress={() => setMetric('protein')} />
        <Chip role="radio" label="Calories" selected={metric === 'kcal'} onPress={() => setMetric('kcal')} />
      </View>
      <IntakeBars days={days} metric={metric} target={metric === 'protein' ? targets.protein : targets.calories} />
    </Tile>
  );
}

const PARTS = [
  { key: 'waistCm', label: 'Waist', min: 40, max: 200 },
  { key: 'chestCm', label: 'Chest', min: 50, max: 200 },
  { key: 'armCm', label: 'Arm (biceps)', min: 15, max: 70 },
  { key: 'hipCm', label: 'Hip', min: 50, max: 200 },
] as const;
type PartKey = (typeof PARTS)[number]['key'];

const latestOf = (list: BodyMeasurement[], key: PartKey) => [...list].reverse().find((m) => m[key] !== undefined);
const firstOf = (list: BodyMeasurement[], key: PartKey) => list.find((m) => m[key] !== undefined);

/** Tape measurements with change since the first, plus private before/after photos. */
export function BodyTile() {
  const c = useColors();
  const measurements = useAppStore((s) => s.measurements);
  const photos = useAppStore((s) => s.progressPhotos);
  const logMeasurement = useAppStore((s) => s.logMeasurement);
  const setProgressPhoto = useAppStore((s) => s.setProgressPhoto);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Record<PartKey, string>>({ waistCm: '', chestCm: '', armCm: '', hipCm: '' });
  const [error, setError] = useState<string | null>(null);
  const today = toISODate(new Date());

  const photoDates = Object.keys(photos).sort();
  const before = photoDates[0];
  const after = photoDates.length > 1 ? photoDates[photoDates.length - 1] : undefined;

  const open = () => {
    const todays = measurements.find((m) => m.date === today);
    setDraft({
      waistCm: todays?.waistCm?.toString() ?? '',
      chestCm: todays?.chestCm?.toString() ?? '',
      armCm: todays?.armCm?.toString() ?? '',
      hipCm: todays?.hipCm?.toString() ?? '',
    });
    setError(null);
    setEditing(true);
  };

  const save = () => {
    const entry: BodyMeasurement = { date: today };
    for (const p of PARTS) {
      const raw = draft[p.key].trim().replace(',', '.');
      if (!raw) continue;
      const v = Number(raw);
      if (!Number.isFinite(v) || v < p.min || v > p.max) return setError(`${p.label} should be between ${p.min} and ${p.max} cm.`);
      entry[p.key] = Math.round(v * 10) / 10;
    }
    if (PARTS.every((p) => entry[p.key] === undefined)) return setError('Enter at least one measurement.');
    logMeasurement(entry);
    setEditing(false);
  };

  const pickPhoto = () => {
    const run = (source: 'camera' | 'library') =>
      addProgressPhoto(today, source)
        .then(async (fileName) => {
          if (!fileName) return;
          const old = photos[today];
          setProgressPhoto(today, fileName);
          if (old) await deleteProgressPhoto(old);
        })
        .catch((e) => Alert.alert('Couldn’t add the photo', e instanceof Error ? e.message : String(e)));
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions({ options: ['Take photo', 'Choose from gallery', 'Cancel'], cancelButtonIndex: 2 }, (i) => {
        if (i === 0) run('camera');
        if (i === 1) run('library');
      });
    } else {
      Alert.alert('Progress photo', 'Saved only on this phone. Never uploaded.', [
        { text: 'Take photo', onPress: () => run('camera') },
        { text: 'Gallery', onPress: () => run('library') },
        { text: 'Cancel', style: 'cancel' },
      ]);
    }
  };

  const removePhoto = (date: string) =>
    Alert.alert(`Delete the photo from ${shortDate(date)}?`, undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          deleteProgressPhoto(photos[date]).catch(() => {});
          setProgressPhoto(date, null);
        },
      },
    ]);

  return (
    <Tile>
      <TileHead icon="body" label="Body measurements" color="primary" />
      {measurements.length ? (
        <View style={styles.parts}>
          {PARTS.map((p) => {
            const last = latestOf(measurements, p.key);
            const first = firstOf(measurements, p.key);
            const diff = last && first && last !== first ? Math.round((last[p.key]! - first[p.key]!) * 10) / 10 : null;
            return (
              <View key={p.key} style={[styles.part, { backgroundColor: c.surfaceAlt }]}>
                <AppText variant="caption" color="textMuted">
                  {p.label}
                </AppText>
                <AppText variant="bodyStrong">{last ? `${last[p.key]} cm` : '–'}</AppText>
                {diff !== null ? (
                  <AppText variant="caption" color="textMuted">
                    {diff > 0 ? `+${diff}` : diff} cm since {shortDate(first!.date)}
                  </AppText>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : (
        <AppText variant="small" color="textMuted">
          The scale doesn’t show everything. Measure your waist once a week, at the navel, before breakfast: inches lost often show up here first.
        </AppText>
      )}

      {before ? (
        <View style={styles.photos}>
          {[before, after].map((date, i) =>
            date ? (
              <View key={date} style={styles.photoCell}>
                <Image source={{ uri: progressPhotoUri(photos[date]) }} style={[styles.photo, { backgroundColor: c.surfaceAlt }]} accessibilityLabel={`Progress photo from ${shortDate(date)}`} />
                <View style={styles.photoCaption}>
                  <AppText variant="caption" color="textMuted">
                    {i === 0 ? 'Before' : 'Now'} · {shortDate(date)}
                  </AppText>
                  <AppText variant="caption" color="primary" onPress={() => removePhoto(date)} accessibilityRole="button">
                    Delete
                  </AppText>
                </View>
              </View>
            ) : (
              <View key="empty" style={[styles.photoCell, styles.photoEmpty, { backgroundColor: c.surfaceAlt }]}>
                <AppText variant="caption" color="textMuted" align="center">
                  Add another photo in a few weeks to compare.
                </AppText>
              </View>
            ),
          )}
        </View>
      ) : null}

      <View style={styles.actions}>
        <View style={styles.flex}>
          <Button label="Measure" icon="resize-outline" compact onPress={open} />
        </View>
        <View style={styles.flex}>
          <Button label={photos[today] ? 'Retake photo' : 'Add photo'} icon="camera-outline" variant="secondary" compact onPress={pickPhoto} />
        </View>
      </View>
      <AppText variant="caption" color="textMuted">
        Photos stay on this phone only. They are never uploaded or added to your gallery.
      </AppText>

      <Sheet visible={editing} onClose={() => setEditing(false)} title="Today’s measurements" subtitle="Use a soft tape, snug but not tight. Skip any you don’t track.">
        {PARTS.map((p) => (
          <Field
            key={p.key}
            label={p.label}
            unit="cm"
            numeric
            value={draft[p.key]}
            onChangeText={(t) => setDraft((d) => ({ ...d, [p.key]: t }))}
          />
        ))}
        {error ? (
          <AppText variant="small" color="danger">
            {error}
          </AppText>
        ) : null}
        <Button label="Save" icon="checkmark" onPress={save} />
      </Sheet>
    </Tile>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap: { gap: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  parts: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  part: { width: '48%', flexGrow: 1, padding: space.md, borderRadius: radius.md, gap: 2 },
  photos: { flexDirection: 'row', gap: space.sm },
  photoCell: { flex: 1, gap: space.xs },
  photo: { width: '100%', aspectRatio: 3 / 4, borderRadius: radius.md },
  photoCaption: { flexDirection: 'row', justifyContent: 'space-between' },
  photoEmpty: { aspectRatio: 3 / 4, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', padding: space.md },
  actions: { flexDirection: 'row', gap: space.sm },
});
