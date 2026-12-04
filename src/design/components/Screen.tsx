import { createContext, useMemo, useRef, type ComponentRef, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useColors } from '../theme';
import { space } from '../tokens';
import { AppText } from './AppText';

/** Lets content inside a scrolling screen bring itself into view (used by the first-run guide). */
export interface ScreenScroll {
  scrollTo: (y: number) => void;
  offset: () => number;
}
export const ScreenScrollContext = createContext<ScreenScroll | null>(null);

/** Max content width so layouts stay comfortable on tablets and the web. */
export const CONTENT_MAX_WIDTH = 560;

interface ScreenProps {
  children: ReactNode;
  footer?: ReactNode;
  scroll?: boolean;
  /** Skip the top safe-area inset (e.g. when a header already handles it). */
  edgeTop?: boolean;
}

export function Screen({
  children,
  footer,
  scroll = true,
  edgeTop = true,
}: ScreenProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const offset = useRef(0);
  const scrollApi = useMemo<ScreenScroll>(
    () => ({
      scrollTo: y => scrollRef.current?.scrollTo({ y, animated: true }),
      offset: () => offset.current,
    }),
    [],
  );
  const content = (
    <ScreenScrollContext.Provider value={scroll ? scrollApi : null}>
      <View style={styles.inner}>{children}</View>
    </ScreenScrollContext.Provider>
  );

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[
        styles.root,
        { backgroundColor: c.background },
        edgeTop && { paddingTop: insets.top },
      ]}
    >
      {scroll ? (
        <ScrollView
          ref={scrollRef}
          onScroll={e => (offset.current = e.nativeEvent.contentOffset.y)}
          scrollEventThrottle={32}
          contentContainerStyle={[
            styles.scroll,
            { paddingBottom: footer ? space.xl : insets.bottom + space.xxl },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          {content}
        </ScrollView>
      ) : (
        <View style={[styles.scroll, styles.fill]}>{content}</View>
      )}
      {footer ? (
        <View
          style={[
            styles.footer,
            {
              paddingBottom: insets.bottom + space.md,
              borderTopColor: c.border,
              backgroundColor: c.background,
            },
          ]}
        >
          <View style={styles.inner}>{footer}</View>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

export function SectionHeader({
  title,
  caption,
}: {
  title: string;
  caption?: string;
}) {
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
  scroll: {
    paddingHorizontal: space.lg,
    paddingTop: space.lg,
    alignItems: 'center',
  },
  inner: {
    width: '100%',
    maxWidth: CONTENT_MAX_WIDTH,
    gap: space.lg,
    alignSelf: 'center',
  },
  footer: {
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  section: { gap: space.xxs, marginTop: space.sm },
});
