import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { currentUserId, deleteRow, errorCode, isBackendConfigured, putRow } from './firebase';

/**
 * Local-first sync: the device is the source of truth for the UI, and every change is
 * queued here and pushed to Firestore when online.
 *
 * - A change the server can never accept (bad data, a constraint, a missing column) is moved
 *   to `failed` so it doesn't hold up everything queued behind it.
 * - Anything else (offline, timeouts, auth refresh) stays queued and retries with backoff.
 * - Every row carries `updated_at` from the moment of the change; the newest copy
 *   wins (see putRow in firebase.ts), so an old device can't overwrite new data.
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
  'body_measurements',
  'custom_foods',
] as const;

export type SyncTable = (typeof SYNC_TABLES)[number];

/** Tables whose rows are a plain "this exists" marker, with no updated_at column. */
const UNVERSIONED: ReadonlySet<SyncTable> = new Set(['habit_checks']);

/**
 * The fields that identify a row within one user's table. Their values, joined, are the
 * Firestore document id, so writing the same day's weight twice replaces it.
 */
export const KEY_COLUMNS: Record<SyncTable, string[]> = {
  profiles: [],
  meal_plan_items: ['id'],
  habit_checks: ['checked_on', 'habit_key'],
  workout_sessions: ['performed_on', 'session_key'],
  weight_logs: ['logged_on'],
  sleep_logs: ['logged_on'],
  water_logs: ['logged_on'],
  weekly_checkins: ['checked_on'],
  exercise_logs: ['performed_on', 'exercise_id'],
  family_members: ['id'],
  body_measurements: ['measured_on'],
  custom_foods: ['id'],
};

/** Document id for a row. Parts are URI-encoded because ids can't contain "/". */
export function rowId(table: SyncTable, values: Record<string, unknown>): string {
  const cols = KEY_COLUMNS[table];
  if (!cols.length) return 'me';
  return cols
    .map((c) => {
      const v = values[c];
      // Permanent: retrying can't add the missing field, so it mustn't hold up the queue.
      if (v === undefined || v === null || v === '') throw Object.assign(new Error(`${table}: missing ${c}`), { code: 'invalid-argument' });
      return encodeURIComponent(String(v));
    })
    .join('__');
}

export type SyncOp =
  | { kind: 'upsert'; table: SyncTable; key: string; row: Record<string, unknown> }
  | { kind: 'delete'; table: SyncTable; key: string; match: Record<string, string | number> };

export interface FailedOp {
  op: SyncOp;
  error: string;
  failedAt: string;
}

interface OutboxState {
  ops: SyncOp[];
  failed: FailedOp[];
  flushing: boolean;
  lastError: string | null;
  /** Consecutive temporary failures; drives the retry delay. */
  retries: number;
}

const useOutbox = create<OutboxState>()(
  persist((): OutboxState => ({ ops: [], failed: [], flushing: false, lastError: null, retries: 0 }), {
    name: 'fitsaathi/outbox',
    version: 2,
    storage: createJSONStorage(() => AsyncStorage),
    partialize: ({ ops, failed }) => ({ ops, failed }),
    migrate: (persisted) => ({ failed: [], ...(persisted as Partial<OutboxState>) }) as unknown as OutboxState,
  }),
);

const sameRow = (a: SyncOp, b: SyncOp) => a.table === b.table && a.key === b.key;

/** Queues a change. A newer op for the same row replaces an older unsent (or failed) one. */
export function enqueue(op: SyncOp) {
  const stamped: SyncOp =
    op.kind === 'upsert' && !UNVERSIONED.has(op.table) && op.row.updated_at === undefined
      ? { ...op, row: { ...op.row, updated_at: new Date().toISOString() } }
      : op;
  useOutbox.setState((s) => ({
    ops: [...s.ops.filter((o) => !sameRow(o, stamped)), stamped],
    failed: s.failed.filter((f) => !sameRow(f.op, stamped)),
  }));
  flush().catch(() => {});
}

/**
 * True when sending the same write again can never work: the security rules refuse it, or the
 * data itself is invalid. Network failures, timeouts, quota and expired sessions are temporary.
 */
export function isPermanentError(e: unknown): boolean {
  return ['permission-denied', 'invalid-argument', 'failed-precondition', 'out-of-range'].includes(errorCode(e));
}

/** 5 s, 10 s, 20 s … capped at 5 minutes. */
export const retryDelayMs = (retries: number) => Math.min(5000 * 2 ** Math.max(0, retries - 1), 5 * 60 * 1000);

let retryTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleRetry() {
  if (retryTimer) clearTimeout(retryTimer);
  const delay = retryDelayMs(useOutbox.getState().retries);
  retryTimer = setTimeout(() => {
    retryTimer = null;
    flush().catch(() => {});
  }, delay);
}

const describe = (e: unknown) => (e instanceof Error ? e.message : ((e as { message?: string })?.message ?? String(e)));

export async function flush(): Promise<void> {
  if (!isBackendConfigured || useOutbox.getState().flushing) return;
  useOutbox.setState({ flushing: true });
  try {
    // Before login there is no account yet; changes wait here and go up after login.
    const userId = await currentUserId();
    if (!userId) return;
    // Re-read each time: new ops may arrive while we are sending.
    for (let op = useOutbox.getState().ops[0]; op; op = useOutbox.getState().ops[0]) {
      let error: unknown = null;
      try {
        if (op.kind === 'upsert') await putRow(userId, op.table, rowId(op.table, op.row), op.row, !UNVERSIONED.has(op.table));
        else await deleteRow(userId, op.table, rowId(op.table, op.match));
      } catch (e) {
        if (!isPermanentError(e)) throw e;
        error = e;
      }
      const sent = op;
      useOutbox.setState((s) => ({
        ops: s.ops.filter((o) => o !== sent),
        failed: error ? [...s.failed, { op: sent, error: describe(error), failedAt: new Date().toISOString() }] : s.failed,
      }));
    }
    useOutbox.setState({ lastError: null, retries: 0 });
  } catch (e) {
    useOutbox.setState((s) => ({ lastError: describe(e), retries: s.retries + 1 }));
    scheduleRetry();
  } finally {
    useOutbox.setState({ flushing: false });
  }
}

/** Puts changes the server refused back in the queue, e.g. after a fix on the server. */
export function retryFailed() {
  useOutbox.setState((s) => ({ ops: [...s.ops, ...s.failed.map((f) => f.op)], failed: [] }));
  flush().catch(() => {});
}

/** Drops changes the server refused. They stay on this phone; only the backup copy is skipped. */
export function discardFailed() {
  useOutbox.setState({ failed: [] });
}

export function clearOutbox() {
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
  useOutbox.setState({ ops: [], failed: [], lastError: null, retries: 0 });
}

export const usePendingSyncCount = () => useOutbox((s) => s.ops.length);
export const useFailedSync = () => useOutbox((s) => s.failed);
export const useSyncError = () => useOutbox((s) => s.lastError);

export const pendingSyncCount = () => useOutbox.getState().ops.length;

/** For tests. */
export const outboxStore = useOutbox;

/** RFC 4122 v4 id. Collision resistance is all we need here, not secrecy. */
export function newId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = Math.floor(Math.random() * 16);
    // The variant nibble is one of 8, 9, a, b.
    return (ch === 'x' ? r : 8 + (r % 4)).toString(16);
  });
}
