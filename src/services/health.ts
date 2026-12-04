import { Linking, Platform } from 'react-native';

import { sleepHoursByWakeDate, type HealthDay, type Interval } from '@/domain/health';
import { addDays, toISODate, type ISODate } from '@/domain/streaks';

/**
 * Read-only link to the phone's health store: Health Connect on Android, Apple Health on iOS.
 * FitBuddy reads steps, active calories and sleep; it never writes. Each native module is
 * loaded only on its own platform.
 */

const dayStart = (date: ISODate) => new Date(`${date}T00:00:00`);

/** The last `days` local dates, oldest first, ending today. */
const recentDates = (days: number) => Array.from({ length: days }, (_, i) => addDays(toISODate(new Date()), i - (days - 1)));

// Android -------------------------------------------------------------------

type HC = typeof import('react-native-health-connect');
const hc = (): HC => require('react-native-health-connect');

const HC_PERMISSIONS = [
  { accessType: 'read', recordType: 'Steps' },
  { accessType: 'read', recordType: 'ActiveCaloriesBurned' },
  { accessType: 'read', recordType: 'SleepSession' },
] as const;

async function hcReady(): Promise<'ok' | 'missing' | 'update'> {
  const { getSdkStatus, initialize, SdkAvailabilityStatus } = hc();
  const status = await getSdkStatus();
  if (status === SdkAvailabilityStatus.SDK_UNAVAILABLE) return 'missing';
  if (status === SdkAvailabilityStatus.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED) return 'update';
  await initialize();
  return 'ok';
}

async function hcRead(days: number): Promise<Record<ISODate, HealthDay>> {
  const { aggregateRecord, readRecords, getGrantedPermissions } = hc();
  const granted = new Set((await getGrantedPermissions()).map((p) => ('recordType' in p ? p.recordType : '')));
  const dates = recentDates(days);
  const out: Record<ISODate, HealthDay> = {};
  for (const date of dates) {
    const timeRangeFilter = { operator: 'between', startTime: dayStart(date).toISOString(), endTime: dayStart(addDays(date, 1)).toISOString() } as const;
    const day: HealthDay = {};
    if (granted.has('Steps')) day.steps = (await aggregateRecord({ recordType: 'Steps', timeRangeFilter })).COUNT_TOTAL;
    if (granted.has('ActiveCaloriesBurned')) {
      day.activeKcal = Math.round((await aggregateRecord({ recordType: 'ActiveCaloriesBurned', timeRangeFilter })).ACTIVE_CALORIES_TOTAL.inKilocalories);
    }
    out[date] = day;
  }
  if (granted.has('SleepSession')) {
    // From the evening before the first day, so that night's sleep is counted.
    const { records } = await readRecords('SleepSession', {
      timeRangeFilter: { operator: 'between', startTime: new Date(dayStart(dates[0]).getTime() - 12 * 3_600_000).toISOString(), endTime: new Date().toISOString() },
    });
    const intervals: Interval[] = records.map((r) => ({ start: new Date(r.startTime), end: new Date(r.endTime) }));
    for (const [date, hours] of Object.entries(sleepHoursByWakeDate(intervals))) if (out[date]) out[date].sleepHours = hours;
  }
  return out;
}

// iOS -----------------------------------------------------------------------

type HK = typeof import('@kingstinct/react-native-healthkit');
const hk = (): HK => require('@kingstinct/react-native-healthkit');

const HK_READ = ['HKQuantityTypeIdentifierStepCount', 'HKQuantityTypeIdentifierActiveEnergyBurned', 'HKCategoryTypeIdentifierSleepAnalysis'] as const;

// inBed (0) and awake (2) are not sleep.
const ASLEEP = new Set([1, 3, 4, 5]);

async function hkRead(days: number): Promise<Record<ISODate, HealthDay>> {
  const { queryStatisticsForQuantity, queryCategorySamples } = hk();
  const dates = recentDates(days);
  const out: Record<ISODate, HealthDay> = {};
  for (const date of dates) {
    const filter = { date: { startDate: dayStart(date), endDate: dayStart(addDays(date, 1)) } };
    const [steps, energy] = await Promise.all([
      queryStatisticsForQuantity('HKQuantityTypeIdentifierStepCount', ['cumulativeSum'], { filter, unit: 'count' }),
      queryStatisticsForQuantity('HKQuantityTypeIdentifierActiveEnergyBurned', ['cumulativeSum'], { filter, unit: 'kcal' }),
    ]);
    out[date] = {
      steps: steps.sumQuantity ? Math.round(steps.sumQuantity.quantity) : undefined,
      activeKcal: energy.sumQuantity ? Math.round(energy.sumQuantity.quantity) : undefined,
    };
  }
  const samples = await queryCategorySamples('HKCategoryTypeIdentifierSleepAnalysis', {
    limit: 0,
    filter: { date: { startDate: new Date(dayStart(dates[0]).getTime() - 12 * 3_600_000), endDate: new Date() } },
  });
  const asleep = samples.filter((s) => ASLEEP.has(Number(s.value)));
  // Older iPhones without a watch only record time in bed; better than nothing.
  const intervals = (asleep.length ? asleep : samples.filter((s) => Number(s.value) === 0)).map((s) => ({ start: s.startDate, end: s.endDate }));
  for (const [date, hours] of Object.entries(sleepHoursByWakeDate(intervals))) if (out[date]) out[date].sleepHours = hours;
  return out;
}

// Shared --------------------------------------------------------------------

export type HealthAvailability = 'ok' | 'missing' | 'update' | 'unsupported';

export async function healthAvailability(): Promise<HealthAvailability> {
  try {
    if (Platform.OS === 'android') return await hcReady();
    if (Platform.OS === 'ios') return (await hk().isHealthDataAvailableAsync()) ? 'ok' : 'unsupported';
  } catch {
    // Native module missing (e.g. an old build): treat as unsupported.
  }
  return 'unsupported';
}

/** Asks for read access. True when at least one data type was allowed (Android tells us; iOS never does). */
export async function connectHealth(): Promise<boolean> {
  if (Platform.OS === 'android') {
    if ((await hcReady()) !== 'ok') return false;
    const granted = await hc().requestPermission([...HC_PERMISSIONS]);
    return granted.length > 0;
  }
  // iOS hides which types were allowed; reads simply come back empty for denied ones.
  return hk().requestAuthorization({ toRead: HK_READ });
}

/** Steps, active calories and sleep for the last `days` days, today included. */
export async function readHealthDays(days = 7): Promise<Record<ISODate, HealthDay>> {
  if (Platform.OS === 'android') return (await hcReady()) === 'ok' ? hcRead(days) : {};
  if (Platform.OS === 'ios') return hkRead(days);
  return {};
}

/** Where people manage what FitBuddy may read. */
export function openHealthSettings() {
  if (Platform.OS === 'android') hc().openHealthConnectSettings();
  else Linking.openURL('x-apple-health://').catch(() => Linking.openSettings());
}

/** Health Connect is a separate app on Android 13 and older. */
export const installHealthConnect = () =>
  Linking.openURL('market://details?id=com.google.android.apps.healthdata').catch(() =>
    Linking.openURL('https://play.google.com/store/apps/details?id=com.google.android.apps.healthdata'),
  );
