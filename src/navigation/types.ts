import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps, NavigatorScreenParams } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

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
  Tabs: NavigatorScreenParams<TabParamList>;
  Settings: undefined;
  /** Sign up or log in with an email code. Required before onboarding. */
  Account: undefined;
  Exercise: { exerciseId: string };
  /** Full-screen workout alarm, opened from the alarm notification. */
  Alarm: undefined;
  /** Active interactive workout player. */
  WorkoutSession: { sessionId: string };
  /** Cooking quantities for everyone eating from the same kitchen. */
  FamilyKitchen: undefined;
};

export type RootScreenProps<T extends keyof RootStackParamList> = NativeStackScreenProps<RootStackParamList, T>;

export type TabScreenProps<T extends keyof TabParamList> = CompositeScreenProps<
  BottomTabScreenProps<TabParamList, T>,
  NativeStackScreenProps<RootStackParamList>
>;
