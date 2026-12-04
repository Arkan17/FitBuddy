import notifee, {
  AlarmType,
  AndroidCategory,
  AndroidImportance,
  AndroidNotificationSetting,
  AndroidVisibility,
  EventType,
  RepeatFrequency,
  TriggerType,
  type Event,
  type Notification,
} from 'react-native-notify-kit';
import { Platform } from 'react-native';

import { trainingWeekdays } from '@/domain/workouts';

import { upsertIOSCategory } from './notification-categories';

/**
 * Workout alarm. On Android it behaves like an alarm clock: exact timing, full-screen over the
 * lock screen, and the sound keeps ringing until opened. iOS does not allow third-party alarms,
 * so there it is a loud notification with Start / Snooze actions.
 */

const CHANNEL_ID = 'workout-alarm';
const ID_PREFIX = 'workout-';
export const SNOOZE_MINUTES = 10;
const ACTION_START = 'start';
const ACTION_SNOOZE = 'snooze';
const CATEGORY_ID = 'workout-alarm';

async function setup() {
  if (Platform.OS === 'android') {
    await notifee.createChannel({
      id: CHANNEL_ID,
      name: 'Workout alarm',
      description: 'Rings at your workout time',
      importance: AndroidImportance.HIGH,
      visibility: AndroidVisibility.PUBLIC,
      sound: 'default',
      vibration: true,
      vibrationPattern: [300, 700, 300, 700],
      bypassDnd: false,
    });
  } else {
    await upsertIOSCategory({
      id: CATEGORY_ID,
      actions: [
        { id: ACTION_START, title: 'Start workout', foreground: true },
        { id: ACTION_SNOOZE, title: `Snooze ${SNOOZE_MINUTES} min` },
      ],
    });
  }
}

function alarmNotification(id: string): Notification {
  return {
    id,
    title: 'Workout time 💪',
    body: 'Your FitBuddy session is ready. Small steps add up.',
    data: { kind: 'workout-alarm' },
    android: {
      channelId: CHANNEL_ID,
      category: AndroidCategory.ALARM,
      importance: AndroidImportance.HIGH,
      // Keep ringing until the user reacts, like an alarm clock.
      loopSound: true,
      autoCancel: true,
      pressAction: { id: 'default', launchActivity: 'default' },
      fullScreenAction: { id: 'default', launchActivity: 'default' },
      actions: [
        { title: 'Start workout', pressAction: { id: ACTION_START, launchActivity: 'default' } },
        { title: `Snooze ${SNOOZE_MINUTES} min`, pressAction: { id: ACTION_SNOOZE } },
      ],
    },
    ios: { categoryId: CATEGORY_ID, sound: 'default', interruptionLevel: 'active' },
  };
}

/** Next date on `weekday` (0 = Sunday) at HH:MM that is still in the future. */
export function nextOccurrence(weekday: number, time: string, now = new Date()): Date {
  const [h, m] = time.split(':').map(Number);
  const d = new Date(now);
  d.setHours(h, m, 0, 0);
  d.setDate(d.getDate() + ((weekday - d.getDay() + 7) % 7));
  if (d.getTime() <= now.getTime()) d.setDate(d.getDate() + 7);
  return d;
}

export interface AlarmPermissions {
  notifications: boolean;
  /** Android 12+: exact alarms must be allowed in system settings. */
  exactAlarms: boolean;
}

export async function getAlarmPermissions(): Promise<AlarmPermissions> {
  const s = await notifee.getNotificationSettings();
  return {
    notifications: s.authorizationStatus >= 1,
    exactAlarms: Platform.OS !== 'android' || s.android.alarm === AndroidNotificationSetting.ENABLED,
  };
}

export async function requestAlarmPermissions(): Promise<AlarmPermissions> {
  await notifee.requestPermission();
  return getAlarmPermissions();
}

export const openExactAlarmSettings = () => notifee.openAlarmPermissionSettings();

async function cancelWorkoutAlarms() {
  const ids = await notifee.getTriggerNotificationIds();
  await notifee.cancelTriggerNotifications(ids.filter((id) => id.startsWith(ID_PREFIX)));
}

/** Replaces all scheduled workout alarms. Safe to call on every launch or profile change. */
export async function scheduleWorkoutAlarms(opts: { enabled: boolean; time: string; daysPerWeek: number }): Promise<number> {
  await setup();
  await cancelWorkoutAlarms();
  if (!opts.enabled) return 0;
  const perms = await getAlarmPermissions();
  if (!perms.notifications) return 0;

  const days = trainingWeekdays(opts.daysPerWeek);
  for (const day of days) {
    await notifee.createTriggerNotification(alarmNotification(`${ID_PREFIX}${day}`), {
      type: TriggerType.TIMESTAMP,
      timestamp: nextOccurrence(day, opts.time).getTime(),
      repeatFrequency: RepeatFrequency.WEEKLY,
      // Falls back to an inexact alarm if the user hasn't allowed exact alarms.
      alarmManager: { type: perms.exactAlarms ? AlarmType.SET_ALARM_CLOCK : AlarmType.SET_AND_ALLOW_WHILE_IDLE },
    });
  }
  return days.length;
}

export async function snoozeAlarm(fromNotificationId?: string, minutes = SNOOZE_MINUTES) {
  if (fromNotificationId) await notifee.cancelNotification(fromNotificationId);
  await setup();
  await notifee.createTriggerNotification(alarmNotification(`${ID_PREFIX}snooze`), {
    type: TriggerType.TIMESTAMP,
    timestamp: Date.now() + minutes * 60_000,
    alarmManager: { type: AlarmType.SET_EXACT_AND_ALLOW_WHILE_IDLE },
  });
}

/** Fires an alarm in a few seconds so users can check sound and permissions. */
export async function testAlarm(seconds = 5) {
  await setup();
  await notifee.createTriggerNotification(alarmNotification(`${ID_PREFIX}test`), {
    type: TriggerType.TIMESTAMP,
    timestamp: Date.now() + seconds * 1000,
    alarmManager: { type: AlarmType.SET_EXACT_AND_ALLOW_WHILE_IDLE },
  });
}

export async function stopRinging(notificationId?: string) {
  if (notificationId) await notifee.cancelNotification(notificationId);
}

const isAlarm = (n?: Notification) => n?.data?.kind === 'workout-alarm';

/**
 * Handles alarm events. Returns 'open' when the app should show the alarm screen.
 * Used both in the foreground listener and the headless background handler.
 */
export async function handleAlarmEvent({ type, detail }: Event): Promise<'open' | null> {
  if (!isAlarm(detail.notification)) return null;
  const id = detail.notification?.id;
  if (type === EventType.ACTION_PRESS && detail.pressAction?.id === ACTION_SNOOZE) {
    await snoozeAlarm(id);
    return null;
  }
  if (type === EventType.PRESS || type === EventType.ACTION_PRESS || type === EventType.DELIVERED) return 'open';
  return null;
}

/** If the app was launched from an alarm, returns its notification id. */
export async function launchedFromAlarm(): Promise<string | null> {
  const initial = await notifee.getInitialNotification();
  if (!initial || !isAlarm(initial.notification)) return null;
  if (initial.pressAction?.id === ACTION_SNOOZE) return null;
  return initial.notification.id ?? null;
}

export { notifee };
