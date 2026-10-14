import { Text, type TextProps } from 'react-native';

import { useColors } from '../theme';
import { type, type ColorName, type TypeVariant } from '../tokens';

export interface AppTextProps extends TextProps {
  variant?: TypeVariant;
  color?: ColorName;
  align?: 'left' | 'center' | 'right';
}

/** Typography primitive. Large variants cap font scaling so layouts stay intact. */
export function AppText({ variant = 'body', color = 'text', align, style, ...rest }: AppTextProps) {
  const colors = useColors();
  const isLarge = variant === 'display' || variant === 'title' || variant === 'metric';
  return (
    <Text
      maxFontSizeMultiplier={isLarge ? 1.3 : 1.8}
      accessibilityRole={variant === 'display' || variant === 'title' ? 'header' : undefined}
      style={[type[variant], { color: colors[color], textAlign: align }, style]}
      {...rest}
    />
  );
}
