import type { CoachMessage, UserData } from '@/store/app-store';

import type { HealthDay } from './health';
import type { ISODate } from './streaks';

/** Bumped when the file's shape changes, so anything reading old exports can tell them apart. */
export const EXPORT_FORMAT_VERSION = 1;

export interface ExportInput extends UserData {
  coachMessages: CoachMessage[];
  healthDays: Record<ISODate, HealthDay>;
  progressPhotos: Record<ISODate, string>;
}

/**
 * A complete, readable copy of everything FitBuddy holds about the user: account data plus
 * what stays on this phone. Progress photos are listed by date but not embedded; they never
 * leave the phone.
 */
export function buildExport(data: ExportInput, exportedAt: Date) {
  const { coachMessages, healthDays, progressPhotos, ...account } = data;
  return {
    app: 'FitBuddy',
    formatVersion: EXPORT_FORMAT_VERSION,
    exportedAt: exportedAt.toISOString(),
    account,
    onThisPhoneOnly: {
      coachMessages: coachMessages.map(({ sender, text, timestamp }) => ({ sender, text, timestamp })),
      healthDays,
      progressPhotoDates: Object.keys(progressPhotos).sort(),
    },
  };
}

const csvCell = (v: unknown) => {
  const s = v === undefined || v === null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** One row per day with anything logged: a quick spreadsheet view next to the full JSON. */
export function dailyLogCsv(data: UserData, kcalForItem: (foodKey: string, unitKey: string, quantity: number) => { kcal: number; proteinG: number } | null) {
  const days = new Set<ISODate>();
  const eaten: Record<ISODate, { kcal: number; proteinG: number }> = {};
  for (const [date, items] of Object.entries(data.mealPlans)) {
    for (const i of items) {
      if (i.status !== 'eaten') continue;
      const v = kcalForItem(i.foodKey, i.unitKey, i.quantity);
      if (!v) continue;
      const d = (eaten[date] ??= { kcal: 0, proteinG: 0 });
      d.kcal += v.kcal;
      d.proteinG += v.proteinG;
      days.add(date);
    }
  }
  const weights = Object.fromEntries(data.weightLogs.map((w) => [w.date, w.weightKg]));
  const workouts: Record<ISODate, string[]> = {};
  for (const w of data.workoutLog) (workouts[w.date] ??= []).push(w.status);
  for (const d of [...Object.keys(weights), ...Object.keys(data.sleepLogs), ...Object.keys(data.waterLogs), ...Object.keys(workouts), ...Object.keys(data.habitChecks)]) {
    days.add(d);
  }

  const header = ['date', 'kcal_eaten', 'protein_g_eaten', 'weight_kg', 'sleep_hours', 'water_glasses', 'workout', 'habits_done'];
  const rows = [...days].sort().map((d) => [
    d,
    eaten[d] ? Math.round(eaten[d].kcal) : '',
    eaten[d] ? Math.round(eaten[d].proteinG) : '',
    weights[d] ?? '',
    data.sleepLogs[d] ?? '',
    data.waterLogs[d] ?? '',
    (workouts[d] ?? []).join(' '),
    (data.habitChecks[d] ?? []).length || '',
  ]);
  return [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\n') + '\n';
}
