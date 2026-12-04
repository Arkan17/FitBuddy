import { useLocalSearchParams } from 'expo-router';

import { nav } from '@/navigation/nav';
import { PremiumScreen } from '@/screens/PremiumScreen';

export default function Route() {
  const params = useLocalSearchParams<{ check?: string; feature?: string }>();
  return <PremiumScreen navigation={nav} route={{ params }} />;
}
