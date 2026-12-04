import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { StyleSheet, View } from 'react-native';

import { AppText, Card, space, useColors } from '@/design';
import type { Profile } from '@/domain/profile';
import type { ISODate } from '@/domain/streaks';
import { CONDITION_TIPS, cycleStatus, phaseAdvice, pregnancyNote, waterWeightLikely } from '@/domain/womens-health';

/** One tip a day from the user's conditions, so it changes without repeating every visit. */
export function conditionTipFor(profile: Profile, date: ISODate): string | null {
  const tips = (profile.conditions ?? []).flatMap((k) => CONDITION_TIPS[k]);
  if (!tips.length) return null;
  const dayNumber = Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
  return tips[dayNumber % tips.length];
}

/** Today's pregnancy, cycle and condition guidance, when any is set up. Renders nothing otherwise. */
export function HealthCard({ profile, date }: { profile: Profile; date: ISODate }) {
  const c = useColors();
  const status = profile.cycle && !profile.pregnancy ? cycleStatus(profile.cycle, date) : null;
  const advice = status ? phaseAdvice(status) : null;
  const tip = conditionTipFor(profile, date);
  if (!profile.pregnancy && !advice && !tip) return null;

  return (
    <Card tone="primarySoft">
      {profile.pregnancy ? (
        <Row icon="flower" title={profile.pregnancy.stage === 'pregnant' ? 'Pregnancy mode' : 'After birth'} text={pregnancyNote(profile.pregnancy, date)} color={c.primary} />
      ) : null}
      {advice && status ? (
        <Row
          icon="water"
          title={advice.title}
          text={`${advice.training}${waterWeightLikely(status) && status.phase === 'period' ? ' The scale may read a little higher for a few days; that’s water.' : ''}`}
          color={c.primary}
        />
      ) : null}
      {tip ? <Row icon="medkit" title="Health tip" text={tip} color={c.primary} /> : null}
    </Card>
  );
}

function Row({ icon, title, text, color }: { icon: 'flower' | 'water' | 'medkit'; title: string; text: string; color: string }) {
  return (
    <View style={styles.row} accessible accessibilityLabel={`${title}. ${text}`}>
      <Ionicons name={icon} size={20} color={color} />
      <View style={styles.flex}>
        <AppText variant="bodyStrong">{title}</AppText>
        <AppText variant="small" color="textMuted">
          {text}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  flex: { flex: 1, gap: space.xxs },
});
