import { useLocalSearchParams } from 'expo-router';

import { nav } from '@/navigation/nav';
import { HealthProfileScreen } from '@/screens/HealthProfileScreen';

export default function Route() {
  const params = useLocalSearchParams<{}>();
  return <HealthProfileScreen navigation={nav} route={{ params: params as never }} />;
}
