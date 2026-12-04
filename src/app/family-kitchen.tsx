import { ProScreen } from '@/features/premium/ProGate';
import { FamilyKitchenScreen } from '@/screens/FamilyKitchenScreen';

export default function Route() {
  return (
    <ProScreen feature="family_kitchen">
      <FamilyKitchenScreen />
    </ProScreen>
  );
}
