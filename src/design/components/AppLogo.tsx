import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';

/**
 * The FitBuddy logo, drawn from the same artwork as the app icon (assets/brand/fitbuddy-icon.svg):
 * a smiling katori (home food, your buddy) with a sprout growing out of it (steady progress).
 * `icon` is the full app-icon tile; `mark` is the katori and sprout alone, for coloured backgrounds.
 */
export function AppLogo({
  size,
  variant = 'icon',
}: {
  size: number;
  variant?: 'icon' | 'mark';
}) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 1024 1024"
      accessibilityLabel="FitBuddy"
    >
      <Defs>
        <LinearGradient id="fbBg" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#1A9E87" />
          <Stop offset="1" stopColor="#0A5A4F" />
        </LinearGradient>
        <RadialGradient id="fbGlow" cx="0.5" cy="0.36" r="0.46">
          <Stop offset="0" stopColor="#5FD3B5" stopOpacity={0.45} />
          <Stop offset="1" stopColor="#5FD3B5" stopOpacity={0} />
        </RadialGradient>
        <LinearGradient id="fbLeafR" x1="0" y1="1" x2="1" y2="0">
          <Stop offset="0" stopColor="#EE5F12" />
          <Stop offset="1" stopColor="#FFA24C" />
        </LinearGradient>
        <LinearGradient id="fbLeafL" x1="1" y1="1" x2="0" y2="0">
          <Stop offset="0" stopColor="#FFC27A" />
          <Stop offset="1" stopColor="#FFE7C2" />
        </LinearGradient>
        <LinearGradient id="fbBowl" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FFFFFF" />
          <Stop offset="1" stopColor="#FFE9CC" />
        </LinearGradient>
      </Defs>
      {variant === 'icon' ? (
        <>
          <Rect width={1024} height={1024} rx={230} fill="url(#fbBg)" />
          <Rect width={1024} height={1024} rx={230} fill="url(#fbGlow)" />
        </>
      ) : null}
      {/* Sprout: stem and two leaves opening in a V */}
      <Path
        d="M512 600 C 512 530 506 480 514 422"
        fill="none"
        stroke="#FFD39A"
        strokeWidth={26}
        strokeLinecap="round"
      />
      <Path
        d="M516 420 C 560 300 680 230 800 236 C 790 360 680 450 516 420 Z"
        fill="url(#fbLeafR)"
      />
      <Path
        d="M540 410 C 610 360 680 310 760 268"
        fill="none"
        stroke="#FFD39A"
        strokeWidth={12}
        strokeLinecap="round"
        opacity={0.7}
      />
      <Path
        d="M506 470 C 470 380 380 320 270 330 C 290 430 380 490 506 470 Z"
        fill="url(#fbLeafL)"
      />
      <Path
        d="M488 460 C 430 420 370 380 310 352"
        fill="none"
        stroke="#F0A35A"
        strokeWidth={10}
        strokeLinecap="round"
        opacity={0.6}
      />
      {/* Katori with a buddy face */}
      <Path d="M226 604 H798 A286 248 0 0 1 226 604 Z" fill="url(#fbBowl)" />
      <Rect x={204} y={574} width={616} height={60} rx={30} fill="#FFD39A" />
      <Circle cx={424} cy={700} r={24} fill="#0F6B5F" />
      <Circle cx={600} cy={700} r={24} fill="#0F6B5F" />
      <Circle cx={370} cy={752} r={26} fill="#FFB27A" opacity={0.55} />
      <Circle cx={654} cy={752} r={26} fill="#FFB27A" opacity={0.55} />
      <Path
        d="M436 764 Q512 822 588 764"
        fill="none"
        stroke="#0F6B5F"
        strokeWidth={28}
        strokeLinecap="round"
      />
    </Svg>
  );
}
