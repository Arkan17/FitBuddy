/**
 * @format
 */

import { AppRegistry } from 'react-native';
import App from './App';
import { name as appName } from './app.json';
import { handleAlarmEvent, notifee } from './src/services/alarm';

// Alarm actions (e.g. Snooze) can arrive while the app is closed.
notifee.onBackgroundEvent(async (event) => {
  await handleAlarmEvent(event);
});

AppRegistry.registerComponent(appName, () => App);
