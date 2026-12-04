/**
 * FitBuddy design tokens. Bright and calm: fresh mint-white surfaces, a deep teal for
 * action, tangerine for energy and a peach highlight for the teal hero blocks.
 * Text colours on their backgrounds meet WCAG AA (4.5:1) for body sizes.
 */
export const palette = {
  light: {
    background: '#F4F9F7',
    surface: '#FFFFFF',
    surfaceAlt: '#E8F3EF',
    border: '#D6E6E0',
    text: '#16302B',
    textMuted: '#557069',
    primary: '#08705E',
    onPrimary: '#FFFFFF',
    primarySoft: '#D3F0E7',
    accent: '#C2410C',
    accentSoft: '#FFE8D6',
    protein: '#B42357',
    proteinSoft: '#FCE1EA',
    caution: '#8A5A00',
    cautionSoft: '#FFF3D1',
    danger: '#B42318',
    dangerSoft: '#FDE3E1',
    hero: '#0F6B5F',
    onHero: '#FFFFFF',
    onHeroMuted: '#BFE6DC',
    /** Highlight that reads on the teal hero; hero-coloured text reads on it. */
    heroAccent: '#FFD39A',
  },
} as const;

export type ColorName = keyof (typeof palette)['light'];
export type Colors = Record<ColorName, string>;

export const space = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
export const radius = { sm: 10, md: 16, lg: 22, xl: 28, pill: 999 } as const;

export const fonts = {
  display: 'Manrope-Bold',
  displayBold: 'Manrope-Bold',
  body: 'Manrope-Regular',
  bodyMedium: 'Manrope-Medium',
  bodySemibold: 'Manrope-SemiBold',
  bodyBold: 'Manrope-Bold',
} as const;

export const type = {
  display: { fontFamily: fonts.display, fontSize: 34, lineHeight: 40, letterSpacing: -1 },
  title: { fontFamily: fonts.display, fontSize: 26, lineHeight: 32, letterSpacing: -0.6 },
  heading: { fontFamily: fonts.bodyBold, fontSize: 18, lineHeight: 24 },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 24 },
  bodyStrong: { fontFamily: fonts.bodySemibold, fontSize: 16, lineHeight: 24 },
  small: { fontFamily: fonts.bodyMedium, fontSize: 14, lineHeight: 20 },
  caption: { fontFamily: fonts.bodyMedium, fontSize: 12, lineHeight: 16, letterSpacing: 0.2 },
  overline: { fontFamily: fonts.bodyBold, fontSize: 12, lineHeight: 16, letterSpacing: 1.2, textTransform: 'uppercase' },
  metric: { fontFamily: fonts.displayBold, fontSize: 30, lineHeight: 34, letterSpacing: -1 },
} as const;

export type TypeVariant = keyof typeof type;

/** Minimum touch target (Apple HIG 44pt, Material 48dp). */
export const HIT_TARGET = 48;
