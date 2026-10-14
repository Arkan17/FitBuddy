import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useColors } from '../theme';
import { space } from '../tokens';
import { AppText } from './AppText';

/** Max content width so layouts stay comfortable on tablets and the web. */
export const CONTENT_MAX_WIDTH = 560;

interface ScreenProps {
  children: ReactNode;
  footer?: ReactNode;
  scroll?: boolean;
  /** Skip the top safe-area inset (e.g. when a header already handles it). */
  edgeTop?: boolean;
}

export function Screen({ children, footer, scroll = true, edgeTop = true }: ScreenProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const content = <View style={styles.inner}>{children}</View>;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.root, { backgroundColor: c.background, paddingTop: edgeTop ? insets.top : 0 }]}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={[styles.scroll, { paddingBottom: footer ? space.xl : insets.bottom + space.xxl }]}
          keyboardShouldPersistTaps="handled">
          {content}
        </ScrollView>
      ) : (
        <View style={[styles.scroll, styles.fill]}>{content}</View>
      )}
      {footer ? (
        <View style={[styles.footer, { paddingBottom: insets.bottom + space.md, borderTopColor: c.border, backgroundColor: c.background }]}>
          <View style={styles.inner}>{footer}</View>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

export function SectionHeader({ title, caption }: { title: string; caption?: string }) {
  return (
    <View style={styles.section}>
      <AppText variant="heading" accessibilityRole="header">
        {title}
      </AppText>
      {caption ? (
        <AppText variant="small" color="textMuted">
          {caption}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  fill: { flex: 1 },
  scroll: { paddingHorizontal: space.lg, paddingTop: space.lg, alignItems: 'center' },
  inner: { width: '100%', maxWidth: CONTENT_MAX_WIDTH, gap: space.lg, alignSelf: 'center' },
  footer: { paddingHorizontal: space.lg, paddingTop: space.md, borderTopWidth: StyleSheet.hairlineWidth },
  section: { gap: space.xxs, marginTop: space.sm },
});
