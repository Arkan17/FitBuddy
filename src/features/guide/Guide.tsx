import { useIsFocused } from '@react-navigation/native';
import { useContext, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import {
  Animated,
  Modal,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  AppText,
  Button,
  ScreenScrollContext,
  radius,
  space,
  useColors,
} from '@/design';
import { useAppStore } from '@/store/app-store';

/** Mounted targets by id. Ids are prefixed with their screen ("today.meal") since tab screens stay mounted together. */
type ViewNode = ComponentRef<typeof View>;
const targets = new Map<string, ViewNode>();

/** Marks something on the screen the first-run guide can point at. Wraps its child in a plain View. */
export function GuideTarget({
  id,
  children,
  style,
}: {
  id: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    targets.set(id, node);
    return () => {
      if (targets.get(id) === node) targets.delete(id);
    };
  }, [id]);
  return (
    <View ref={ref} collapsable={false} style={style}>
      {children}
    </View>
  );
}

export interface GuideStep {
  target: string;
  title: string;
  body: string;
}

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Space the tooltip needs beside the highlight. */
const TIP_ROOM = 210;
const PAD = 6;

/**
 * A one-time walkthrough for a screen: dims everything except one target at a time and explains
 * what it does. Shows the first time the screen is focused (once `ready`), and never again after
 * the user finishes or skips it. Targets that aren't on screen (a card that's hidden today) are skipped.
 * Render it inside the screen's `Screen` so it can scroll targets into view.
 */
interface ScreenGuideProps {
  guideKey: string;
  steps: GuideStep[];
  ready?: boolean;
}

// Off under test so screen tests see the screen, not the overlay.
export const ScreenGuide: (props: ScreenGuideProps) => ReactNode =
  typeof jest === 'undefined' ? Tour : () => null;

