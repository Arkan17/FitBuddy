import type { Session } from '@supabase/supabase-js';
import { create } from 'zustand';

import { enqueueAllUserData, useAppStore, type UserData } from '@/store/app-store';

import { deleteAllProgressPhotos } from './progress-photos';
import { fetchUserData } from './pull';
import { currentUserId, isBackendConfigured, supabase } from './supabase';
import { SYNC_TABLES, clearOutbox, flush, pendingSyncCount } from './sync';

/**
 * Accounts. Signing up and logging in are the same step: enter an email, then the one-time
 * code Supabase emails. A new email gets a new account; a known one logs into it.
 * No password and no deep links are needed.
 */

interface AuthState {
  /** False until the saved session has been read, so the app doesn't flash the login screen. */
  ready: boolean;
  userId: string | null;
  email: string | null;
}

export const useAuth = create<AuthState>(() => ({ ready: !isBackendConfigured, userId: null, email: null }));

function setFromSession(session: Session | null) {
  // Guest sessions from older builds don't count as an account.
  const user = session?.user.is_anonymous ? undefined : session?.user;
  useAuth.setState({ ready: true, userId: user?.id ?? null, email: user?.email || null });
}

/** True while a login is loading the account's data; launch sync must not interleave with it. */
let loggingIn = false;

let listening = false;

export function startAuthListener() {
  if (listening || !isBackendConfigured) return;
  listening = true;
  supabase.auth.getSession().then(({ data }) => {
    if (data.session?.user.is_anonymous) supabase.auth.signOut({ scope: 'local' });
    setFromSession(data.session);
  });
  supabase.auth.onAuthStateChange((_event, session) => setFromSession(session));
}

/** Emails a one-time code, creating the account if the email is new. */
export async function requestEmailCode(email: string): Promise<void> {
  const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
  if (error) throw error;
}

export function verifyEmailCode(email: string, token: string): Promise<void> {
  return completeLogin(() => supabase.auth.verifyOtp({ email, token, type: 'email' }));
}

type LoginResult = { data: { user: { id: string } | null }; error: Error | null };

/** Runs any Supabase login call (email code, Google, Apple), then loads the account onto this device. */
export async function completeLogin(login: () => Promise<LoginResult>): Promise<void> {
  loggingIn = true;
  try {
    const { data, error } = await login();
    if (error) throw error;
    if (data.user) await adoptAccount(data.user.id);
  } finally {
    loggingIn = false;
  }
}

/** After logging in: the account's saved plan wins; a brand-new account takes whatever is on this device. */
async function adoptAccount(userId: string, remote?: UserData) {
  remote ??= await fetchUserData();
  const store = useAppStore.getState();
  if (remote.profile) {
    // Changes queued before this login must not overwrite the account's data.
    clearOutbox();
    store.replaceUserData(remote, userId);
  } else {
    store.setAccountId(userId);
    if (store.profile) enqueueAllUserData();
  }
}

/**
 * On app start: push local changes. The account's data is downloaded only when this device
 * doesn't already hold it (an update from an older build, or a session restored without
 * a login), which keeps launches cheap. Local data is left alone if anything is unsent.
 */
export async function syncDown(): Promise<void> {
  if (!isBackendConfigured) return;
  try {
    const userId = await currentUserId();
    if (loggingIn || !userId) return;
    await flush();
    if (useAppStore.getState().accountId === userId) return;
    if (useAppStore.getState().isDemo || pendingSyncCount() > 0) return;
    const remote = await fetchUserData();
    // The user changed something while we were downloading; try again next launch.
    if (loggingIn || useAppStore.getState().isDemo || pendingSyncCount() > 0) return;
    await adoptAccount(userId, remote);
  } catch {
    // Offline or the server is unreachable: the device copy keeps working.
  }
}

/** Clears this device's plan and history, including progress photos (which only ever live here). */
function wipeDevice() {
  useAppStore.getState().resetAll();
  deleteAllProgressPhotos().catch(() => {});
}

/** Logs out of an email account. Refuses while changes are unsent, since they would be lost. */
export async function signOut(): Promise<void> {
  await flush();
  if (pendingSyncCount() > 0) throw new Error('Some changes haven’t been saved to your account yet. Connect to the internet and try again.');
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  if (error) throw error;
  wipeDevice();
}

/** Permanently deletes the account and all its data (server-side, see supabase/functions/delete-account). */
export async function deleteAccount(): Promise<void> {
  if (isBackendConfigured && !useAppStore.getState().isDemo) {
    const { error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
    if (error) throw error;
    await supabase.auth.signOut({ scope: 'local' });
  }
  wipeDevice();
}

/** Clears the plan and history on this device and in the account, keeping the login. */
export async function startOver(): Promise<void> {
  if (isBackendConfigured && !useAppStore.getState().isDemo) {
    const userId = await currentUserId();
    // Otherwise the next launch would download everything again.
    for (const table of userId ? SYNC_TABLES : []) {
      const { error } = await supabase.from(table).delete().eq('user_id', userId!);
      if (error) throw error;
    }
  }
  wipeDevice();
}

export const RATE_LIMITED = 'Too many tries. Please wait a minute and try again.';

/** Turns Supabase and network errors into something a person can act on. */
export function friendlyAuthError(e: unknown): string {
  const message = e instanceof Error ? e.message : String(e);
  if (/expired|invalid.*(otp|token)|token.*invalid/i.test(message)) return 'That code is wrong or has expired. Ask for a new one.';
  if (/rate limit|security purposes|too many/i.test(message)) return RATE_LIMITED;
  if (/network|fetch|timed? ?out/i.test(message)) return 'No internet connection. Check it and try again.';
  return message;
}
