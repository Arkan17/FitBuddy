import { useEffect } from 'react';
import { create } from 'zustand';

import { isProActive, type Entitlement } from '@/domain/premium';
import { watchEntitlement } from '@/services/premium';
import { useAppStore } from '@/store/app-store';

interface PremiumState {
  entitlement: Entitlement | null;
  /** True once the account's entitlement has been read at least once. */
  loaded: boolean;
}

/** The logged-in account's FitBuddy Pro status, kept live from Firestore. Not persisted: Firestore caches it offline. */
export const usePremiumStore = create<PremiumState>(() => ({ entitlement: null, loaded: false }));

/** Mounted once at the root: follows entitlements/{uid} for the logged-in user. */
export function usePremiumSync(uid: string | null) {
  useEffect(() => {
    if (!uid) {
      usePremiumStore.setState({ entitlement: null, loaded: true });
      return;
    }
    usePremiumStore.setState({ loaded: false });
    return watchEntitlement(
      uid,
      (entitlement) => usePremiumStore.setState({ entitlement, loaded: true }),
      () => usePremiumStore.setState({ loaded: true }),
    );
  }, [uid]);
}

/** Whether Pro features are unlocked. The sample profile shows everything, so people can look around. */
export function useIsPro(): boolean {
  const entitlement = usePremiumStore((s) => s.entitlement);
  const isDemo = useAppStore((s) => s.isDemo);
  return isDemo || isProActive(entitlement);
}
