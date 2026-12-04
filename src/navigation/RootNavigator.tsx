import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { useColors } from '@/design';
import { AccountScreen } from '@/screens/AccountScreen';
import { AlarmScreen } from '@/screens/AlarmScreen';
import { BuddiesScreen } from '@/screens/BuddiesScreen';
import { CustomWorkoutScreen } from '@/screens/CustomWorkoutScreen';
import { ExerciseScreen } from '@/screens/ExerciseScreen';
import { FamilyKitchenScreen } from '@/screens/FamilyKitchenScreen';
import { HealthProfileScreen } from '@/screens/HealthProfileScreen';
import { HistoryScreen } from '@/screens/HistoryScreen';
import { IntroScreen } from '@/screens/IntroScreen';
import { OnboardingScreen } from '@/screens/OnboardingScreen';
import { ProgramCompleteScreen } from '@/screens/ProgramCompleteScreen';
import { ProgramsScreen } from '@/screens/ProgramsScreen';
import { SettingsScreen } from '@/screens/SettingsScreen';
import { WorkoutSessionScreen } from '@/screens/WorkoutSessionScreen';
import { useAuth } from '@/services/account';
import { isBackendConfigured } from '@/services/supabase';
import { useAppStore } from '@/store/app-store';

import { TabNavigator } from './TabNavigator';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

export function RootNavigator() {
  const hasProfile = useAppStore((s) => s.profile !== null);
  const isDemo = useAppStore((s) => s.isDemo);
  const introSeen = useAppStore((s) => s.introSeen);
  const guest = useAppStore((s) => s.guest);
  const loggedIn = useAuth((s) => s.userId !== null);
  const c = useColors();

  // With a backend, people log in, choose to continue as a guest, or look around with the sample profile.
  const needsLogin = isBackendConfigured && !loggedIn && !isDemo && !guest;

  // Screens are swapped on login and profile state, so logging in, finishing onboarding or logging out needs no manual redirect.
  // Intro → Sign up / log in → Onboarding (new accounts only) → App.
  return (
    <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.background } }}>
      {hasProfile && !needsLogin ? (
        <Stack.Group>
          <Stack.Screen name="Tabs" component={TabNavigator} />
          <Stack.Screen
            name="Settings"
            component={SettingsScreen}
            options={{
              presentation: 'modal',
              headerShown: true,
              title: 'Profile & settings',
              headerStyle: { backgroundColor: c.background },
              headerTintColor: c.text,
              headerShadowVisible: false,
            }}
          />
          <Stack.Screen
            name="Exercise"
            component={ExerciseScreen}
            options={{
              headerShown: true,
              title: 'How to do it',
              headerStyle: { backgroundColor: c.background },
              headerTintColor: c.text,
              headerShadowVisible: false,
            }}
          />
          <Stack.Screen
            name="FamilyKitchen"
            component={FamilyKitchenScreen}
            options={{
              headerShown: true,
              title: 'Family kitchen',
              headerStyle: { backgroundColor: c.background },
              headerTintColor: c.text,
              headerShadowVisible: false,
            }}
          />
          <Stack.Screen
            name="Buddies"
            component={BuddiesScreen}
            options={{
              headerShown: true,
              title: 'Buddies',
              headerStyle: { backgroundColor: c.background },
              headerTintColor: c.text,
              headerShadowVisible: false,
            }}
          />
          <Stack.Screen
            name="CustomWorkout"
            component={CustomWorkoutScreen}
            options={{
              presentation: 'modal',
              headerShown: true,
              title: 'Your workout',
              headerStyle: { backgroundColor: c.background },
              headerTintColor: c.text,
              headerShadowVisible: false,
            }}
          />
          <Stack.Screen
            name="HealthProfile"
            component={HealthProfileScreen}
            options={{
              presentation: 'modal',
              headerShown: true,
              title: 'Health details',
              headerStyle: { backgroundColor: c.background },
              headerTintColor: c.text,
              headerShadowVisible: false,
            }}
          />
          <Stack.Screen
            name="History"
            component={HistoryScreen}
            options={{
              headerShown: true,
              title: 'History',
              headerStyle: { backgroundColor: c.background },
              headerTintColor: c.text,
              headerShadowVisible: false,
            }}
          />
          <Stack.Screen
            name="Programs"
            component={ProgramsScreen}
            options={{
              presentation: 'modal',
              headerShown: true,
              title: 'Choose your program',
              headerStyle: { backgroundColor: c.background },
              headerTintColor: c.text,
              headerShadowVisible: false,
            }}
          />
          <Stack.Screen
            name="Account"
            component={AccountScreen}
            options={{
              presentation: 'modal',
              headerShown: true,
              title: 'Back up your plan',
              headerStyle: { backgroundColor: c.background },
              headerTintColor: c.text,
              headerShadowVisible: false,
            }}
          />
          <Stack.Screen name="ProgramComplete" component={ProgramCompleteScreen} options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
          <Stack.Screen name="Alarm" component={AlarmScreen} options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
          <Stack.Screen name="WorkoutSession" component={WorkoutSessionScreen} options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
        </Stack.Group>
      ) : !introSeen ? (
        <Stack.Screen name="Intro" component={IntroScreen} options={{ animation: 'fade' }} />
      ) : needsLogin ? (
        <Stack.Screen name="Account" component={AccountScreen} options={{ gestureEnabled: false, animation: 'fade' }} />
      ) : (
        <Stack.Screen name="Onboarding" component={OnboardingScreen} options={{ gestureEnabled: false, animation: 'fade' }} />
      )}
    </Stack.Navigator>
  );
}
