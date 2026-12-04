import { getApp } from '@react-native-firebase/app';
import { getAuth } from '@react-native-firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  getFirestore,
  runTransaction,
  writeBatch,
} from '@react-native-firebase/firestore';

/**
 * Firebase: Auth for accounts, Firestore for each user's data. The native config
 * (android/app/google-services.json, ios/FitBuddy/GoogleService-Info.plist) names the project.
 *
 * Every user's rows live at users/{uid}/{table}/{rowId}, where `table` is one of SYNC_TABLES and the
 * row keeps the same snake_case fields the app always used. firestore.rules lets each person
 * read and write only their own users/{uid} tree.
 *
 * Firestore keeps its own offline cache, but the app's outbox (sync.ts) still decides what is
 * sent and when, so the device copy in the store stays the source of truth for the UI.
 */

export const isBackendConfigured = true;

const app = () => getApp();
export const auth = () => getAuth(app());
export const db = () => getFirestore(app());

/** The logged-in user, or null before sign-up / after logging out. */
export async function currentUserId(): Promise<string | null> {
  return auth().currentUser?.uid ?? null;
}

const rows = (uid: string, table: string) => collection(db(), 'users', uid, table);

/**
 * Writes one row. With `versioned`, the copy with the newest `updated_at` wins, so a phone that
 * was offline for a week can't overwrite newer data from another phone.
 */
export async function putRow(uid: string, table: string, id: string, row: Record<string, unknown>, versioned: boolean): Promise<void> {
  const ref = doc(rows(uid, table), id);
  if (!versioned) {
    await writeBatch(db()).set(ref, row).commit();
    return;
  }
  await runTransaction(db(), async (tx) => {
    const current = await tx.get(ref);
    const theirs = current.exists() ? (current.data()?.updated_at as string | undefined) : undefined;
    if (theirs && typeof row.updated_at === 'string' && theirs > row.updated_at) return;
    tx.set(ref, row);
  });
}

export async function deleteRow(uid: string, table: string, id: string): Promise<void> {
  await deleteDoc(doc(rows(uid, table), id));
}

export async function listRows<T>(uid: string, table: string): Promise<T[]> {
  const snap = await getDocs(rows(uid, table));
  return snap.docs.map((d) => d.data() as T);
}

/** Deletes every row of one table, in batches of 400 (Firestore allows 500 writes per batch). */
export async function deleteAllRows(uid: string, table: string): Promise<void> {
  const snap = await getDocs(rows(uid, table));
  for (let i = 0; i < snap.docs.length; i += 400) {
    const batch = writeBatch(db());
    for (const d of snap.docs.slice(i, i + 400)) batch.delete(d.ref);
    await batch.commit();
  }
}

/** Firestore error code without the "firestore/" prefix React Native Firebase adds. */
export const errorCode = (e: unknown) => String((e as { code?: string })?.code ?? '').replace(/^\w+\//, '');
