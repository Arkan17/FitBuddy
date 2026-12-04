import notifee, { AndroidImportance, EventType, RepeatFrequency, TriggerType, type Event } from 'react-native-notify-kit';
import { Platform } from 'react-native';

import type { ReminderSpec } from '@/domain/reminders';
import { toISODate } from '@/domain/streaks';
import { useAppStore } from '@/store/app-store';

import { upsertIOSCategory } from './notification-categories';

/**
 * Gentle nudges: meals, wind-down, water and the weekly weigh-in. Unlike the workout alarm
 * these are ordinary notifications (no exact alarm, no full screen), so they need nothing
 * beyond notification permission.
 */

const CHANNEL_ID = 'reminders';
const ID_PREFIX = 'nudge-';

const REPEAT = { daily: RepeatFrequency.DAILY, weekly: RepeatFrequency.WEEKLY } as const;

/** "+1 glass" on water reminders: logs a glass without opening the app. */
const ACTION_ADD_WATER = 'add-water';
const WATER_CATEGORY = 'water';
const isWater = (id: string) => id.startsWith('water-');

async function cancelNudges() {
  const ids = await notifee.getTriggerNotificationIds();
  await notifee.cancelTriggerNotifications(ids.filter((id) => id.startsWith(ID_PREFIX)));
}

/** Replaces every scheduled nudge with `specs`. Safe to call on every launch or change. */
export async function scheduleReminders(specs: ReminderSpec[]): Promise<void> {
  await cancelNudges();
  if (!specs.length) return;
  const settings = await notifee.getNotificationSettings();
  if (settings.authorizationStatus < 1) return;
  if (Platform.OS === 'android') {
    await notifee.createChannel({ id: CHANNEL_ID, name: 'Reminders', description: 'Meals, water, sleep and weigh-in nudges', importance: AndroidImportance.DEFAULT });
  } else if (specs.some((s) => isWater(s.id))) {
    await upsertIOSCategory({ id: WATER_CATEGORY, actions: [{ id: ACTION_ADD_WATER, title: '+1 glass' }] });
  }
  for (const s of specs) {
    await notifee.createTriggerNotification(
      {
        id: ID_PREFIX + s.id,
        title: s.title,
        body: s.body,
        data: { kind: 'reminder', reminder: s.id },
        android: {
          channelId: CHANNEL_ID,
          pressAction: { id: 'default', launchActivity: 'default' },
          autoCancel: true,
          ...(isWater(s.id) ? { actions: [{ title: '+1 glass', pressAction: { id: ACTION_ADD_WATER } }] } : {}),
        },
        ...(isWater(s.id) ? { ios: { categoryId: WATER_CATEGORY } } : {}),
      },
      { type: TriggerType.TIMESTAMP, timestamp: s.at.getTime(), ...(s.repeat ? { repeatFrequency: REPEAT[s.repeat] } : {}) },
    );
  }
}

/**
 * Handles "+1 glass" from a water reminder, in the foreground or with the app closed. In the
 * background the saved state may not be loaded yet, so it is read in first.
 */
export async function handleReminderEvent({ type, detail }: Event): Promise<void> {
  if (type !== EventType.ACTION_PRESS || detail.pressAction?.id !== ACTION_ADD_WATER) return;
  if (!useAppStore.getState().hydrated) await useAppStore.persist.rehydrate();
  const { profile, isDemo, waterLogs, logWater } = useAppStore.getState();
  if (!profile || isDemo) return;
  const today = toISODate(new Date());
  logWater(today, (waterLogs[today] ?? 0) + 1);
  if (detail.notification?.id) await notifee.cancelNotification(detail.notification.id);
}
