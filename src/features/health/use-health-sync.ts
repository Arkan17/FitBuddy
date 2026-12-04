import { useEffect } from 'react';
import { AppState } from 'react-native';

import { readHealthDays } from '@/services/health';
import { useAppStore } from '@/store/app-store';

/** Don't re-read the health store more often than this. */
const MIN_INTERVAL_MS = 5 * 60 * 1000;
let lastRead = 0;

export async function refreshHealth(force = false) {
  const s = useAppStore.getState();
  if (!s.healthLinked || s.isDemo) return;
  if (!force && Date.now() - lastRead < MIN_INTERVAL_MS) return;
  lastRead = Date.now();
  try {
    s.mergeHealthDays(await readHealthDays(7));
  } catch {
    // Permission withdrawn or the health app is unavailable; keep what we have.
  }
}

/** Reads the last week from the phone's health store on launch and whenever the app comes back. */
export function useHealthSync(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    refreshHealth(true);
    const sub = AppState.addEventListener('change', (state) => state === 'active' && refreshHealth());
    return () => sub.remove();
  }, [enabled]);
}
