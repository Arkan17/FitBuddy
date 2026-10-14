import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import type { ComponentProps, ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { useColors } from '../theme';
import { radius, space } from '../tokens';
import { AppText } from './AppText';
import { Button } from './Button';

type IconName = ComponentProps<typeof Ionicons>['name'];

const BANNER_TONES = {
  info: { bg: 'primarySoft', fg: 'primary', icon: 'information-circle' },
  caution: { bg: 'cautionSoft', fg: 'caution', icon: 'alert-circle' },
  consult: { bg: 'dangerSoft', fg: 'danger', icon: 'medkit' },
} as const;

interface BannerProps {
  tone: keyof typeof BANNER_TONES;
  title: string;
  children?: ReactNode;
}

export function Banner({ tone, title, children }: BannerProps) {
  const c = useColors();
  const t = BANNER_TONES[tone];
  return (
    <View accessibilityRole="summary" style={[styles.banner, { backgroundColor: c[t.bg] }]}>
      <Ionicons name={t.icon} size={22} color={c[t.fg]} />
      <View style={styles.bannerText}>
        <AppText variant="bodyStrong" color={t.fg}>
          {title}
        </AppText>
        {typeof children === 'string' ? <AppText variant="small">{children}</AppText> : children}
      </View>
    </View>
  );
}

/** Marks a nutrition value as an estimate or as verified from a label. */
export function SourceBadge({ source }: { source: 'estimated' | 'verified' }) {
  const c = useColors();
  const verified = source === 'verified';
  return (
    <View
      accessibilityLabel={verified ? 'Verified from label' : 'Estimated value'}
      style={[styles.badge, { backgroundColor: verified ? c.primarySoft : c.accentSoft }]}>
      <Ionicons name={verified ? 'checkmark-circle' : 'ellipse-outline'} size={12} color={verified ? c.primary : c.accent} />
      <AppText variant="caption" color={verified ? 'primary' : 'accent'}>
        {verified ? 'Verified' : 'Estimate'}
      </AppText>
    </View>
  );
}

interface StateProps {
  icon?: IconName;
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({ icon = 'leaf-outline', title, message, actionLabel, onAction }: StateProps) {
  const c = useColors();
  return (
    <View style={styles.state}>
      <View style={[styles.stateIcon, { backgroundColor: c.primarySoft }]}>
        <Ionicons name={icon} size={28} color={c.primary} />
      </View>
      <AppText variant="heading" align="center">
        {title}
      </AppText>
      <AppText variant="body" color="textMuted" align="center">
        {message}
      </AppText>
      {actionLabel && onAction ? <Button label={actionLabel} onPress={onAction} variant="secondary" compact /> : null}
    </View>
  );
}

export function ErrorState({ title = 'Something went wrong', message, actionLabel = 'Try again', onAction }: Partial<StateProps> & { message: string }) {
  return <EmptyState icon="cloud-offline-outline" title={title} message={message} actionLabel={actionLabel} onAction={onAction} />;
}

export function LoadingState({ label = 'Loading' }: { label?: string }) {
  const c = useColors();
  return (
    <View style={styles.state} accessibilityLabel={label} accessibilityRole="progressbar">
      <ActivityIndicator size="large" color={c.primary} />
      <AppText variant="small" color="textMuted">
        {label}…
      </AppText>
    </View>
  );
}

export function ProgressBar({ value, color = 'primary' }: { value: number; color?: 'primary' | 'accent' | 'protein' }) {
  const c = useColors();
  const pct = Math.max(0, Math.min(1, value));
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(pct * 100) }}
      style={[styles.track, { backgroundColor: c.surfaceAlt }]}>
      <View style={[styles.fill, { width: `${pct * 100}%`, backgroundColor: c[color] }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { flexDirection: 'row', gap: space.md, padding: space.lg, borderRadius: radius.md, alignItems: 'flex-start' },
  bannerText: { flex: 1, gap: space.xs },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xxs + 2,
    paddingHorizontal: space.sm,
    paddingVertical: space.xxs,
    borderRadius: radius.pill,
    alignSelf: 'flex-start',
  },
  state: { alignItems: 'center', justifyContent: 'center', gap: space.md, padding: space.xxl, flexGrow: 1 },
  stateIcon: { width: 64, height: 64, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  track: { height: 8, borderRadius: radius.pill, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.pill },
});
