import { router } from 'expo-router';

import type { AllParams, Nav, RouteName, TabParamList } from './types';

/** Where each screen lives in src/app. */
export const PATHS = {
  Today: '/',
  Food: '/food',
  Train: '/train',
  Habits: '/habits',
  Coach: '/coach',
  Tabs: '/',
  Intro: '/intro',
  Onboarding: '/onboarding',
  Account: '/account',
  Settings: '/settings',
  Programs: '/programs',
  ProgramComplete: '/program-complete',
  Exercise: '/exercise/[exerciseId]',
  Alarm: '/alarm',
  WorkoutSession: '/workout/[sessionId]',
  FamilyKitchen: '/family-kitchen',
  Buddies: '/buddies',
  History: '/history',
  CustomWorkout: '/custom-workout',
  HealthProfile: '/health-profile',
  Premium: '/premium',
} as const satisfies Record<RouteName, string>;

const TAB_PATHS: Record<keyof TabParamList, string> = {
  Today: PATHS.Today,
  Food: PATHS.Food,
  Train: PATHS.Train,
  Habits: PATHS.Habits,
  Coach: PATHS.Coach,
};

/** The href for a screen; "Tabs" with a screen param goes straight to that tab. */
export function hrefFor(name: RouteName, params?: AllParams[RouteName]) {
  if (name === 'Tabs') {
    const tab = (params as AllParams['Tabs'])?.screen;
    return tab ? TAB_PATHS[tab] : PATHS.Today;
  }
  const clean = params
    ? Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)]))
    : undefined;
  return clean && Object.keys(clean).length ? { pathname: PATHS[name], params: clean } : PATHS[name];
}

export const nav: Nav = {
  navigate: (name, ...params) => router.navigate(hrefFor(name, params[0]) as never),
  replace: (name, ...params) => router.replace(hrefFor(name, params[0]) as never),
  // Opened from a notification or a link there may be nothing to go back to: land on Today.
  goBack: () => (router.canGoBack() ? router.back() : router.replace(PATHS.Today)),
  canGoBack: () => router.canGoBack(),
};

/** Drop-in for the screens' navigation hook. */
export function useNavigation<T extends Nav = Nav>(): T {
  return nav as T;
}
