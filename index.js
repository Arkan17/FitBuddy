/**
 * @format
 */

import { AppRegistry } from 'react-native';
import App from './App';
import { name as appName } from './app.json';
import { handleAlarmEvent, notifee } from './src/services/alarm';
import { handleReminderEvent } from './src/services/reminders';

// Alarm actions (e.g. Snooze) and "+1 glass" on water reminders can arrive while the app is closed.
notifee.onBackgroundEvent(async (event) => {
  await handleAlarmEvent(event);
  await handleReminderEvent(event);
});

AppRegistry.registerComponent(appName, () => App);
