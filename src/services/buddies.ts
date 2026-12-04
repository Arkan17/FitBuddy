import { computeStreak, toISODate, type ISODate } from '@/domain/streaks';

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from '@react-native-firebase/firestore';

import { currentUserId, db, errorCode } from './firebase';

/**
 * Accountability buddies. Needs an account: each side sees the other's name, streak and whether
 * they trained today, nothing more. Firestore layout (enforced by firestore.rules):
 *
 *   invites/{code}                 { inviter, inviterName, createdAt, expiresAt }
 *   users/{uid}/buddies/{buddyId}  { since, code }   one per side, written together on accept
 *   users/{uid}/public/status      { displayName, activeDates, workoutDates, updatedAt }
 *                                  readable only by people in users/{uid}/buddies
 *   users/{to}/nudges/{from}__{date}  { from, fromName, sentOn, sentAt, seen }  one a day
 */

export interface Buddy {
  id: string;
  name: string;
  streakDays: number;
  workedOutToday: boolean;
  lastWorkout: ISODate | null;
  nudgedToday: boolean;
  /** Last 60 days. For shared streaks and the weekly board. */
  activeDates: ISODate[];
  /** Last 14 days. */
  workoutDates: ISODate[];
}

export interface Nudge {
  id: string;
  fromName: string;
  sentAt: string;
}

/** From this hour, a buddy who hasn't trained yet can be nudged with a highlight. */
export const NUDGE_HOUR = 19;

/** Most buddies anyone may have. */
export const MAX_BUDDIES = 5;

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const INVITE_DAYS = 7;

const randomCode = () => Array.from({ length: 6 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join('');

async function me(): Promise<string> {
  const uid = await currentUserId();
  if (!uid) throw new Error('Log in to use buddies.');
  return uid;
}

const buddiesOf = (uid: string) => collection(db(), 'users', uid, 'buddies');
const statusOf = (uid: string) => doc(db(), 'users', uid, 'public', 'status');
const nudgesOf = (uid: string) => collection(db(), 'users', uid, 'nudges');
const invites = () => collection(db(), 'invites');

async function myBuddyIds(uid: string): Promise<string[]> {
  return (await getDocs(buddiesOf(uid))).docs.map((d) => d.id);
}

/** Returns a fresh invite code for the caller, replacing any older unused one. */
export async function createInvite(myName?: string): Promise<string> {
  const uid = await me();
  if ((await myBuddyIds(uid)).length >= MAX_BUDDIES) throw new Error(`You already have ${MAX_BUDDIES} buddies`);
  const old = await getDocs(query(invites(), where('inviter', '==', uid)));
  await Promise.all(old.docs.map((d) => deleteDoc(d.ref)));
  const now = new Date();
  // Stored as a Firestore timestamp so the security rules can compare it with the server's clock.
  const expiresAt = new Date(now.getTime() + INVITE_DAYS * 86400000);
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = randomCode();
    try {
      // The rules allow only creating, so a code someone else holds is refused instead of overwritten.
      await setDoc(doc(invites(), code), { inviter: uid, inviterName: myName ?? null, createdAt: now.toISOString(), expiresAt });
      return code;
    } catch (e) {
      if (errorCode(e) !== 'permission-denied') throw e;
    }
  }
  throw new Error('Couldn’t make a code. Please try again.');
}

/** Links the caller with whoever made `code`. Returns the new buddy's name. */
export async function acceptInvite(rawCode: string): Promise<string> {
  const uid = await me();
  const code = rawCode.trim().toUpperCase();
  const snap = await getDoc(doc(invites(), code));
  const invite = snap.exists() ? (snap.data() as { inviter: string; inviterName: string | null; expiresAt: { toDate(): Date } }) : null;
  if (!invite || invite.expiresAt.toDate() <= new Date()) throw new Error('That code is wrong or has expired');
  const them = invite.inviter;
  if (them === uid) throw new Error('That is your own code. Send it to a friend!');
  const mine = await myBuddyIds(uid);
  if (mine.includes(them)) throw new Error('You are already buddies');
  if (mine.length >= MAX_BUDDIES) throw new Error(`You already have ${MAX_BUDDIES} buddies`);
  const since = new Date().toISOString();
  const batch = writeBatch(db());
  batch.set(doc(buddiesOf(uid), them), { since, code });
  batch.set(doc(buddiesOf(them), uid), { since, code });
  batch.delete(doc(invites(), code));
  await batch.commit();
  return invite.inviterName || 'your buddy';
}

export async function removeBuddy(id: string): Promise<void> {
  const uid = await me();
  const batch = writeBatch(db());
  batch.delete(doc(buddiesOf(uid), id));
  batch.delete(doc(buddiesOf(id), uid));
  await batch.commit();
}

interface Status {
  displayName: string | null;
  activeDates: ISODate[];
  workoutDates: ISODate[];
}

const nudgeId = (from: string, date: ISODate) => `${from}__${date}`;

export async function fetchBuddies(now = new Date()): Promise<Buddy[]> {
  const uid = await me();
  const today = toISODate(now);
  const links = (await getDocs(buddiesOf(uid))).docs.sort((a, b) => String(a.data().since).localeCompare(String(b.data().since)));
  const rows = await Promise.all(
    links.map(async (link) => {
      const id = link.id;
      let status: Status | null = null;
      try {
        const snap = await getDoc(statusOf(id));
        status = snap.exists() ? (snap.data() as Status) : null;
      } catch (e) {
        // They removed us: drop our side of the link too.
        if (errorCode(e) === 'permission-denied') {
          await deleteDoc(link.ref).catch(() => {});
          return null;
        }
        throw e;
      }
      const nudged = await getDoc(doc(nudgesOf(id), nudgeId(uid, today)));
      const activeDates = (status?.activeDates ?? []).filter((d) => d <= today);
      const workoutDates = status?.workoutDates ?? [];
      return {
        id,
        name: status?.displayName || 'Buddy',
        streakDays: computeStreak(activeDates, today).days,
        workedOutToday: workoutDates.includes(today),
        lastWorkout: workoutDates.length ? workoutDates[workoutDates.length - 1] : null,
        nudgedToday: nudged.exists(),
        activeDates,
        workoutDates,
      } satisfies Buddy;
    }),
  );
  return rows.filter((r): r is Buddy => r !== null);
}

export async function sendNudge(buddyId: string, myName?: string): Promise<void> {
  const uid = await me();
  const now = new Date();
  const sentOn = toISODate(now);
  const ref = doc(nudgesOf(buddyId), nudgeId(uid, sentOn));
  if ((await getDoc(ref)).exists()) throw new Error('You already nudged them today.');
  await setDoc(ref, { from: uid, fromName: myName ?? null, sentOn, sentAt: now.toISOString(), seen: false });
}

/** Unseen nudges for the caller, only from current buddies. */
export async function fetchNudges(): Promise<Nudge[]> {
  const uid = await me();
  const [snap, buddies] = await Promise.all([getDocs(query(nudgesOf(uid), where('seen', '==', false))), myBuddyIds(uid)]);
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as { from: string; fromName: string | null; sentAt: string }) }))
    .filter((n) => buddies.includes(n.from))
    .sort((a, b) => b.sentAt.localeCompare(a.sentAt))
    .map((n) => ({ id: n.id, fromName: n.fromName || 'Your buddy', sentAt: n.sentAt }));
}

