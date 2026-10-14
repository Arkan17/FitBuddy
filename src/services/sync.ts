import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { currentUserId, isBackendConfigured, supabase } from './supabase';

/**
 * Local-first sync: the device is the source of truth for the UI, and every change is
 * queued here and pushed to Supabase when online. Failed pushes stay queued and retry
 * on the next change or app start.
 */

/** Every table that holds one user's own rows. */
export const SYNC_TABLES = [
  'profiles',
  'meal_plan_items',
  'habit_checks',
  'workout_sessions',
  'weight_logs',
  'sleep_logs',
  'water_logs',
  'weekly_checkins',
  'exercise_logs',
  'family_members',
] as const;

export type SyncTable = (typeof SYNC_TABLES)[number];

export type SyncOp =
  | { kind: 'upsert'; table: SyncTable; key: string; row: Record<string, unknown>; onConflict: string }
  | { kind: 'delete'; table: SyncTable; key: string; match: Record<string, string | number> };

interface OutboxState {
  ops: SyncOp[];
  flushing: boolean;
  lastError: string | null;
}

const useOutbox = create<OutboxState>()(
  persist((): OutboxState => ({ ops: [], flushing: false, lastError: null }), {
    name: 'fitsaathi/outbox',
    version: 1,
    storage: createJSONStorage(() => AsyncStorage),
    partialize: ({ ops }) => ({ ops }),
  }),
);

/** Queues a change. A newer op for the same row replaces an older unsent one. */
export function enqueue(op: SyncOp) {
  useOutbox.setState((s) => ({ ops: [...s.ops.filter((o) => !(o.table === op.table && o.key === op.key)), op] }));
  flush().catch(() => {});
}

export async function flush(): Promise<void> {
  if (!isBackendConfigured || useOutbox.getState().flushing) return;
  useOutbox.setState({ flushing: true });
  try {
    // Before login there is no account yet; changes wait here and go up after login.
    const userId = await currentUserId();
    if (!userId) return;
    // Re-read each time: new ops may arrive while we are sending.
    for (let op = useOutbox.getState().ops[0]; op; op = useOutbox.getState().ops[0]) {
      const { error } =
        op.kind === 'upsert'
          ? await supabase.from(op.table).upsert({ ...op.row, user_id: userId }, { onConflict: op.onConflict })
          : await supabase.from(op.table).delete().match(op.match);
      if (error) throw error;
      useOutbox.setState((s) => ({ ops: s.ops.filter((o) => o !== op) }));
    }
    useOutbox.setState({ lastError: null });
  } catch (e) {
    useOutbox.setState({ lastError: e instanceof Error ? e.message : String(e) });
  } finally {
    useOutbox.setState({ flushing: false });
  }
}

export function clearOutbox() {
  useOutbox.setState({ ops: [], lastError: null });
}

export const usePendingSyncCount = () => useOutbox((s) => s.ops.length);

export const pendingSyncCount = () => useOutbox.getState().ops.length;

/** RFC 4122 v4 id. Collision resistance is all we need here, not secrecy. */
export function newId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = Math.floor(Math.random() * 16);
    // The variant nibble is one of 8, 9, a, b.
    return (ch === 'x' ? r : 8 + (r % 4)).toString(16);
  });
}
