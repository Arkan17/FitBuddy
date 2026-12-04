import { palette, type Colors } from './tokens';

/** FitBuddy is always bright: one light palette, whatever the phone's dark-mode setting. */
export function useIsDark(): boolean {
  return false;
}

export function useColors(): Colors {
  return palette.light;
}