export async function markNudgesSeen(ids: string[]): Promise<void> {
  const uid = await currentUserId();
  if (!uid || !ids.length) return;
  await Promise.all(ids.map((id) => updateDoc(doc(nudgesOf(uid), id), { seen: true })));
}

/**
 * What buddies may see of me: name, the days I was active (the same days my own streak counts)
 * over the last 60 days, and workout days over the last 14. Nothing else.
 */
export function buddyStatus(
  displayName: string | undefined,
  activeDates: ISODate[],
  workoutLog: { date: ISODate; status: string }[],
  now = new Date(),
): Status {
  const today = toISODate(now);
  const since = (days: number) => toISODate(new Date(now.getTime() - days * 86400000));
  const [from60, from14] = [since(60), since(14)];
  const done = workoutLog.filter((w) => w.status === 'done').map((w) => w.date);
  return {
    displayName: displayName || null,
    activeDates: [...new Set(activeDates)].filter((d) => d > from60 && d <= today).sort(),
    workoutDates: [...new Set(done)].filter((d) => d > from14 && d <= today).sort(),
  };
}

export async function publishBuddyStatus(status: Status): Promise<void> {
  const uid = await currentUserId();
  if (!uid) return;
  await setDoc(statusOf(uid), { ...status, updatedAt: new Date().toISOString() });
}

/** On account deletion: unlink from every buddy and remove everything buddy-related of mine. */
export async function deleteBuddyData(uid: string): Promise<void> {
  for (const id of await myBuddyIds(uid)) await deleteDoc(doc(buddiesOf(id), uid)).catch(() => {});
  const mine = [
    ...(await getDocs(buddiesOf(uid))).docs,
    ...(await getDocs(nudgesOf(uid))).docs,
    ...(await getDocs(query(invites(), where('inviter', '==', uid)))).docs,
  ];
  await Promise.all(mine.map((d) => deleteDoc(d.ref)));
  await deleteDoc(statusOf(uid));
}

export const inviteMessage = (code: string, myName?: string) =>
  `💪 ${myName ? `${myName} wants` : 'I want'} you as my FitBuddy!\n\nWe’ll see each other’s streaks and nudge each other to train. ` +
  `Open FitBuddy → Buddies → “Enter a code” and type:\n\n*${code}*\n\n(Code works for 7 days.)`;

export const whatsappNudge = (buddyName: string) =>
  `Oye ${buddyName}! 👀 Aaj ka workout abhi baaki hai. Chal, bas 20 minute, saath mein karte hain 💪\n\n— sent from FitBuddy`;
