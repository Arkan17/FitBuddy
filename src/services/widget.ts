import { Platform } from 'react-native';

import { FitBuddyWidget } from '../../modules/fitbuddy-widget';

/** What the home-screen widget shows. Written by the app; the widget never changes it. */
export interface WidgetSnapshot {
  /** The day these numbers are for; the widget shows a fresh day after midnight. */
  date: string;
  streak: number;
  water: number;
  waterGoal: number;
  workoutTitle: string;
  workoutDone: boolean;
}

/** Hands the latest numbers to the widget. A no-op where the native side isn't built in. */
export function updateWidget(snapshot: WidgetSnapshot) {
  if (!FitBuddyWidget || (Platform.OS !== 'android' && Platform.OS !== 'ios')) return;
  try {
    FitBuddyWidget.update(JSON.stringify(snapshot));
  } catch {
    // The widget is a nice-to-have; never let it break the app.
  }
}