function Tour({ guideKey, steps, ready = true }: ScreenGuideProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width: winW, height: winH } = useWindowDimensions();
  const scroll = useContext(ScreenScrollContext);
  const focused = useIsFocused();
  const seen = useAppStore(s => s.guidesSeen.includes(guideKey));
  const markGuideSeen = useAppStore(s => s.markGuideSeen);
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  // Once the tour is on screen it stays up between steps (dimmed, no highlight) while targets scroll in.
  const [started, setStarted] = useState(false);
  const fade = useRef(new Animated.Value(0)).current;
  const active = ready && focused && !seen;

  const finish = () => {
    setRect(null);
    setStarted(false);
    setIndex(0);
    markGuideSeen(guideKey);
  };

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const later = (fn: () => void, ms: number) =>
      timers.push(setTimeout(() => !cancelled && fn(), ms));

    // Targets register in their own effects, so look them up once the screen has rendered.
    let node: ViewNode | undefined;
    const measure = (then: (r: Rect) => void) =>
      node?.measureInWindow(
        (x, y, width, height) => !cancelled && then({ x, y, width, height }),
      );
    const top = insets.top + space.xl;
    const show = (r: Rect) => {
      fade.setValue(0);
      setRect(r);
      setStarted(true);
      Animated.timing(fade, {
        toValue: 1,
        duration: 220,
        useNativeDriver: true,
      }).start();
    };

    // The first step waits for the screen to settle; later steps follow straight on.
    later(
      () => {
        node = targets.get(steps[index]?.target);
        if (!node) {
          // Not on screen today: move on, or end when it was the last one.
          if (index + 1 < steps.length) setIndex(index + 1);
          else finish();
          return;
        }
        measure(r => {
          const visibleHeight = Math.min(r.height, winH * 0.45);
          const fits =
            r.y >= top &&
            r.y + visibleHeight <= winH - insets.bottom - TIP_ROOM;
          if (fits || !scroll) return show(r);
          setRect(null);
          scroll.scrollTo(Math.max(0, scroll.offset() + r.y - top - space.xl));
          later(() => measure(show), 420);
        });
      },
      index === 0 ? 500 : 0,
    );

    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
    };
    // Re-run per step; layout values are read fresh each time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, index]);

  if (!active || !started) return null;
  const dim = 'rgba(8, 26, 22, 0.72)';
  if (!rect) {
    return (
      <Modal
        transparent
        visible
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={finish}
      >
        <View style={[StyleSheet.absoluteFill, { backgroundColor: dim }]} />
      </Modal>
    );
  }

  const step = steps[index];
  // Clamp very tall targets to what's visible.
  const hx = Math.max(space.sm, rect.x - PAD);
  const hy = Math.max(insets.top + space.xs, rect.y - PAD);
  const hw = Math.min(winW - space.sm - hx, rect.width + PAD * 2);
  const hh = Math.max(
    0,
    Math.min(winH - insets.bottom - space.xs, rect.y + rect.height + PAD) - hy,
  );
  const below = winH - insets.bottom - (hy + hh);
  const above = hy - insets.top;
  const tipPlace =
    below >= TIP_ROOM
      ? { top: hy + hh + space.md }
      : above >= TIP_ROOM
      ? { bottom: winH - hy + space.md }
      : { bottom: insets.bottom + space.lg };
  const last = index === steps.length - 1;

  return (
    <Modal
      transparent
      visible
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={finish}
    >
      <View style={StyleSheet.absoluteFill}>
        {/* Four panes around the highlight, so the target itself stays bright. */}
        <View
          style={[
            styles.pane,
            styles.paneTop,
            { height: hy, backgroundColor: dim },
          ]}
        />
        <View
          style={[
            styles.pane,
            styles.paneBottom,
            { top: hy + hh, backgroundColor: dim },
          ]}
        />
        <View
          style={[
            styles.pane,
            styles.paneLeft,
            { top: hy, width: hx, height: hh, backgroundColor: dim },
          ]}
        />
        <View
          style={[
            styles.pane,
            styles.paneRight,
            { top: hy, left: hx + hw, height: hh, backgroundColor: dim },
          ]}
        />
        <Animated.View
          pointerEvents="none"
          style={[
            styles.ring,
            {
              left: hx,
              top: hy,
              width: hw,
              height: hh,
              borderColor: c.heroAccent,
              opacity: fade,
            },
          ]}
        />

        <Animated.View
          accessibilityViewIsModal
          style={[
            styles.tip,
            tipPlace,
            { backgroundColor: c.surface, opacity: fade },
          ]}
        >
          <View style={styles.tipHead}>
            <AppText variant="overline" color="primary" style={styles.flex}>
              Quick tour · {index + 1} of {steps.length}
            </AppText>
            <Pressable accessibilityRole="button" hitSlop={12} onPress={finish}>
              <AppText variant="small" color="textMuted">
                Skip
              </AppText>
            </Pressable>
          </View>
          <AppText variant="heading">{step.title}</AppText>
          <AppText variant="small" color="textMuted">
            {step.body}
          </AppText>
          <View style={styles.tipActions}>
            <View style={styles.dots}>
              {steps.map((s, i) => (
                <View
                  key={s.target}
                  style={[
                    styles.dot,
                    { backgroundColor: i === index ? c.primary : c.border },
                  ]}
                />
              ))}
            </View>
            {index > 0 ? (
              <Button
                label="Back"
                variant="ghost"
                compact
                onPress={() => setIndex(index - 1)}
              />
            ) : null}
            <Button
              label={last ? 'Got it' : 'Next'}
              icon={last ? 'checkmark' : 'arrow-forward'}
              compact
              onPress={() => (last ? finish() : setIndex(index + 1))}
            />
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pane: { position: 'absolute' },
  paneTop: { top: 0, left: 0, right: 0 },
  paneBottom: { left: 0, right: 0, bottom: 0 },
  paneLeft: { left: 0 },
  paneRight: { right: 0 },
  ring: { position: 'absolute', borderWidth: 2, borderRadius: radius.lg },
  tip: {
    position: 'absolute',
    left: space.lg,
    right: space.lg,
    borderRadius: radius.lg,
    padding: space.lg,
    gap: space.sm,
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  tipHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  tipActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    marginTop: space.xs,
  },
  dots: { flex: 1, flexDirection: 'row', gap: space.xs },
  dot: { width: 6, height: 6, borderRadius: 3 },
});
