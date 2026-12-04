import {
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  type User,
  type UserCredential,
} from '@react-native-firebase/auth';
import { create } from 'zustand';

import { enqueueAllUserData, useAppStore, type UserData } from '@/store/app-store';

import { deleteBuddyData } from './buddies';
import { auth, currentUserId, deleteAllRows, isBackendConfigured } from './firebase';
import { deleteAllProgressPhotos } from './progress-photos';
import { fetchUserData } from './pull';
import { SYNC_TABLES, clearOutbox, flush, pendingSyncCount } from './sync';

/**
 * Accounts (Firebase Auth): "Continue with Google / Apple", or an email and password.
 * Firebase emails password-reset links itself, so no server code is needed.
 */

interface AuthState {
  /** False until the saved session has been read, so the app doesn't flash the login screen. */
  ready: boolean;
  userId: string | null;
  email: string | null;
}

export const useAuth = create<AuthState>(() => ({ ready: !isBackendConfigured, userId: null, email: null }));

function setFromUser(user: User | null) {
  useAuth.setState({ ready: true, userId: user?.uid ?? null, email: user?.email || null });
}

/** True while a login is loading the account's data; launch sync must not interleave with it. */
let loggingIn = false;

let listening = false;

export function startAuthListener() {
  if (listening || !isBackendConfigured) return;
  listening = true;
  onAuthStateChanged(auth(), setFromUser);
}

/** Creates an account with an email and password, then saves this phone's plan to it. */
export function signUpWithEmail(email: string, password: string): Promise<void> {
  return completeLogin(() => createUserWithEmailAndPassword(auth(), email, password));
}

export function logInWithEmail(email: string, password: string): Promise<void> {
  return completeLogin(() => signInWithEmailAndPassword(auth(), email, password));
}

/** Firebase emails a link to choose a new password. */
export async function sendPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth(), email);
}

/** Runs any Firebase login (email, Google, Apple), then loads the account onto this device. */
export async function completeLogin(login: () => Promise<UserCredential>): Promise<void> {
  loggingIn = true;
  try {
    const { user } = await login();
    await adoptAccount(user.uid);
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
  await firebaseSignOut(auth());
  wipeDevice();
}

/** Deletes every row of the user's own data in Firestore. */
async function deleteRemoteData(userId: string): Promise<void> {
  for (const table of SYNC_TABLES) await deleteAllRows(userId, table);
}

/**
 * Permanently deletes the account and all its data. The data goes first, while the login still
 * allows it. Firebase refuses to delete a login that is not recent; friendlyAuthError then asks
 * the person to log in again, and nothing on the phone is wiped.
 */
export async function deleteAccount(): Promise<void> {
  const user = auth().currentUser;
  if (isBackendConfigured && !useAppStore.getState().isDemo && user) {
    await flush().catch(() => {});
    clearOutbox();
    await deleteRemoteData(user.uid);
    await deleteBuddyData(user.uid);
    await deleteUser(user);
  }
  wipeDevice();
}

/** Clears the plan and history on this device and in the account, keeping the login. */
export async function startOver(): Promise<void> {
  if (isBackendConfigured && !useAppStore.getState().isDemo) {
    const userId = await currentUserId();
    // Otherwise the next launch would download everything again.
    if (userId) await deleteRemoteData(userId);
  }
  wipeDevice();
}

export const RATE_LIMITED = 'Too many tries. Please wait a minute and try again.';
const NO_INTERNET = 'No internet connection. Check it and try again.';

const AUTH_MESSAGES: Record<string, string> = {
  'auth/invalid-credential': 'Email or password is wrong.',
  'auth/wrong-password': 'Email or password is wrong.',
  'auth/user-not-found': 'No account with this email. Create one instead.',
  'auth/email-already-in-use': 'This email already has an account. Log in instead.',
  'auth/invalid-email': 'That email address doesn’t look right.',
  'auth/weak-password': 'Use a password with at least 6 characters.',
  'auth/too-many-requests': RATE_LIMITED,
  'auth/network-request-failed': NO_INTERNET,
  'auth/requires-recent-login': 'For your safety, log out, log in again, then delete your account.',
  'auth/account-exists-with-different-credential': 'This email already uses another way to log in. Try Google, or your email and password.',
  'firestore/unavailable': NO_INTERNET,
};

/** Turns Firebase and network errors into something a person can act on. */
export function friendlyAuthError(e: unknown): string {
  const code = String((e as { code?: string })?.code ?? '');
  if (AUTH_MESSAGES[code]) return AUTH_MESSAGES[code];
  const message = e instanceof Error ? e.message : String(e);
  if (/network|fetch|timed? ?out|unavailable/i.test(message)) return NO_INTERNET;
  // React Native Firebase prefixes messages with "[auth/code]".
  return message.replace(/^\[[^\]]+\]\s*/, '');
}
