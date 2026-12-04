import { computeStreak, toISODate, type ISODate } from '@/domain/streaks';

import { currentUserId, supabase } from './supabase';

/**
 * Accountability buddies (supabase/migrations/20261022010000_buddies.sql). Needs an account:
 * each side sees the other's name, streak and whether they trained today, nothing more.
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
  id: number;
  fromName: string;
  sentAt: string;
}

/** From this hour, a buddy who hasn't trained yet can be nudged with a highlight. */
export const NUDGE_HOUR = 19;

/** Turns Postgres messages from the buddy functions into the sentence to show. */
function fail(error: { message: string }): never {
  throw new Error(error.message.replace(/^.*?ERROR:\s*/, ''));
}

export async function createInvite(): Promise<string> {
  const { data, error } = await supabase.rpc('create_buddy_invite');
  if (error) fail(error);
  return data as string;
}

/** Returns the new buddy's name. */
export async function acceptInvite(code: string): Promise<string> {
  const { data, error } = await supabase.rpc('accept_buddy_invite', { invite_code: code.trim().toUpperCase() });
  if (error) fail(error);
  // A wrong or expired code comes back as null rather than an error, so the server can count it.
  if (data === null) throw new Error('That code is wrong or has expired');
  return data as string;
}

export async function removeBuddy(id: string): Promise<void> {
  const { error } = await supabase.rpc('remove_buddy', { buddy: id });
  if (error) fail(error);
}

interface StatusRow {
  buddy_id: string;
  display_name: string;
  active_dates: ISODate[];
  workout_dates: ISODate[];
  nudged_today: boolean;
}

export async function fetchBuddies(now = new Date()): Promise<Buddy[]> {
  const today = toISODate(now);
  const { data, error } = await supabase.rpc('buddy_statuses', { today });
  if (error) fail(error);
  return (data as StatusRow[]).map((r) => ({
    id: r.buddy_id,
    name: r.display_name,
    streakDays: computeStreak(r.active_dates, today).days,
    workedOutToday: r.workout_dates.includes(today),
    lastWorkout: r.workout_dates.length ? r.workout_dates[r.workout_dates.length - 1] : null,
    nudgedToday: r.nudged_today,
    activeDates: r.active_dates,
    workoutDates: r.workout_dates,
  }));
}

export async function sendNudge(buddyId: string): Promise<void> {
  const from = await currentUserId();
  const { error } = await supabase.from('buddy_nudges').insert({ from_user: from, to_user: buddyId });
  if (error) fail(/duplicate/.test(error.message) ? { message: 'You already nudged them today.' } : error);
}

export async function fetchNudges(): Promise<Nudge[]> {
  const { data, error } = await supabase.rpc('my_nudges');
  if (error) fail(error);
  return (data as { id: number; from_name: string; sent_at: string }[]).map((r) => ({ id: r.id, fromName: r.from_name, sentAt: r.sent_at }));
}

export async function markNudgesSeen(ids: number[]): Promise<void> {
  if (!ids.length) return;
  await supabase.from('buddy_nudges').update({ seen_at: new Date().toISOString() }).in('id', ids);
}

export const inviteMessage = (code: string, myName?: string) =>
  `💪 ${myName ? `${myName} wants` : 'I want'} you as my FitBuddy!\n\nWe’ll see each other’s streaks and nudge each other to train. ` +
  `Open FitBuddy → Buddies → “Enter a code” and type:\n\n*${code}*\n\n(Code works for 7 days.)`;

export const whatsappNudge = (buddyName: string) =>
  `Oye ${buddyName}! 👀 Aaj ka workout abhi baaki hai. Chal, bas 20 minute, saath mein karte hain 💪\n\n— sent from FitBuddy`;
