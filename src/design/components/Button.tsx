import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import type { ComponentProps } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { useColors } from '../theme';
import { HIT_TARGET, radius, space } from '../tokens';
import { AppText } from './AppText';

/** `onHero`: the main action on a dark teal hero block, where `primary` would vanish. */
type Variant = 'primary' | 'secondary' | 'ghost' | 'onHero';

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: Variant;
  icon?: ComponentProps<typeof Ionicons>['name'];
  loading?: boolean;
  disabled?: boolean;
  accessibilityHint?: string;
  compact?: boolean;
}

export function Button({ label, onPress, variant = 'primary', icon, loading, disabled, accessibilityHint, compact }: ButtonProps) {
  const c = useColors();
  const inactive = disabled || loading;
  const bg =
    variant === 'primary' ? c.primary : variant === 'secondary' ? c.primarySoft : variant === 'onHero' ? c.heroAccent : 'transparent';
  const fg = variant === 'primary' ? 'onPrimary' : variant === 'onHero' ? 'hero' : 'primary';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        compact && styles.compact,
        { backgroundColor: bg, opacity: inactive ? 0.5 : pressed ? 0.85 : 1 },
        pressed && { transform: [{ scale: 0.98 }] },
      ]}>
      {loading ? (
        <ActivityIndicator color={c[fg]} />
      ) : (
        <View style={styles.row}>
          <AppText variant="bodyStrong" color={fg}>
            {label}
          </AppText>
          {icon ? <Ionicons name={icon} size={18} color={c[fg]} /> : null}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: HIT_TARGET + 6,
    borderRadius: radius.pill,
    paddingHorizontal: space.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compact: { minHeight: HIT_TARGET, paddingHorizontal: space.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
