import { createNavigationContainerRef, DarkTheme, DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { useEffect, useState } from 'react';
import { StatusBar, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useCatalogStore } from '@/catalog/catalog-store';
import { EmptyState, ErrorState, LoadingState, useColors, useIsDark } from '@/design';
import { RootNavigator } from '@/navigation/RootNavigator';
import type { RootStackParamList } from '@/navigation/types';
import { useActiveAlarm } from '@/screens/AlarmScreen';
import { SplashScreen } from '@/screens/SplashScreen';
import { handleAlarmEvent, launchedFromAlarm, notifee, scheduleWorkoutAlarms } from '@/services/alarm';
import { startAuthListener, syncDown, useAuth } from '@/services/account';
import { isBackendConfigured } from '@/services/supabase';
import { useAppStore } from '@/store/app-store';

// Dev builds without Supabase keys run on the bundled seed catalogue. Metro strips this from release builds.
if (__DEV__ && !isBackendConfigured) {
  const { testCatalog } = require('@/catalog/__fixtures__/catalog') as typeof import('@/catalog/__fixtures__/catalog');
  useCatalogStore.persist.onFinishHydration(() => useCatalogStore.setState({ catalog: testCatalog, status: 'ready' }));
}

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

  useEffect(() => notifee.onForegroundEvent(async (e) => {
    if ((await handleAlarmEvent(e)) === 'open') openAlarm(e.detail.notification?.id ?? null);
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
        <View style={{ flex: 1, backgroundColor: colors.background, justifyContent: 'center' }}>{gate}</View>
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
