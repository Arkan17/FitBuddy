import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import type { ComponentProps, ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useColors } from '../theme';
import { radius, space, type ColorName } from '../tokens';
import { AppText } from './AppText';

/**
 * Bento building blocks: tiles that sit side by side in rows. Each tile shows one thing
 * at a glance and may open the detail when tapped. Tiles in a row share its height.
 */

export type TileIconName = ComponentProps<typeof Ionicons>['name'];
export type TileTone = Extract<ColorName, 'surface' | 'hero' | 'primarySoft' | 'accentSoft' | 'dangerSoft'>;

interface TileProps {
  children: ReactNode;
  tone?: TileTone;
  onPress?: () => void;
  accessibilityLabel?: string;
}

export function Tile({ children, tone = 'surface', onPress, accessibilityLabel }: TileProps) {
  const c = useColors();
  const look = [styles.tile, { backgroundColor: c[tone], borderColor: tone === 'surface' ? c.border : 'transparent' }];
  if (!onPress) return <View style={look}>{children}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [look, pressed && styles.pressed]}>
      {children}
    </Pressable>
  );
}

export function BentoRow({ children }: { children: ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}

/** Small icon + label line at the top of a tile. */
export function TileHead({ icon, label, color = 'textMuted', chevron }: { icon: TileIconName; label: string; color?: ColorName; chevron?: boolean }) {
  const c = useColors();
  return (
    <View style={styles.head}>
      <Ionicons name={icon} size={16} color={c[color]} />
      <AppText variant="overline" color={color} style={styles.flex} numberOfLines={1}>
        {label}
      </AppText>
      {chevron ? <Ionicons name="chevron-forward" size={16} color={c[color]} /> : null}
    </View>
  );
}

/** A number with − / + buttons, e.g. glasses of water or hours of sleep. */
export function CounterTile({
  icon,
  label,
  value,
  unit,
  noun,
  onDecrement,
  onIncrement,
  canDecrement = true,
  tone = 'primarySoft',
}: {
  icon: TileIconName;
  label: string;
  value: string | number;
  unit: string;
  /** Used in button labels, e.g. "Decrease water". */
  noun: string;
  onDecrement: () => void;
  onIncrement: () => void;
  canDecrement?: boolean;
  tone?: TileTone;
}) {
  const c = useColors();
  const step = (name: 'remove' | 'add', a11y: string, onPress: () => void, disabled = false) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [styles.stepBtn, { backgroundColor: c.surface, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 }]}>
      <Ionicons name={name} size={18} color={c.primary} />
    </Pressable>
  );
  return (
    <Tile tone={tone}>
      <TileHead icon={icon} label={label} color="primary" />
      <View style={styles.bigLine}>
        <AppText variant="metric">{value}</AppText>
        <AppText variant="small" color="textMuted">
          {unit}
        </AppText>
      </View>
      <View style={styles.steps}>
        {step('remove', `Decrease ${noun}`, onDecrement, !canDecrement)}
        {step('add', `Increase ${noun}`, onIncrement)}
      </View>
    </Tile>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: space.md },
  tile: { flex: 1, minHeight: 136, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.lg, gap: space.sm },
  pressed: { opacity: 0.85, transform: [{ scale: 0.985 }] },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  bigLine: { flexDirection: 'row', alignItems: 'baseline', gap: space.xs },
  steps: { flexDirection: 'row', gap: space.sm, marginTop: 'auto' },
  stepBtn: { flex: 1, height: 36, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
