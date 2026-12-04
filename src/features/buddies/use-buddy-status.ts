import { useEffect } from 'react';

import { toISODate } from '@/domain/streaks';
import { buddyStatus, publishBuddyStatus } from '@/services/buddies';
import { selectActiveDates, useAppStore } from '@/store/app-store';

/** How long to wait after a change before publishing, so a burst of ticks is one write. */
const DEBOUNCE_MS = 5000;

/**
 * Keeps users/{uid}/public/status (what buddies see) in step with this phone's logs while
 * someone is logged in. Writes only when the visible status actually changed.
 */
export function useBuddyStatusSync(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    let last = '';
    let timer: ReturnType<typeof setTimeout> | null = null;
    const publish = () => {
      const s = useAppStore.getState();
      if (!s.profile || s.isDemo) return;
      const status = buddyStatus(s.profile.displayName, selectActiveDates(s), s.workoutLog);
      // The day is part of the key so the 60-day window moves along even without new logs.
      const key = JSON.stringify([status, toISODate(new Date())]);
      if (key === last) return;
      publishBuddyStatus(status)
        .then(() => {
          last = key;
        })
        .catch(() => {
          // Offline: the next change or launch tries again.
        });
    };
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(publish, DEBOUNCE_MS);
    };
    publish();
    const unsubscribe = useAppStore.subscribe(schedule);
    return () => {
      unsubscribe();
      if (timer) clearTimeout(timer);
    };
  }, [enabled]);
}
