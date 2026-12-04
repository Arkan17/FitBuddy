import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useColors } from '../theme';
import { radius, space, type ColorName } from '../tokens';

interface CardProps {
  children: ReactNode;
  tone?: Extract<ColorName, 'surface' | 'surfaceAlt' | 'hero' | 'primarySoft' | 'accentSoft' | 'cautionSoft' | 'dangerSoft'>;
  style?: StyleProp<ViewStyle>;
  padded?: boolean;
}

export function Card({ children, tone = 'surface', style, padded = true }: CardProps) {
  const c = useColors();
  return (
    <View
      style={[
        styles.card,
        padded && styles.padded,
        tone !== 'surface' && styles.borderless,
        { backgroundColor: c[tone] },
        tone === 'surface' && { borderColor: c.border },
        style,
      ]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  padded: { padding: space.lg },
  borderless: { borderColor: 'transparent' },
});
