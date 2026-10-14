import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, space, useColors } from '@/design';
import type { FastingRule } from '@/domain/fasting';

interface Props {
  rule: FastingRule;
  day: number;
  total: number;
  onManage: () => void;
}

/** Today's reminder that the plan follows the fast, with the most useful tips. */
export function FastingCard({ rule, day, total, onManage }: Props) {
  const c = useColors();
  return (
    <Card tone="accentSoft">
      <View style={styles.row}>
        <Ionicons name={rule.style === 'roza' ? 'moon' : 'flame'} size={20} color={c.accent} />
        <AppText variant="bodyStrong" style={styles.flex}>
          {rule.label}
          {total > 1 ? ` · day ${day} of ${total}` : ''}
        </AppText>
      </View>
      <AppText variant="small" color="textMuted">
        {rule.style === 'vrat'
          ? 'Today’s food is all phalahar, and your workout is lighter.'
          : rule.style === 'roza'
            ? 'Meals are planned for sehri and iftar. Train after iftar, lighter than usual.'
            : 'Sargi and the meal after moonrise are planned. Today is a rest day.'}
      </AppText>
      <View style={styles.tips}>
        {rule.tips.slice(0, 3).map((t) => (
          <AppText key={t} variant="small">
            • {t}
          </AppText>
        ))}
      </View>
      <Button label="Change or end" variant="ghost" compact onPress={onManage} />
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
  tips: { gap: space.xs, marginTop: space.sm },
});
