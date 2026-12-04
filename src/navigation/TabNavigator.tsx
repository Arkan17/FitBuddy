import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import {
  Ionicons,
  type IoniconsIconName,
} from '@react-native-vector-icons/ionicons/static';

import { fonts, useColors } from '@/design';
import type { Profile } from '@/domain/profile';
import { useWidgetSync } from '@/features/widget/use-widget-sync';
import { CoachScreen } from '@/screens/CoachScreen';
import { FoodScreen } from '@/screens/FoodScreen';
import { HabitsScreen } from '@/screens/HabitsScreen';
import { TodayScreen } from '@/screens/TodayScreen';
import { TrainScreen } from '@/screens/TrainScreen';
import { useAppStore } from '@/store/app-store';

import type { TabParamList } from './types';

const Tab = createBottomTabNavigator<TabParamList>();

const ICONS: Record<keyof TabParamList, [IoniconsIconName, IoniconsIconName]> =
  {
    Today: ['sunny-outline', 'sunny'],
    Food: ['restaurant-outline', 'restaurant'],
    Train: ['barbell-outline', 'barbell'],
    Habits: ['checkmark-circle-outline', 'checkmark-circle'],
    Coach: ['chatbubble-ellipses-outline', 'chatbubble-ellipses'],
  };

type TabIconProps = { color: string; focused: boolean; size: number };

// One stable render function per tab, so the icon isn't a new component type on every render.
const TAB_ICONS = Object.fromEntries(
  (Object.keys(ICONS) as (keyof TabParamList)[]).map(route => [
    route,
    ({ color, focused, size }: TabIconProps) => (
      <Ionicons
        name={ICONS[route][focused ? 1 : 0]}
        color={color}
        size={size}
      />
    ),
  ]),
) as Record<keyof TabParamList, (props: TabIconProps) => React.ReactNode>;

/** Renders nothing; keeps the home-screen widget up to date while the app is open. */
function WidgetSync({ profile }: { profile: Profile }) {
  useWidgetSync(profile);
  return null;
}

export function TabNavigator() {
  const c = useColors();
  const profile = useAppStore(s => s.profile);

  return (
    <>
      {profile ? <WidgetSync profile={profile} /> : null}
      <Tab.Navigator
        screenOptions={({ route }) => ({
          headerShown: false,
          tabBarActiveTintColor: c.primary,
          tabBarInactiveTintColor: c.textMuted,
          tabBarStyle: { backgroundColor: c.surface, borderTopColor: c.border },
          tabBarLabelStyle: { fontFamily: fonts.bodySemibold, fontSize: 11 },
          tabBarIcon: TAB_ICONS[route.name],
        })}
      >
        <Tab.Screen name="Today" component={TodayScreen} />
        <Tab.Screen name="Food" component={FoodScreen} />
        <Tab.Screen name="Train" component={TrainScreen} />
        <Tab.Screen name="Habits" component={HabitsScreen} />
        <Tab.Screen name="Coach" component={CoachScreen} />
      </Tab.Navigator>
    </>
  );
}
