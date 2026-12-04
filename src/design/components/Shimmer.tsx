import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  Animated,
  Easing,
  StyleSheet,
  View,
  type DimensionValue,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { useReduceMotion } from '../motion';
import { useColors } from '../theme';
import { HIT_TARGET, radius, space, type, type TypeVariant } from '../tokens';
import type { TileTone } from './Tile';

/** How long a screen shows its skeleton the first time it opens in a session. Off under test. */
export const WARMUP_MS = typeof jest !== 'undefined' ? 0 : 1000;

const warmed = new Set<string>();

/**
 * True while a screen should show its loading skeleton: the first time `key` mounts in this app
 * session, for `ms`. Later visits render straight away.
 */
export function useWarmup(key: string, ms = WARMUP_MS): boolean {
  const [warming, setWarming] = useState(() => ms > 0 && !warmed.has(key));
  useEffect(() => {
    if (!warming) return;
    const timer = setTimeout(() => {
      warmed.add(key);
      setWarming(false);
    }, ms);
    return () => clearTimeout(timer);
  }, [key, ms, warming]);
  return warming;
}

/** One sweep shared by every block in a skeleton, so they all shine together. */
const SweepContext = createContext<Animated.Value | null>(null);
/** Blocks inside a dark (hero) card use translucent white instead of grey. */
const OnDarkContext = createContext(false);

/** A looping 0 → 1 value driving the sweep; stays still when the user asked for reduced motion. */
function useSweep(enabled = true): Animated.Value {
  const reduceMotion = useReduceMotion();
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!enabled || reduceMotion) return;
    const loop = Animated.loop(
      Animated.timing(value, {
        toValue: 1,
        duration: 900,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [enabled, reduceMotion, value]);
  return value;
}

interface ShimmerProps {
  width?: DimensionValue;
  height: number;
  rounded?: number;
  style?: StyleProp<ViewStyle>;
}

/** A placeholder block with a soft highlight sweeping across it. */
export function Shimmer({
  width = '100%',
  height,
  rounded = radius.md,
  style,
}: ShimmerProps) {
  const c = useColors();
  const shared = useContext(SweepContext);
  const onDark = useContext(OnDarkContext);
  const own = useSweep(!shared);
  const sweep = shared ?? own;
  const [w, setW] = useState(0);
  const band = Math.max(80, w * 0.6);
  const shine = onDark ? '#FFFFFF' : c.surface;
  const base = onDark ? 'rgba(255,255,255,0.14)' : c.surfaceAlt;

  return (
    <View
      onLayout={e => setW(e.nativeEvent.layout.width)}
      style={[
        styles.block,
        {
          width,
          height,
          borderRadius: rounded,
          backgroundColor: base,
        },
        style,
      ]}
    >
      {w ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.band,
            {
              width: band,
              transform: [
                {
                  translateX: sweep.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-band, w],
                  }),
                },
              ],
            },
          ]}
        >
          <Svg width={band} height="100%">
            <Defs>
              <LinearGradient id="shine" x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor={shine} stopOpacity={0} />
                <Stop
                  offset="0.5"
                  stopColor={shine}
                  stopOpacity={onDark ? 0.22 : 0.75}
                />
                <Stop offset="1" stopColor={shine} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#shine)" />
          </Svg>
        </Animated.View>
      ) : null}
    </View>
  );
}

/** Wraps a whole loading screen: one shared sweep, announced once as "Loading". */
export function Skeleton({ children }: { children: ReactNode }) {
  const sweep = useSweep();
  return (
    <SweepContext.Provider value={sweep}>
      <View
        accessibilityRole="progressbar"
        accessibilityLabel="Loading"
        style={styles.screen}
      >
        {children}
      </View>
    </SweepContext.Provider>
  );
}

/** A stand-in for one line of text: takes the line's exact height, with a bar the size of its letters. */
export function Bone({
  variant = 'body',
  width = '60%',
}: {
  variant?: TypeVariant;
  width?: DimensionValue;
}) {
  const t = type[variant];
  return (
    <View style={[styles.line, { height: t.lineHeight }]}>
      <Shimmer
        width={width}
        height={Math.round(t.fontSize * 0.8)}
        rounded={radius.sm / 2}
      />
    </View>
  );
}

/** A stand-in for a `Button` (compact or full height). */
export function ButtonBone({
  compact,
  width = '100%',
}: {
  compact?: boolean;
  width?: DimensionValue;
}) {
  return (
    <Shimmer
      width={width}
      height={compact ? HIT_TARGET : HIT_TARGET + 6}
      rounded={radius.pill}
    />
  );
}

/** A stand-in for a `Chip`. */
export function ChipBone({ width = 72 }: { width?: number }) {
  return (
    <Shimmer width={width} height={HIT_TARGET - 8} rounded={radius.pill} />
  );
}

/** Same box as `Tile` (and `Card` when `minHeight` is 0), in the same colour, holding bones. */
export function TileBone({
  children,
  tone = 'surface',
  rounded = radius.lg,
  padding = space.lg,
  gap = space.sm,
  minHeight = 136,
  style,
}: {
  children?: ReactNode;
  tone?: TileTone;
  rounded?: number;
  padding?: number;
  gap?: number;
  minHeight?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const border = tone === 'surface' ? c.border : 'transparent';
  return (
    <OnDarkContext.Provider value={tone === 'hero'}>
      <View
        style={[
          styles.tile,
          {
            minHeight,
            padding,
            gap,
            borderRadius: rounded,
            backgroundColor: c[tone],
            borderColor: border,
          },
          style,
        ]}
      >
        {children}
      </View>
    </OnDarkContext.Provider>
  );
}

const styles = StyleSheet.create({
  block: { overflow: 'hidden' },
  band: { position: 'absolute', top: 0, bottom: 0, left: 0 },
  screen: { gap: space.lg },
  line: { justifyContent: 'center' },
  tile: { flex: 1, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
});
