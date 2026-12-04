import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import {
  AppLogo,
  AppText,
  fonts,
  radius,
  space,
  useColors,
  useReduceMotion,
} from '@/design';

interface Props {
  onFinish: () => void;
}

const BRAND = 'FitBuddy';
const DURATION = 2600;

export function SplashScreen({ onFinish }: Props) {
  const c = useColors();
  const reduceMotion = useReduceMotion();
  const logo = useRef(new Animated.Value(0)).current;
  const ripple = useRef(new Animated.Value(0)).current;
  const letters = useRef(
    BRAND.split('').map(() => new Animated.Value(0)),
  ).current;
  const tagline = useRef(new Animated.Value(0)).current;
  const loader = useRef(new Animated.Value(0)).current;
  const drift = useRef(new Animated.Value(0)).current;
  const exit = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const ease = Easing.out(Easing.cubic);
    const intro = Animated.parallel([
      Animated.spring(logo, {
        toValue: 1,
        friction: 6,
        tension: 50,
        useNativeDriver: true,
      }),
      Animated.stagger(
        55,
        letters.map(v =>
          Animated.timing(v, {
            toValue: 1,
            duration: 420,
            delay: 250,
            easing: ease,
            useNativeDriver: true,
          }),
        ),
      ),
      Animated.timing(tagline, {
        toValue: 1,
        duration: 500,
        delay: 900,
        easing: ease,
        useNativeDriver: true,
      }),
      // Width can't use the native driver; it is one short bar.
      Animated.timing(loader, {
        toValue: 1,
        duration: DURATION - 300,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: false,
      }),
    ]);
    const loops = reduceMotion
      ? null
      : Animated.parallel([
          Animated.loop(
            Animated.timing(ripple, {
              toValue: 1,
              duration: 2200,
              easing: Easing.out(Easing.quad),
              useNativeDriver: true,
            }),
          ),
          Animated.loop(
            Animated.sequence([
              Animated.timing(drift, {
                toValue: 1,
                duration: 2400,
                easing: Easing.inOut(Easing.sin),
                useNativeDriver: true,
              }),
              Animated.timing(drift, {
                toValue: 0,
                duration: 2400,
                easing: Easing.inOut(Easing.sin),
                useNativeDriver: true,
              }),
            ]),
          ),
        ]);
    intro.start();
    loops?.start();

    const timer = setTimeout(() => {
      Animated.timing(exit, {
        toValue: 0,
        duration: 280,
        useNativeDriver: true,
      }).start(() => onFinish());
    }, DURATION);
    return () => {
      clearTimeout(timer);
      intro.stop();
      loops?.stop();
    };
  }, [
    logo,
    ripple,
    letters,
    tagline,
    loader,
    drift,
    exit,
    onFinish,
    reduceMotion,
  ]);

  const logoScale = logo.interpolate({
    inputRange: [0, 1],
    outputRange: [0.4, 1],
  });
  const logoRotate = logo.interpolate({
    inputRange: [0, 1],
    outputRange: ['-25deg', '0deg'],
  });
  const blobY = drift.interpolate({ inputRange: [0, 1], outputRange: [0, 24] });
  const blobYInverse = drift.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -18],
  });

  return (
    <Animated.View
      style={[styles.container, { backgroundColor: c.hero, opacity: exit }]}
    >
      {/* Soft background glows */}
      <Animated.View
        style={[
          styles.blob,
          styles.blobTop,
          { backgroundColor: c.primary, transform: [{ translateY: blobY }] },
        ]}
      />
      <Animated.View
        style={[
          styles.blob,
          styles.blobBottom,
          {
            backgroundColor: c.heroAccent,
            transform: [{ translateY: blobYInverse }],
          },
        ]}
      />

      <View style={styles.center}>
        <View style={styles.logoStage}>
          {[0, 0.5].map(offset => {
            const phase = Animated.modulo(Animated.add(ripple, offset), 1);
            return (
              <Animated.View
                key={offset}
                style={[
                  styles.ring,
                  {
                    borderColor: c.heroAccent,
                    opacity: phase.interpolate({
                      inputRange: [0, 0.2, 1],
                      outputRange: [0, 0.55, 0],
                    }),
                    transform: [
                      {
                        scale: phase.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0.7, 1.9],
                        }),
                      },
                    ],
                  },
                ]}
              />
            );
          })}
          <Animated.View
            style={[
              styles.logo,
              {
                opacity: logo,
                transform: [{ scale: logoScale }, { rotate: logoRotate }],
              },
            ]}
          >
            <AppLogo size={LOGO} />
          </Animated.View>
        </View>

        <View
          style={styles.word}
          accessible
          accessibilityRole="header"
          accessibilityLabel={BRAND}
        >
          {BRAND.split('').map((ch, i) => (
            <Animated.Text
              key={i}
              style={[
                styles.letter,
                {
                  color: i < 3 ? c.onHero : c.heroAccent,
                  opacity: letters[i],
                  transform: [
                    {
                      translateY: letters[i].interpolate({
                        inputRange: [0, 1],
                        outputRange: [18, 0],
                      }),
                    },
                  ],
                },
              ]}
            >
              {ch}
            </Animated.Text>
          ))}
        </View>

        <Animated.View
          style={{
            opacity: tagline,
            transform: [
              {
                translateY: tagline.interpolate({
                  inputRange: [0, 1],
                  outputRange: [8, 0],
                }),
              },
            ],
          }}
        >
          <AppText variant="body" color="onHeroMuted" align="center">
            Ghar ka khana. Sahi time. Real results.
          </AppText>
        </Animated.View>

        <View style={styles.track}>
          <Animated.View
            style={[
              styles.fill,
              {
                backgroundColor: c.heroAccent,
                width: loader.interpolate({
                  inputRange: [0, 1],
                  outputRange: ['0%', '100%'],
                }),
              },
            ]}
          />
        </View>
      </View>

      <Animated.View style={[styles.footer, { opacity: tagline }]}>
        <AppText variant="caption" color="onHeroMuted" align="center">
          Designed & developed by{' '}
          <AppText variant="caption" color="onHero" style={styles.bold}>
            Arkan Malik
          </AppText>
        </AppText>
      </Animated.View>
    </Animated.View>
  );
}

