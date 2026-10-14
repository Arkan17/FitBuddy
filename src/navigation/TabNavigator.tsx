import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons, type IoniconsIconName } from '@react-native-vector-icons/ionicons/static';

import { fonts, useColors } from '@/design';
import { CoachScreen } from '@/screens/CoachScreen';
import { FoodScreen } from '@/screens/FoodScreen';
import { HabitsScreen } from '@/screens/HabitsScreen';
import { TodayScreen } from '@/screens/TodayScreen';
import { TrainScreen } from '@/screens/TrainScreen';

import type { TabParamList } from './types';

const Tab = createBottomTabNavigator<TabParamList>();

const ICONS: Record<keyof TabParamList, [IoniconsIconName, IoniconsIconName]> = {
  Today: ['sunny-outline', 'sunny'],
  Food: ['restaurant-outline', 'restaurant'],
  Train: ['barbell-outline', 'barbell'],
  Habits: ['checkmark-circle-outline', 'checkmark-circle'],
  Coach: ['chatbubble-ellipses-outline', 'chatbubble-ellipses'],
};

function TabIcon({ route, color, focused, size }: { route: keyof TabParamList; color: string; focused: boolean; size: number }) {
  const [icon, activeIcon] = ICONS[route];
  return <Ionicons name={focused ? activeIcon : icon} color={color} size={size} />;
}

export function TabNavigator() {
  const c = useColors();

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: c.primary,
        tabBarInactiveTintColor: c.textMuted,
        tabBarStyle: { backgroundColor: c.surface, borderTopColor: c.border },
        tabBarLabelStyle: { fontFamily: fonts.bodySemibold, fontSize: 11 },
        tabBarIcon: (props) => <TabIcon route={route.name} {...props} />,
      })}>
      <Tab.Screen name="Today" component={TodayScreen} />
      <Tab.Screen name="Food" component={FoodScreen} />
      <Tab.Screen name="Train" component={TrainScreen} />
      <Tab.Screen name="Habits" component={HabitsScreen} />
      <Tab.Screen name="Coach" component={CoachScreen} />
    </Tab.Navigator>
  );
}
