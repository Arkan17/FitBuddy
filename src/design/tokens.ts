/**
 * FitBuddy design tokens. Warm "paper and leaf" palette with a haldi accent.
 * Text colours on their backgrounds meet WCAG AA (4.5:1) for body sizes.
 */
export const palette = {
  light: {
    background: '#F7F2EA',
    surface: '#FFFDF9',
    surfaceAlt: '#EFE7DA',
    border: '#E2D7C5',
    text: '#1E1A16',
    textMuted: '#655B4E',
    primary: '#1F5C4A',
    onPrimary: '#FFFFFF',
    primarySoft: '#DCEBE3',
    accent: '#9A5D0A',
    accentSoft: '#F7E6C8',
    protein: '#A4481F',
    proteinSoft: '#F6DDD0',
    caution: '#8A5A00',
    cautionSoft: '#FBEFD5',
    danger: '#A8322E',
    dangerSoft: '#F7DEDC',
    hero: '#1F3D33',
    onHero: '#F7F2EA',
    onHeroMuted: '#BFD3C8',
  },
  dark: {
    background: '#111410',
    surface: '#1A1E19',
    surfaceAlt: '#242922',
    border: '#30362E',
    text: '#F2EDE4',
    textMuted: '#ABA397',
    primary: '#86CDAE',
    onPrimary: '#0E1A14',
    primarySoft: '#1E3329',
    accent: '#F0B455',
    accentSoft: '#3A2E1A',
    protein: '#EE9A72',
    proteinSoft: '#3D2419',
    caution: '#F0B455',
    cautionSoft: '#3A2E1A',
    danger: '#F2938D',
    dangerSoft: '#3B2020',
    hero: '#1C2E26',
    onHero: '#F2EDE4',
    onHeroMuted: '#9DB8AB',
  },
} as const;

export type ColorName = keyof (typeof palette)['light'];
export type Colors = Record<ColorName, string>;

export const space = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
export const radius = { sm: 8, md: 14, lg: 20, xl: 28, pill: 999 } as const;

export const fonts = {
  display: 'Fraunces-SemiBold',
  displayBold: 'Fraunces-Bold',
  body: 'Manrope-Regular',
  bodyMedium: 'Manrope-Medium',
  bodySemibold: 'Manrope-SemiBold',
  bodyBold: 'Manrope-Bold',
} as const;

export const type = {
  display: { fontFamily: fonts.display, fontSize: 34, lineHeight: 40, letterSpacing: -0.5 },
  title: { fontFamily: fonts.display, fontSize: 26, lineHeight: 32, letterSpacing: -0.3 },
  heading: { fontFamily: fonts.bodyBold, fontSize: 18, lineHeight: 24 },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 24 },
  bodyStrong: { fontFamily: fonts.bodySemibold, fontSize: 16, lineHeight: 24 },
  small: { fontFamily: fonts.bodyMedium, fontSize: 14, lineHeight: 20 },
  caption: { fontFamily: fonts.bodyMedium, fontSize: 12, lineHeight: 16, letterSpacing: 0.2 },
  overline: { fontFamily: fonts.bodyBold, fontSize: 12, lineHeight: 16, letterSpacing: 1.2, textTransform: 'uppercase' },
  metric: { fontFamily: fonts.displayBold, fontSize: 30, lineHeight: 34, letterSpacing: -0.5 },
} as const;

export type TypeVariant = keyof typeof type;

/** Minimum touch target (Apple HIG 44pt, Material 48dp). */
export const HIT_TARGET = 48;
