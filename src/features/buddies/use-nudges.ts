import { useEffect } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';

import { fetchNudges, markNudgesSeen, type Nudge } from '@/services/buddies';

/** Unseen nudges from buddies, shown on Today. Refreshed on launch and whenever the app comes back. */
export const useNudges = create<{ nudges: Nudge[] }>(() => ({ nudges: [] }));

export async function refreshNudges() {
  try {
    useNudges.setState({ nudges: await fetchNudges() });
  } catch {
    // Offline: try again next time.
  }
}

export function dismissNudges() {
  const ids = useNudges.getState().nudges.map((n) => n.id);
  useNudges.setState({ nudges: [] });
  markNudgesSeen(ids).catch(() => {});
}

export function useNudgePolling(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    refreshNudges();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refreshNudges());
    return () => sub.remove();
  }, [enabled]);
}
