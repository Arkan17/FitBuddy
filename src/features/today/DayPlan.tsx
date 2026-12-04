import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { AppText, Card, radius, space, useColors, type ColorName } from '@/design';
import { PROGRAMS, type ProgramEnrollment, type ProgramProgress } from '@/domain/program';
import type { DailyTip } from '@/domain/tips';

type IconName = ComponentProps<typeof Ionicons>['name'];

// ---------------------------------------------------------------------------
// Today's checklist
// ---------------------------------------------------------------------------

/**
 * Where one thing on today's plan stands.
 * - done: finished (or consciously skipped)
 * - now: due right now
 * - missed: its time passed without a log
 * - later: still to come today
 * - info: nothing to tick (e.g. a rest day)
 */
export type PlanStatus = 'done' | 'now' | 'missed' | 'later' | 'info';

export interface PlanItem {
  key: string;
  icon: IconName;
  title: string;
  detail: string;
  status: PlanStatus;
  /** Right-hand label when there is no action, e.g. "1:00 pm". */
  time?: string;
  onPress: () => void;
  /** A one-tap action on the row itself, e.g. "+1 glass" or "Log it". */
  action?: { label: string; onPress: () => void; icon?: IconName };
}

const STATUS_LOOK: Record<PlanStatus, { icon: IconName; color: ColorName; label: string }> = {
  done: { icon: 'checkmark-circle', color: 'primary', label: 'Done' },
  now: { icon: 'radio-button-on', color: 'accent', label: 'Now' },
  missed: { icon: 'alert-circle', color: 'danger', label: 'Not logged' },
  later: { icon: 'ellipse-outline', color: 'textMuted', label: 'Later' },
  info: { icon: 'leaf-outline', color: 'textMuted', label: '' },
};

/** Counts toward "x of y done": everything except plain info rows. */
export const countsTowardDay = (i: PlanItem) => i.status !== 'info';

/** The day as one checklist, in the order it happens. Each row opens where you act on it. */
export function DayPlan({ items }: { items: PlanItem[] }) {
  const c = useColors();
  return (
    <Card padded={false}>
      {items.map((item, i) => (
        <View key={item.key}>
          {i > 0 ? <View style={[styles.divider, { backgroundColor: c.border }]} /> : null}
          <PlanRow item={item} />
        </View>
      ))}
    </Card>
  );
}

function PlanRow({ item }: { item: PlanItem }) {
  const c = useColors();
  const look = STATUS_LOOK[item.status];
  const highlight = item.status === 'now';
  const statusWord = look.label ? `${look.label}. ` : '';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.title}. ${statusWord}${item.detail}`}
      onPress={item.onPress}
      style={({ pressed }) => [
        styles.row,
        highlight && { backgroundColor: c.accentSoft },
        pressed && { backgroundColor: c.surfaceAlt },
      ]}>
      <View style={[styles.iconWrap, { backgroundColor: item.status === 'done' ? c.primarySoft : c.surfaceAlt }]}>
        <Ionicons name={item.icon} size={20} color={item.status === 'done' ? c.primary : c.text} />
      </View>
      <View style={styles.text}>
        <View style={styles.titleLine}>
          <AppText variant="bodyStrong" numberOfLines={1} style={[styles.shrink, item.status === 'done' && { color: c.textMuted }]}>
            {item.title}
          </AppText>
          {item.status === 'now' || item.status === 'missed' ? (
            <View style={[styles.badge, { backgroundColor: item.status === 'now' ? c.accent : c.dangerSoft }]}>
              <AppText variant="caption" style={{ color: item.status === 'now' ? c.onPrimary : c.danger }}>
                {look.label}
              </AppText>
            </View>
          ) : null}
        </View>
        <AppText variant="small" color="textMuted" numberOfLines={2}>
          {item.detail}
        </AppText>
      </View>
      {item.action ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${item.action.label}: ${item.title}`}
          hitSlop={8}
          onPress={item.action.onPress}
          style={({ pressed }) => [styles.action, { backgroundColor: c.primary, opacity: pressed ? 0.85 : 1 }]}>
          {item.action.icon ? <Ionicons name={item.action.icon} size={16} color={c.onPrimary} /> : null}
          <AppText variant="small" style={{ color: c.onPrimary }}>
            {item.action.label}
          </AppText>
        </Pressable>
      ) : item.status === 'done' ? (
        <Ionicons name={look.icon} size={24} color={c[look.color]} />
      ) : item.time ? (
        <AppText variant="small" color="textMuted">
          {item.time}
        </AppText>
      ) : (
        <Ionicons name="chevron-forward" size={18} color={c.textMuted} />
      )}
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// Day summary: one ring for "how is today going", three numbers that matter
// ---------------------------------------------------------------------------

