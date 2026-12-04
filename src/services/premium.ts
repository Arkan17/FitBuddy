import { collection, doc, getDocs, onSnapshot } from '@react-native-firebase/firestore';
import * as WebBrowser from 'expo-web-browser';

import { PAYMENTS_URL } from '@/config/env';
import type { Entitlement, PlanItem } from '@/domain/premium';

import { auth, db } from './firebase';

/**
 * FitBuddy Pro talks to two places:
 *  - Firestore, read-only: entitlements/{uid} (who has Pro) and store_prices (what it costs).
 *  - The payments Worker (cloudflare/payments): starts a Cashfree payment, checks it, redeems codes.
 * Only the Worker can grant Pro, after it confirms the payment with Cashfree itself.
 */

export const paymentsAvailable = PAYMENTS_URL !== '';

export interface StorePrice {
  item: PlanItem;
  title: string;
  amountPaise: number;
  premiumDays: number | null;
}

type Raw = Record<string, unknown>;

const toIso = (v: unknown): string | null => {
  if (!v) return null;
  if (typeof v === 'string') return v;
  const t = v as { toDate?: () => Date };
  return t.toDate ? t.toDate().toISOString() : null;
};

export function entitlementFromDoc(data: Raw | undefined): Entitlement | null {
  if (!data) return null;
  return {
    premium: data.premium === true,
    expiresAt: toIso(data.expiresAt),
    source: (data.source as Entitlement['source']) ?? null,
    item: (data.item as string) ?? null,
  };
}

/** Calls the user's entitlement listener on every change. Returns the unsubscribe function. */
export function watchEntitlement(uid: string, onChange: (e: Entitlement | null) => void, onError?: (e: unknown) => void) {
  return onSnapshot(
    doc(db(), 'entitlements', uid),
    (snap) => onChange(entitlementFromDoc(snap.data() as Raw | undefined)),
    (e) => onError?.(e),
  );
}

/** Active plans and their prices, cheapest per day first. Null when offline. */
export async function fetchPrices(): Promise<StorePrice[] | null> {
  try {
    const snap = await getDocs(collection(db(), 'store_prices'));
    return snap.docs
      .map((d): Raw & { id: string } => ({ id: d.id, ...(d.data() as Raw) }))
      .filter((p) => p.active === true && (p.id === 'pro_month' || p.id === 'pro_year'))
      .map((p) => ({
        item: p.id as PlanItem,
        title: String(p.title ?? ''),
        amountPaise: Number(p.amountPaise),
        premiumDays: p.premiumDays == null ? null : Number(p.premiumDays),
      }));
  } catch {
    return null;
  }
}

/** POSTs to the Worker as the logged-in user. Errors come back as readable messages. */
async function callWorker<T>(path: string, body: object): Promise<T> {
  if (!paymentsAvailable) throw new Error('Payments aren’t set up in this build yet.');
  const user = auth().currentUser;
  if (!user) throw new Error('Please log in first, so Pro is saved to your account.');
  const token = await user.getIdToken();
  let res: Response;
  try {
    res = await fetch(`${PAYMENTS_URL}${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('No internet connection. Please try again.');
  }
  const json = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok || !json) throw new Error(json?.error ?? `Something went wrong (${res.status}). Please try again.`);
  return json;
}

export type CheckResult = { status: 'paid'; entitlement: Entitlement } | { status: 'pending' | 'failed' };

export const checkPayment = (paymentId: string) => callWorker<CheckResult>('/check', { payment_id: paymentId });

export const redeemCode = (code: string) =>
  callWorker<{ entitlement: Entitlement }>('/redeem', { code: code.replace(/\s/g, '').toUpperCase() });

/**
 * Opens Cashfree checkout in an in-app browser and, once it closes, asks the Worker whether the
 * payment went through. The checkout's last page links back to fitbuddy://premium, which closes it.
 */
export async function buyPlan(item: PlanItem, onStarted?: (paymentId: string) => void): Promise<CheckResult> {
  const { payment_id, url } = await callWorker<{ payment_id: string; url: string }>('/create', { item });
  onStarted?.(payment_id);
  await WebBrowser.openAuthSessionAsync(url, 'fitbuddy://premium');
  // Cashfree can take a moment to mark the order paid; give it a few tries.
  for (let i = 0; i < 4; i++) {
    const result = await checkPayment(payment_id);
    if (result.status !== 'pending') return result;
    await new Promise((r) => setTimeout(r, 1500));
  }
  return { status: 'pending' };
}
