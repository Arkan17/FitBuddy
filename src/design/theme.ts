import { useColorScheme } from 'react-native';

import { useAppStore } from '@/store/app-store';

import { palette, type Colors } from './tokens';

export function useIsDark(): boolean {
  const scheme = useColorScheme();
  const mode = useAppStore((s) => s.themeMode);
  if (mode === 'dark') return true;
  if (mode === 'light') return false;
  return scheme === 'dark';
}

export function useColors(): Colors {
  const isDark = useIsDark();
  return isDark ? palette.dark : palette.light;
}
