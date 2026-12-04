import { useLocalSearchParams } from 'expo-router';

import { nav } from '@/navigation/nav';
import { WorkoutSessionScreen } from '@/screens/WorkoutSessionScreen';

export default function Route() {
  const params = useLocalSearchParams<{ sessionId: string }>();
  return <WorkoutSessionScreen navigation={nav} route={{ params: params as never }} />;
}
