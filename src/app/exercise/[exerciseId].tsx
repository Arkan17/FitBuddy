import { useLocalSearchParams } from 'expo-router';

import { nav } from '@/navigation/nav';
import { ExerciseScreen } from '@/screens/ExerciseScreen';

export default function Route() {
  const params = useLocalSearchParams<{ exerciseId: string }>();
  return <ExerciseScreen navigation={nav} route={{ params: params as never }} />;
}
