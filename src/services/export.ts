import { CachesDirectoryPath, DownloadDirectoryPath, scanFile, writeFile } from '@dr.pogodin/react-native-fs';
import { Platform, Share } from 'react-native';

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
 * Saves a copy of the user's data. iOS opens the share sheet with the file (Save to Files,
 * AirDrop, mail…). Android 11+ writes it to Downloads; older Android shares it as text, since
 * writing to shared storage there needs a storage permission we don't ask for.
 * Resolves to where it went, for the confirmation message.
 */
export async function exportData(kind: ExportKind): Promise<'shared' | 'downloads'> {
  const { name, body } = exportContents(kind);
  if (Platform.OS === 'android') {
    if (Number(Platform.Version) >= 30) {
      const path = `${DownloadDirectoryPath}/${name}`;
      await writeFile(path, body, 'utf8');
      await scanFile(path).catch(() => {});
      return 'downloads';
    }
    await Share.share({ title: name, message: body });
    return 'shared';
  }
  const path = `${CachesDirectoryPath}/${name}`;
  await writeFile(path, body, 'utf8');
  await Share.share({ url: `file://${path}`, title: name });
  return 'shared';
}
