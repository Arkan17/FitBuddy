import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Card, radius, space, useColors } from '@/design';
import { PROGRAMS, programPhase, programProgress, type ProgramEnrollment } from '@/domain/program';
import type { ISODate } from '@/domain/streaks';

const formatDate = (iso: ISODate) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

/** Where the user is in their program, or a prompt to pick one. */
/** Without `onManage` the card is read-only, e.g. on the screen where the program is changed. */
export function ProgramCard({ program, today, onManage }: { program?: ProgramEnrollment; today: ISODate; onManage?: () => void }) {
  const c = useColors();

  if (!program) {
    return (
      <Pressable accessibilityRole="button" onPress={onManage}>
        <Card tone="accentSoft">
          <View style={styles.row}>
            <View style={[styles.icon, { backgroundColor: c.accent }]}>
              <Ionicons name="flag" size={22} color={c.surface} />
            </View>
            <View style={styles.flex}>
              <AppText variant="bodyStrong">Pick your program</AppText>
              <AppText variant="small" color="textMuted">
                Belly fat, face fat, muscle… choose a goal and a timeline. The whole app follows it.
              </AppText>
            </View>
            <Ionicons name="chevron-forward" size={20} color={c.textMuted} />
          </View>
        </Card>
      </Pressable>
    );
  }

  const def = PROGRAMS[program.key];
  const p = programProgress(program, today);

  return (
    <Card>
      <View style={styles.row}>
        <View style={[styles.icon, { backgroundColor: c.primarySoft }]}>
          <Ionicons name={def.icon} size={22} color={c.primary} />
        </View>
        <View style={styles.flex}>
          <AppText variant="overline" color="textMuted">
            Your program
          </AppText>
          <AppText variant="bodyStrong">
            {def.title} · {program.weeks} weeks
          </AppText>
        </View>
        {onManage ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Change program" onPress={onManage} hitSlop={10}>
            <AppText variant="small" color="primary">
              Change
            </AppText>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.stats}>
        <AppText variant="metric">{p.complete ? 'Done' : `Day ${p.day}`}</AppText>
        <AppText variant="small" color="textMuted">
          {p.complete ? `Finished ${formatDate(p.endDate)}` : `of ${p.totalDays} · ${p.daysLeft} days to go`}
        </AppText>
      </View>

      {/* One segment per week; the current week fills as days pass. */}
      <View style={styles.weeks} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(p.fraction * 100) }}>
        {Array.from({ length: p.totalWeeks }, (_, i) => {
          const fill = Math.max(0, Math.min(1, p.fraction * p.totalWeeks - i));
          return (
            <View key={i} style={[styles.week, { backgroundColor: c.surfaceAlt }]}>
              <View style={[styles.weekFill, { width: `${fill * 100}%`, backgroundColor: fill >= 1 ? c.primary : c.accent }]} />
            </View>
          );
        })}
      </View>
      <View style={styles.rowBetween}>
        <AppText variant="caption" color="textMuted">
          Week {p.week} of {p.totalWeeks}
        </AppText>
        <AppText variant="caption" color="textMuted">
          Ends {formatDate(p.endDate)}
        </AppText>
      </View>
      <AppText variant="small" color="textMuted" style={styles.phase}>
        {programPhase(p)}
      </AppText>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between' },
  icon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  stats: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm, marginTop: space.lg, marginBottom: space.sm },
  weeks: { flexDirection: 'row', gap: 3, marginBottom: space.xs },
  week: { flex: 1, height: 8, borderRadius: radius.pill, overflow: 'hidden' },
  weekFill: { height: '100%', borderRadius: radius.pill },
  phase: { marginTop: space.sm },
});