export interface DayStat {
  label: string;
  value: string;
  target: string;
  /** 0–1 */
  progress: number;
}

export function DaySummary({ done, total, stats, onPress }: { done: number; total: number; stats: DayStat[]; onPress: () => void }) {
  const c = useColors();
  const message =
    total === 0
      ? 'Nothing planned today'
      : done === total
      ? 'Everything done today. Great job!'
      : done === 0
      ? 'Let’s get the first one done'
      : `${total - done} left for today`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${done} of ${total} done today. ${stats.map((s) => `${s.label} ${s.value} of ${s.target}`).join('. ')}. Open food details`}
      onPress={onPress}
      style={({ pressed }) => [styles.summary, { backgroundColor: c.surface, borderColor: c.border }, pressed && styles.pressed]}>
      <View style={styles.summaryTop}>
        <Ring progress={total ? done / total : 0} label={`${done}/${total}`} />
        <View style={styles.text}>
          <AppText variant="overline" color="primary">
            Today’s progress
          </AppText>
          <AppText variant="heading">{message}</AppText>
        </View>
      </View>
      <View style={styles.stats}>
        {stats.map((s) => (
          <View key={s.label} style={styles.stat}>
            <AppText variant="caption" color="textMuted">
              {s.label}
            </AppText>
            <AppText variant="bodyStrong">
              {s.value}
              <AppText variant="caption" color="textMuted">
                {' '}
                / {s.target}
              </AppText>
            </AppText>
            <View style={[styles.track, { backgroundColor: c.surfaceAlt }]}>
              <View style={[styles.fill, { backgroundColor: c.primary, width: `${Math.round(Math.min(1, Math.max(0, s.progress)) * 100)}%` }]} />
            </View>
          </View>
        ))}
      </View>
    </Pressable>
  );
}

const RING = 64;
const STROKE = 7;

function Ring({ progress, label }: { progress: number; label: string }) {
  const c = useColors();
  const r = (RING - STROKE) / 2;
  const circumference = 2 * Math.PI * r;
  const p = Math.min(1, Math.max(0, progress));
  return (
    <View style={styles.ring}>
      <Svg width={RING} height={RING}>
        <Circle cx={RING / 2} cy={RING / 2} r={r} stroke={c.surfaceAlt} strokeWidth={STROKE} fill="none" />
        <Circle
          cx={RING / 2}
          cy={RING / 2}
          r={r}
          stroke={c.primary}
          strokeWidth={STROKE}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={circumference * (1 - p)}
          transform={`rotate(-90 ${RING / 2} ${RING / 2})`}
        />
      </Svg>
      <View style={styles.ringLabel}>
        <AppText variant="bodyStrong">{label}</AppText>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Program: one slim line saying which goal the whole plan follows
// ---------------------------------------------------------------------------

export function ProgramStrip({ program, progress, onPress }: { program?: ProgramEnrollment; progress: ProgramProgress | null; onPress: () => void }) {
  const c = useColors();
  const def = program ? PROGRAMS[program.key] : null;
  const title = def ? def.title : 'Pick a goal';
  const detail = !def || !progress ? 'Choose a goal and timeline. Your whole plan follows it.' : progress.complete ? 'Program complete' : `Day ${progress.day} of ${progress.totalDays}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Program: ${title}. ${detail}. Change program`}
      onPress={onPress}
      style={({ pressed }) => [styles.program, { backgroundColor: c.surface, borderColor: c.border }, pressed && styles.pressed]}>
      <Ionicons name={def?.icon ?? 'flag-outline'} size={18} color={c.primary} />
      <View style={styles.text}>
        <View style={styles.titleLine}>
          <AppText variant="small" style={styles.shrink} numberOfLines={1}>
            {title}
          </AppText>
          <AppText variant="small" color="textMuted" numberOfLines={1}>
            {detail}
          </AppText>
        </View>
        {progress ? (
          <View style={[styles.track, styles.programTrack, { backgroundColor: c.surfaceAlt }]}>
            <View style={[styles.fill, { backgroundColor: c.primary, width: `${Math.round(progress.fraction * 100)}%` }]} />
          </View>
        ) : null}
      </View>
      <Ionicons name="chevron-forward" size={16} color={c.textMuted} />
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// Lesson of the day
// ---------------------------------------------------------------------------

const TOPIC_ICON: Record<DailyTip['topic'], IconName> = {
  food: 'restaurant-outline',
  training: 'barbell-outline',
  body: 'body-outline',
  habit: 'sparkles-outline',
};

export function TipCard({ tip, onMore }: { tip: DailyTip; onMore: () => void }) {
  const c = useColors();
  return (
    <Card tone="primarySoft">
      <View style={styles.tipHead}>
        <Ionicons name={TOPIC_ICON[tip.topic]} size={16} color={c.primary} />
        <AppText variant="overline" color="primary" style={styles.shrink}>
          Learn in 30 seconds
        </AppText>
      </View>
      <AppText variant="heading" style={styles.tipTitle}>
        {tip.title}
      </AppText>
      <AppText variant="small">{tip.body}</AppText>
      <Pressable accessibilityRole="button" onPress={onMore} hitSlop={8} style={styles.tipMore}>
        <AppText variant="small" color="primary">
          Ask the coach
        </AppText>
        <Ionicons name="arrow-forward" size={14} color={c.primary} />
      </Pressable>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Shortcuts: small round buttons for things you open now and then
// ---------------------------------------------------------------------------

export interface Shortcut {
  key: string;
  icon: IconName;
  label: string;
  onPress: () => void;
}

export function ShortcutRow({ items }: { items: Shortcut[] }) {
  const c = useColors();
  return (
    <View style={styles.shortcuts}>
      {items.map((s) => (
        <Pressable key={s.key} accessibilityRole="button" accessibilityLabel={s.label} onPress={s.onPress} style={({ pressed }) => [styles.shortcut, pressed && styles.pressed]}>
          <View style={[styles.shortcutIcon, { backgroundColor: c.surface, borderColor: c.border }]}>
            <Ionicons name={s.icon} size={22} color={c.primary} />
          </View>
          <AppText variant="caption" align="center" numberOfLines={2}>
            {s.label}
          </AppText>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md, minHeight: 64 },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: space.lg + 40 + space.md },
  iconWrap: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: space.xxs },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  shrink: { flexShrink: 1 },
  badge: { paddingHorizontal: space.sm, paddingVertical: 1, borderRadius: radius.pill },
  action: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingHorizontal: space.md, height: 36, borderRadius: radius.pill },
  summary: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.lg, gap: space.lg },
  summaryTop: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  pressed: { opacity: 0.85 },
  stats: { flexDirection: 'row', gap: space.md },
  stat: { flex: 1, gap: space.xxs },
  track: { height: 6, borderRadius: 3, overflow: 'hidden', marginTop: space.xs },
  fill: { height: 6, borderRadius: 3 },
  ring: { width: RING, height: RING, alignItems: 'center', justifyContent: 'center' },
  ringLabel: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  program: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: space.lg, paddingVertical: space.md },
  programTrack: { marginTop: space.xs },
  tipHead: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  tipTitle: { marginTop: space.sm, marginBottom: space.xs },
  tipMore: { flexDirection: 'row', alignItems: 'center', gap: space.xs, marginTop: space.md, alignSelf: 'flex-start' },
  shortcuts: { flexDirection: 'row', gap: space.sm },
  shortcut: { flex: 1, alignItems: 'center', gap: space.xs },
  shortcutIcon: { width: 56, height: 56, borderRadius: 28, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
});
