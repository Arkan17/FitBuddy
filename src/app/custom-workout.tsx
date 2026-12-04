import { useLocalSearchParams } from 'expo-router';

import { ProScreen } from '@/features/premium/ProGate';
import { nav } from '@/navigation/nav';
import { CustomWorkoutScreen } from '@/screens/CustomWorkoutScreen';

export default function Route() {
  const params = useLocalSearchParams<{ workoutId?: string }>();
  return (
    <ProScreen feature="custom_workouts">
      <CustomWorkoutScreen navigation={nav} route={{ params }} />
    </ProScreen>
  );
}
