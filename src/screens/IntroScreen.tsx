import { Ionicons } from '@expo/vector-icons';
import { type ComponentProps, useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  AppLogo,
  AppText,
  fonts,
  radius,
  space,
  useColors,
  useReduceMotion,
} from '@/design';
import { useAppStore } from '@/store/app-store';

type IoniconsIconName = ComponentProps<typeof Ionicons>['name'];

interface Feature {
  key: string;
  icon: IoniconsIconName;
  overline: string;
  title: string;
  body: string;
}

const FEATURES: Feature[] = [
  {
    key: 'time',
    icon: 'restaurant',
    overline: 'Right food, right time',
    title: 'Knows what to eat, and when',
    body: 'Checks the time and shows what to eat from your plan. Ghar ka khana.',
  },
  {
    key: 'goal',
    icon: 'body',
    overline: 'Built around your goal',
    title: 'Belly fat, face fat or muscle',
    body: 'Every meal, workout and habit follows the one goal you pick.',
  },
  {
    key: 'log',
    icon: 'checkmark-done',
    overline: 'Log it, don’t lose it',
    title: 'Every meal counts',
    body: 'Ate it, skipped it or had something else? One tap, and your streak waits.',
  },
  {
    key: 'result',
    icon: 'trophy',
    overline: 'See the change',
    title: 'Finish strong, feel proud',
    body: 'Stick with your program and see how far you’ve come.',
  },
];

type TileTone = 'accent' | 'surface' | 'primary';

/** One screen: animated mark, headline, the four features as a bento grid, then Get started. */
export function IntroScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const markIntroSeen = useAppStore(s => s.markIntroSeen);
  const loadDemo = useAppStore(s => s.loadDemo);

  // Tiles fade and rise in one after another.
  const appear = useRef(
    FEATURES.map(() => new Animated.Value(reduceMotion ? 1 : 0)),
  ).current;
  useEffect(() => {
    if (reduceMotion) return;
    Animated.stagger(
      110,
      appear.map(v =>
        Animated.timing(v, {
          toValue: 1,
          duration: 420,
          delay: 150,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ),
    ).start();
  }, [appear, reduceMotion]);

  const tile = (f: Feature, i: number, tone: TileTone) => {
    const bg =
      tone === 'accent'
        ? c.heroAccent
        : tone === 'primary'
        ? c.onHeroMuted
        : c.surface;
    const fg = tone === 'surface' ? c.text : c.hero;
    const muted = tone === 'surface' ? c.textMuted : c.hero;
    const rise = appear[i].interpolate({
      inputRange: [0, 1],
      outputRange: [16, 0],
    });
    return (
      <Animated.View
        key={f.key}
        style={[
          styles.tile,
          {
            backgroundColor: bg,
            opacity: appear[i],
            transform: [{ translateY: rise }],
          },
        ]}
      >
        <View
          style={[
            styles.tileIcon,
            { backgroundColor: tone === 'surface' ? c.accentSoft : c.onHero },
          ]}
        >
          <Ionicons
            name={f.icon}
            size={20}
            color={tone === 'surface' ? c.accent : c.hero}
          />
        </View>
        <AppText variant="overline" style={{ color: muted }} numberOfLines={1}>
          {f.overline}
        </AppText>
        <AppText variant="bodyStrong" style={{ color: fg }}>
          {f.title}
        </AppText>
        <AppText variant="caption" style={[styles.tileBody, { color: muted }]}>
          {f.body}
        </AppText>
      </Animated.View>
    );
  };

  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: c.hero,
          paddingTop: insets.top,
          paddingBottom: insets.bottom + space.lg,
        },
      ]}
    >
      <View style={[styles.glow, { backgroundColor: c.primary }]} />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <AppText variant="overline" color="onHeroMuted">
          FitBuddy
        </AppText>
        <View style={styles.heroRow}>
          <View style={styles.flex}>
            <AppText variant="display" color="onHero" style={styles.headline}>
              Fit with ghar ka khana
            </AppText>
            <AppText variant="body" color="onHeroMuted">
              Your meals, workouts and habits in one simple plan.
            </AppText>
          </View>
          <Mark />
        </View>

        <View style={styles.row}>
          {tile(FEATURES[0], 0, 'accent')}
          {tile(FEATURES[1], 1, 'surface')}
        </View>
        <View style={styles.row}>
          {tile(FEATURES[2], 2, 'surface')}
          {tile(FEATURES[3], 3, 'primary')}
        </View>
      </ScrollView>

      <View style={styles.bottom}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Get started"
          onPress={markIntroSeen}
          style={({ pressed }) => [
            styles.cta,
            {
              backgroundColor: c.heroAccent,
              transform: [{ scale: pressed ? 0.97 : 1 }],
            },
          ]}
        >
          <AppText variant="bodyStrong" style={{ color: c.hero }}>
            Get started
          </AppText>
          <Ionicons name="arrow-forward" size={18} color={c.hero} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={loadDemo}
          hitSlop={8}
          style={styles.demo}
        >
          <AppText variant="small" color="onHero">
            Explore with a sample profile first
          </AppText>
        </Pressable>
        <AppText variant="caption" color="onHeroMuted" align="center">
          General fitness guidance, not medical advice. Results vary from person
          to person.
        </AppText>
      </View>
    </View>
  );
}

