import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { router, Stack } from 'expo-router';
import * as NativeSplash from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useCatalogStore } from '@/catalog/catalog-store';
import { AppText, Button, EmptyState, ErrorState, LoadingState, space, useColors, useIsDark } from '@/design';
import { WATER_GOAL } from '@/domain/habits';
import { planReminders, selfLoggedDays } from '@/domain/reminders';
import { toISODate } from '@/domain/streaks';
import { useBuddyStatusSync } from '@/features/buddies/use-buddy-status';
import { useNudgePolling } from '@/features/buddies/use-nudges';
import { useHealthSync } from '@/features/health/use-health-sync';
import { usePremiumSync } from '@/features/premium/use-premium';
import { PATHS } from '@/navigation/nav';
import { useActiveAlarm } from '@/screens/AlarmScreen';
import { SplashScreen } from '@/screens/SplashScreen';
import { startAuthListener, syncDown, useAuth } from '@/services/account';
import { handleAlarmEvent, launchedFromAlarm, notifee, scheduleWorkoutAlarms } from '@/services/alarm';
import { isBackendConfigured } from '@/services/firebase';
import { handleReminderEvent, scheduleReminders } from '@/services/reminders';
import { selectActiveDates, useAppStore } from '@/store/app-store';

// Our own animated splash takes over from the native one as soon as JS is running.
NativeSplash.preventAutoHideAsync().catch(() => {});

// Alarm actions (e.g. Snooze) and "+1 glass" on water reminders can arrive while the app is closed.
notifee.onBackgroundEvent(async (event) => {
  await handleAlarmEvent(event);
  await handleReminderEvent(event);
});

function openAlarm(id: string | null) {
  useActiveAlarm.setState({ id });
  router.navigate(PATHS.Alarm);
}

/** A screen crashed: offer a retry instead of a blank app (Expo Router error boundary). */
export function ErrorBoundary({ error, retry }: { error: Error; retry: () => Promise<void> }) {
  const c = useColors();
  return (
    <View style={[styles.center, { backgroundColor: c.background }]}>
      <AppText variant="title">Something went wrong</AppText>
      <AppText variant="body" color="textMuted">
        This screen hit a problem. Your data is safe. ({error.message})
      </AppText>
      <Button label="Try again" icon="refresh" onPress={retry} />
    </View>
  );
}

export default function RootLayout() {
  const [splashFinished, setSplashFinished] = useState(false);
  const hydrated = useAppStore((s) => s.hydrated);
  const authReady = useAuth((s) => s.ready);
  const userId = useAuth((s) => s.userId);
  const profile = useAppStore((s) => s.profile);
  const isDemo = useAppStore((s) => s.isDemo);
  const introSeen = useAppStore((s) => s.introSeen);
  const guest = useAppStore((s) => s.guest);
  const catalog = useCatalogStore((s) => s.catalog);
  const catalogStatus = useCatalogStore((s) => s.status);
  const catalogError = useCatalogStore((s) => s.error);
  const loadCatalog = useCatalogStore((s) => s.load);
  const c = useColors();
  const isDark = useIsDark();

  useEffect(() => {
    NativeSplash.hideAsync().catch(() => {});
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
  usePremiumSync(isBackendConfigured && !!userId && !isDemo ? userId : null);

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

  useEffect(
    () =>
      notifee.onForegroundEvent(async (e) => {
        if ((await handleAlarmEvent(e)) === 'open') openAlarm(e.detail.notification?.id ?? null);
        await handleReminderEvent(e);
      }),
    [],
  );

  // With a backend, people log in, choose to continue as a guest, or look around with the sample profile.
  const loggedIn = userId !== null;
  const needsLogin = isBackendConfigured && !loggedIn && !isDemo && !guest;
  const inApp = profile !== null && !needsLogin;
  const ready = hydrated && authReady && !!catalog;

  // Opened by tapping the workout alarm while the app was closed.
  useEffect(() => {
    if (!ready || !inApp) return;
    launchedFromAlarm().then((id) => id && openAlarm(id));
  }, [ready, inApp]);

  let gate: React.ReactNode = null;
  if (!isBackendConfigured && !__DEV__) {
    gate = (
      <EmptyState
        icon="construct-outline"
        title="Backend not configured"
        message="Add your Firebase config files (google-services.json / GoogleService-Info.plist), then rebuild the app."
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

  const base = isDark ? DarkTheme : DefaultTheme;
  const theme = {
    ...base,
    colors: { ...base.colors, background: c.background, card: c.surface, text: c.text, border: c.border, primary: c.primary },
  };
  const header = {
    headerShown: true,
    headerStyle: { backgroundColor: c.background },
    headerTintColor: c.text,
    headerShadowVisible: false,
  } as const;

  return (
    <SafeAreaProvider style={{ backgroundColor: c.background }}>
      <ThemeProvider value={theme}>
        <StatusBar style={!splashFinished ? 'light' : isDark ? 'light' : 'dark'} />
        {/* Screens are swapped on login and profile state, so logging in, finishing onboarding or
            logging out needs no manual redirect. Intro → Log in → Onboarding (new accounts) → App. */}
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.background } }}>
          <Stack.Protected guard={inApp}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="settings" options={{ ...header, presentation: 'modal', title: 'Profile & settings' }} />
            <Stack.Screen name="exercise/[exerciseId]" options={{ ...header, title: 'How to do it' }} />
            <Stack.Screen name="family-kitchen" options={{ ...header, title: 'Family kitchen' }} />
            <Stack.Screen name="buddies" options={{ ...header, title: 'Buddies' }} />
            <Stack.Screen name="custom-workout" options={{ ...header, presentation: 'modal', title: 'Your workout' }} />
            <Stack.Screen name="health-profile" options={{ ...header, presentation: 'modal', title: 'Health details' }} />
            <Stack.Screen name="history" options={{ ...header, title: 'History' }} />
            <Stack.Screen name="programs" options={{ ...header, presentation: 'modal', title: 'Choose your program' }} />
            <Stack.Screen name="premium" options={{ ...header, presentation: 'modal', title: 'FitBuddy Pro' }} />
            <Stack.Screen name="program-complete" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
            <Stack.Screen name="alarm" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
            <Stack.Screen name="workout/[sessionId]" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
          </Stack.Protected>
          <Stack.Protected guard={inApp || (introSeen && needsLogin)}>
            <Stack.Screen
              name="account"
              options={inApp ? { ...header, presentation: 'modal', title: 'Back up your plan' } : { gestureEnabled: false, animation: 'fade' }}
            />
          </Stack.Protected>
          <Stack.Protected guard={!inApp && !introSeen}>
            <Stack.Screen name="intro" options={{ animation: 'fade' }} />
          </Stack.Protected>
          <Stack.Protected guard={!inApp && introSeen && !needsLogin}>
            <Stack.Screen name="onboarding" options={{ gestureEnabled: false, animation: 'fade' }} />
          </Stack.Protected>
        </Stack>

        {/* Wait for saved state, the saved login and the catalogue so returning users never see onboarding flash. */}
        {!ready || gate ? (
          <View style={[StyleSheet.absoluteFill, styles.gate, { backgroundColor: c.background }]}>{gate}</View>
        ) : null}
        {!splashFinished ? (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: c.hero }]}>
            <SplashScreen onFinish={() => setSplashFinished(true)} />
          </View>
        ) : null}
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  gate: { justifyContent: 'center' },
  center: { flex: 1, justifyContent: 'center', padding: space.xl, gap: space.md },
});
