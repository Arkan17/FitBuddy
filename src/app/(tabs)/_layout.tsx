import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';

import { fonts, useColors } from '@/design';
import type { Profile } from '@/domain/profile';
import { useWidgetSync } from '@/features/widget/use-widget-sync';
import { useAppStore } from '@/store/app-store';

type IconName = ComponentProps<typeof Ionicons>['name'];

const TABS: { name: string; title: string; icon: [IconName, IconName] }[] = [
  { name: 'index', title: 'Today', icon: ['sunny-outline', 'sunny'] },
  { name: 'food', title: 'Food', icon: ['restaurant-outline', 'restaurant'] },
  { name: 'train', title: 'Train', icon: ['barbell-outline', 'barbell'] },
  { name: 'habits', title: 'Habits', icon: ['checkmark-circle-outline', 'checkmark-circle'] },
  { name: 'coach', title: 'Coach', icon: ['chatbubble-ellipses-outline', 'chatbubble-ellipses'] },
];

/** Renders nothing; keeps the home-screen widget up to date while the app is open. */
function WidgetSync({ profile }: { profile: Profile }) {
  useWidgetSync(profile);
  return null;
}

export default function TabLayout() {
  const c = useColors();
  const profile = useAppStore((s) => s.profile);

  return (
    <>
      {profile ? <WidgetSync profile={profile} /> : null}
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: c.primary,
          tabBarInactiveTintColor: c.textMuted,
          tabBarStyle: { backgroundColor: c.surface, borderTopColor: c.border },
          tabBarLabelStyle: { fontFamily: fonts.bodySemibold, fontSize: 11 },
        }}
      >
        {TABS.map((t) => (
          <Tabs.Screen
            key={t.name}
            name={t.name}
            options={{
              title: t.title,
              tabBarIcon: ({ color, focused, size }) => <Ionicons name={t.icon[focused ? 1 : 0]} color={color as string} size={size} />,
            }}
          />
        ))}
      </Tabs>
    </>
  );
}