const MARK = 104;
const ORBIT = 42;
const ORBIT_ICONS: IoniconsIconName[] = ['restaurant', 'flame', 'trophy'];

/** The app logo with three small icons slowly orbiting it. */
function Mark() {
  const c = useColors();
  const reduceMotion = useReduceMotion();
  const spin = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduceMotion) return;
    const loop = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: 16000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [spin, reduceMotion]);

  const rotate = spin.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });
  const counter = spin.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '-360deg'],
  });

  return (
    <View style={styles.mark} accessible={false}>
      <View style={[styles.halo, { borderColor: c.onHeroMuted }]} />
      <Animated.View style={[styles.orbit, { transform: [{ rotate }] }]}>
        {ORBIT_ICONS.map((icon, i) => {
          const angle = (i / ORBIT_ICONS.length) * 2 * Math.PI - Math.PI / 2;
          return (
            <Animated.View
              key={icon}
              style={[
                styles.satellite,
                {
                  backgroundColor: c.surface,
                  left: MARK / 2 + Math.cos(angle) * ORBIT - 14,
                  top: MARK / 2 + Math.sin(angle) * ORBIT - 14,
                  transform: [{ rotate: counter }],
                },
              ]}
            >
              <Ionicons name={icon} size={14} color={c.primary} />
            </Animated.View>
          );
        })}
      </Animated.View>
      <View style={styles.core}>
        <AppLogo size={56} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, overflow: 'hidden' },
  flex: { flex: 1, gap: space.xs },
  glow: {
    position: 'absolute',
    width: 420,
    height: 420,
    borderRadius: 210,
    top: -180,
    right: -140,
    opacity: 0.22,
  },
  content: {
    paddingHorizontal: space.xl,
    paddingTop: space.lg,
    paddingBottom: space.lg,
    gap: space.md,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    marginBottom: space.sm,
  },
  headline: { fontFamily: fonts.displayBold },
  row: { flexDirection: 'row', gap: space.md },
  tile: {
    flex: 1,
    minHeight: 168,
    padding: space.lg,
    gap: space.xs,
    borderRadius: radius.lg,
  },
  tileIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.xs,
  },
  tileBody: { marginTop: 'auto' },
  mark: {
    width: MARK,
    height: MARK,
    alignItems: 'center',
    justifyContent: 'center',
  },
  halo: {
    position: 'absolute',
    width: ORBIT * 2,
    height: ORBIT * 2,
    borderRadius: ORBIT,
    borderWidth: 1,
    borderStyle: 'dashed',
    opacity: 0.5,
  },
  orbit: { position: 'absolute', width: MARK, height: MARK },
  satellite: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  core: {
    width: 56,
    height: 56,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottom: { paddingHorizontal: space.xl, gap: space.md, alignItems: 'center' },
  cta: {
    alignSelf: 'stretch',
    minHeight: 56,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  demo: { paddingVertical: space.xs },
});