const LOGO = 112;
/** Matches the corner radius drawn inside `AppLogo`. */
const LOGO_RADIUS = Math.round((LOGO * 230) / 1024);

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  blob: {
    position: 'absolute',
    width: 420,
    height: 420,
    borderRadius: 210,
    opacity: 0.16,
  },
  blobTop: { top: -180, right: -160 },
  blobBottom: { bottom: -200, left: -180, opacity: 0.12 },
  center: { alignItems: 'center', gap: space.lg, paddingHorizontal: space.xl },
  logoStage: {
    width: LOGO * 2,
    height: LOGO * 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    width: LOGO,
    height: LOGO,
    borderRadius: LOGO_RADIUS,
    borderWidth: 2,
  },
  logo: {
    width: LOGO,
    height: LOGO,
    borderRadius: LOGO_RADIUS,
    // Same teal as the logo's edge, so Android can draw the elevation shadow.
    backgroundColor: '#0F6B5F',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 14,
  },
  word: { flexDirection: 'row', marginTop: -space.lg },
  letter: {
    fontFamily: fonts.displayBold,
    fontSize: 46,
    lineHeight: 54,
    letterSpacing: 0.5,
  },
  track: {
    width: 140,
    height: 4,
    borderRadius: radius.pill,
    overflow: 'hidden',
    marginTop: space.lg,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  fill: { height: '100%', borderRadius: radius.pill },
  footer: { position: 'absolute', bottom: space.xxxl },
  bold: { fontFamily: fonts.bodyBold },
});
