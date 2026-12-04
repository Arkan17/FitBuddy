import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Share } from 'react-native';

import { useCatalogStore, withCustomFoods } from '@/catalog/catalog-store';
import { buildExport, dailyLogCsv } from '@/domain/export';
import { findUnit } from '@/domain/nutrition';
import { toISODate } from '@/domain/streaks';
import { useAppStore } from '@/store/app-store';

export type ExportKind = 'json' | 'csv';

function exportContents(kind: ExportKind): { name: string; body: string; mime: string } {
  const s = useAppStore.getState();
  const account = {
    profile: s.profile,
    habitChecks: s.habitChecks,
    workoutLog: s.workoutLog,
    mealPlans: s.mealPlans,
    weightLogs: s.weightLogs,
    sleepLogs: s.sleepLogs,
    waterLogs: s.waterLogs,
    checkins: s.checkins,
    exerciseLogs: s.exerciseLogs,
    family: s.family,
    measurements: s.measurements,
    customFoods: s.customFoods,
  };
  const stamp = toISODate(new Date());
  if (kind === 'json') {
    const body = JSON.stringify(
      buildExport({ ...account, coachMessages: s.coachMessages, healthDays: s.healthDays, progressPhotos: s.progressPhotos }, new Date()),
      null,
      2,
    );
    return { name: `fitbuddy-export-${stamp}.json`, body, mime: 'application/json' };
  }
  const catalog = useCatalogStore.getState().catalog;
  const foods = catalog ? withCustomFoods(catalog, s.customFoods).foodsByKey : {};
  const body = dailyLogCsv(account, (foodKey, unitKey, quantity) => {
    const f = foods[foodKey];
    if (!f) return null;
    const u = findUnit(f, unitKey);
    return { kcal: u.kcal * quantity, proteinG: u.proteinG * quantity };
  });
  return { name: `fitbuddy-daily-log-${stamp}.csv`, body, mime: 'text/csv' };
}

/**
 * Saves a copy of the user's data through the share sheet (Save to Files / Drive, WhatsApp, mail…).
 * Where sharing files isn't available, it shares the contents as text.
 * Resolves to where it went, for the confirmation message.
 */
export async function exportData(kind: ExportKind): Promise<'shared' | 'downloads'> {
  const { name, body, mime } = exportContents(kind);
  if (!(await Sharing.isAvailableAsync())) {
    await Share.share({ title: name, message: body });
    return 'shared';
  }
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  await file.write(body);
  await Sharing.shareAsync(file.uri, { mimeType: mime, dialogTitle: name, UTI: kind === 'json' ? 'public.json' : 'public.comma-separated-values-text' });
  return 'shared';
}
