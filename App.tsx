import { createNavigationContainerRef, DarkTheme, DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { useEffect, useState } from 'react';
import { StatusBar, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useCatalogStore } from '@/catalog/catalog-store';
import { EmptyState, ErrorState, LoadingState, useColors, useIsDark } from '@/design';
import { useBuddyStatusSync } from '@/features/buddies/use-buddy-status';
import { useNudgePolling } from '@/features/buddies/use-nudges';
import { useHealthSync } from '@/features/health/use-health-sync';
import { RootNavigator } from '@/navigation/RootNavigator';
import type { RootStackParamList } from '@/navigation/types';
import { useActiveAlarm } from '@/screens/AlarmScreen';
import { SplashScreen } from '@/screens/SplashScreen';
import { WATER_GOAL } from '@/domain/habits';
import { planReminders, selfLoggedDays } from '@/domain/reminders';
import { toISODate } from '@/domain/streaks';
import { handleAlarmEvent, launchedFromAlarm, notifee, scheduleWorkoutAlarms } from '@/services/alarm';
import { handleReminderEvent, scheduleReminders } from '@/services/reminders';
import { startAuthListener, syncDown, useAuth } from '@/services/account';
import { isBackendConfigured } from '@/services/firebase';
import { selectActiveDates, useAppStore } from '@/store/app-store';

const navigationRef = createNavigationContainerRef<RootStackParamList>();

function openAlarm(id: string | null) {
  useActiveAlarm.setState({ id });
  if (navigationRef.isReady() && navigationRef.getCurrentRoute()?.name !== 'Alarm') navigationRef.navigate('Alarm');
}

export default function App() {
  const [splashFinished, setSplashFinished] = useState(false);
  const hydrated = useAppStore((s) => s.hydrated);
  const authReady = useAuth((s) => s.ready);
  const userId = useAuth((s) => s.userId);
  const profile = useAppStore((s) => s.profile);
  const isDemo = useAppStore((s) => s.isDemo);
  const catalog = useCatalogStore((s) => s.catalog);
  const catalogStatus = useCatalogStore((s) => s.status);
  const catalogError = useCatalogStore((s) => s.error);
  const loadCatalog = useCatalogStore((s) => s.load);
  const colors = useColors();
  const isDark = useIsDark();

  useEffect(() => {
    if (!isBackendConfigured) return;
    startAuthListener();
    loadCatalog();
  }, [loadCatalog]);

  // Send local changes and load the account's data, once saved state is back in memory and someone is logged in.
  useEffect(() => {
    if (hydrated && userId) syncDown();
  }, [hydrated, userId]);

  // Keep scheduled alarms in step with the profile (time, days, on/off).
  const alarmKey = profile && !isDemo ? `${profile.reminders.workout}|${profile.workoutTime}|${profile.daysPerWeek}` : 'off';
  useEffect(() => {
    if (!hydrated) return;
    const [enabled, time, days] = alarmKey.split('|');
    scheduleWorkoutAlarms({ enabled: enabled === 'true', time, daysPerWeek: Number(days) }).catch(() => {});
  }, [alarmKey, hydrated]);

  useHealthSync(useAppStore((s) => s.hydrated && s.healthLinked && !s.isDemo));
  useNudgePolling(isBackendConfigured && !!userId && !isDemo);
  useBuddyStatusSync(isBackendConfigured && hydrated && !!userId && !isDemo);

  // Nudges follow the profile's times and switches; water ones stop once today's goal is met and
  // a meal's stops once it is logged.
  const waterDone = useAppStore((s) => (s.waterLogs[toISODate(new Date())] ?? 0) >= WATER_GOAL);
  const mealsLogged = useAppStore((s) =>
    [...new Set((s.mealPlans[toISODate(new Date())] ?? []).filter((i) => i.status === 'eaten').map((i) => i.slot))].sort().join(','),
  );
  const nudgeKey =
    profile && !isDemo ? JSON.stringify([profile.reminders, profile.wakeTime, profile.sleepTime, waterDone, mealsLogged, toISODate(new Date())]) : 'off';
  useEffect(() => {
    if (!hydrated) return;
    const s = useAppStore.getState();
    const p = s.profile;
    const today = toISODate(new Date());
    const glasses = s.waterLogs[today] ?? 0;
    const active = selectActiveDates(s).filter((d) => d <= today).sort();
    const ctx = {
      loggedToday: [...new Set((s.mealPlans[today] ?? []).filter((i) => i.status === 'eaten').map((i) => i.slot))],
      selfLoggedDays: p ? selfLoggedDays(s.mealPlans, p, today) : {},
      lastActive: active.at(-1) ?? null,
    };
    scheduleReminders(nudgeKey === 'off' || !p ? [] : planReminders(p, new Date(), glasses, ctx)).catch(() => {});
  }, [nudgeKey, hydrated]);

  useEffect(() => notifee.onForegroundEvent(async (e) => {
    if ((await handleAlarmEvent(e)) === 'open') openAlarm(e.detail.notification?.id ?? null);
    await handleReminderEvent(e);
  }), []);

  const base = isDark ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...base,
    colors: { ...base.colors, background: colors.background, card: colors.surface, text: colors.text, border: colors.border, primary: colors.primary },
  };

  let gate: React.ReactNode = null;
  if (!isBackendConfigured && !__DEV__) {
    gate = (
      <EmptyState
        icon="construct-outline"
        title="Backend not configured"
        message="Add your Supabase URL and anon key to src/config/env.ts, then reload the app."
      />
    );
  } else if (!catalog) {
    gate =
      catalogStatus === 'error' ? (
        <ErrorState title="Couldn’t load your plan data" message={`Check your internet connection and try again.\n(${catalogError})`} onAction={() => loadCatalog({ force: true })} />
      ) : (
        <LoadingState label="Getting your plan ready" />
      );
  }

  if (!splashFinished) {
    return (
      <SafeAreaProvider style={{ backgroundColor: colors.hero }}>
        <StatusBar barStyle="light-content" backgroundColor={colors.hero} />
        <SplashScreen onFinish={() => setSplashFinished(true)} />
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider style={{ backgroundColor: colors.background }}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={colors.background} />
      {/* Wait for persisted state and the saved login so we don't flash onboarding or login for returning users. */}
      {!hydrated || !authReady ? null : gate ? (
        <View style={[styles.gate, { backgroundColor: colors.background }]}>{gate}</View>
      ) : (
        <NavigationContainer
          ref={navigationRef}
          theme={navTheme}
          onReady={async () => {
            const id = await launchedFromAlarm();
            if (id) openAlarm(id);
          }}>
          <RootNavigator />
        </NavigationContainer>
      )}
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  gate: { flex: 1, justifyContent: 'center' },
});
