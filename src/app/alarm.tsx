import { useLocalSearchParams } from 'expo-router';

import { nav } from '@/navigation/nav';
import { AlarmScreen } from '@/screens/AlarmScreen';

export default function Route() {
  const params = useLocalSearchParams<{}>();
  return <AlarmScreen navigation={nav} route={{ params: params as never }} />;
}
