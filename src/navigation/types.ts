/** Every screen and its params. Paths for each live in ./nav.ts; routes themselves are files in src/app. */
export type TabParamList = {
  Today: undefined;
  Food: undefined;
  Train: undefined;
  Habits: undefined;
  Coach: undefined;
};

export type RootStackParamList = {
  /** First-launch intro slides. */
  Intro: undefined;
  Onboarding: undefined;
  /** Pick or switch the goal program. */
  Programs: undefined;
  /** Celebration when a program's last day is over. */
  ProgramComplete: undefined;
  Tabs: { screen: keyof TabParamList } | undefined;
  Settings: undefined;
  /** Sign up or log in. Before onboarding, or later from Settings for guests. */
  Account: undefined;
  Exercise: { exerciseId: string };
  /** Full-screen workout alarm, opened from the alarm notification. */
  Alarm: undefined;
  /** Active interactive workout player. */
  WorkoutSession: { sessionId: string };
  /** Cooking quantities for everyone eating from the same kitchen. */
  FamilyKitchen: undefined;
  /** Accountability buddies: streaks, today's status and nudges. */
  Buddies: undefined;
  /** Month calendar, any day's log, and long-term charts. */
  History: undefined;
  /** Build a new workout, or edit one of the user's own. */
  CustomWorkout: { workoutId?: string } | undefined;
  /** Conditions, cycle tracking and pregnancy / postpartum mode. */
  HealthProfile: undefined;
  /** FitBuddy Pro: plans, payment and bonus codes. */
  Premium: { check?: string; feature?: string } | undefined;
};

export type AllParams = RootStackParamList & TabParamList;
export type RouteName = keyof AllParams;

type Args<K extends RouteName> = undefined extends AllParams[K] ? [params?: AllParams[K]] : [params: AllParams[K]];

/** The navigation calls screens use. Backed by Expo Router (see ./nav.ts). */
export interface Nav {
  navigate<K extends RouteName>(name: K, ...params: Args<K>): void;
  replace<K extends RouteName>(name: K, ...params: Args<K>): void;
  goBack(): void;
  canGoBack(): boolean;
}

export type RootScreenProps<K extends keyof RootStackParamList> = {
  navigation: Nav;
  route: { params: RootStackParamList[K] };
};

export type TabScreenProps<K extends keyof TabParamList> = {
  navigation: Nav;
  route: { params: TabParamList[K] };
};
