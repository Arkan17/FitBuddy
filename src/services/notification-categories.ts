import type { IOSNotificationCategory } from 'react-native-notify-kit';
import notifee from 'react-native-notify-kit';

/**
 * iOS keeps one list of notification categories for the whole app, and setting it replaces
 * the list. The alarm and the reminders each add theirs through here so neither drops the other.
 */
export async function upsertIOSCategory(category: IOSNotificationCategory): Promise<void> {
  const current = await notifee.getNotificationCategories();
  await notifee.setNotificationCategories([...current.filter((c) => c.id !== category.id), category]);
}
