// FitBuddy Pro rules: how long Pro lasts, granting it after a payment, and bonus codes.
//
// Firestore layout (only this Worker writes these; the app only reads its own):
//   entitlements/{uid}            { premium, expiresAt (null = lifetime), source, item, updatedAt }
//   payments/{paymentId}          { uid, item, amountPaise, status, orderId, providerPaymentId, createdAt, paidAt }
//   store_prices/{item}           { title, amountPaise, premiumDays (null = lifetime), active }
//   premium_codes/{CODE}          { days (null = lifetime), maxUses, uses, active, expiresAt }
//   code_redemptions/{CODE}_{uid} one per user per code
import type { Env } from './env';
import type { Doc, Write } from './firestore';
import { runTransaction } from './firestore';
import { UserError } from './http';

const DAY_MS = 24 * 60 * 60 * 1000;

/** The entitlement as the app receives it. expiresAt is an ISO date, or null for lifetime. */
export interface EntitlementOut {
  premium: boolean;
  expiresAt: string | null;
  source: string | null;
  item: string | null;
}

export const isLifetime = (ent: Record<string, unknown> | null | undefined) =>
  !!ent && ent.premium === true && ent.expiresAt === null;

/**
 * When Pro ends after adding `days`:
 *   - lifetime grant (days = null), or already lifetime -> null (lifetime stays lifetime)
 *   - still active -> current end + days (buying early never loses days)
 *   - none / lapsed -> now + days
 */
export function newExpiry(
  current: Record<string, unknown> | null | undefined,
  days: number | null,
  now: Date,
): Date | null {
  if (days === null || isLifetime(current)) return null;
  const end = current?.premium === true && current.expiresAt instanceof Date ? current.expiresAt : null;
  const start = end && end.getTime() > now.getTime() ? end.getTime() : now.getTime();
  return new Date(start + days * DAY_MS);
}

/** Codes are stored uppercase: " fit 2026 " -> "FIT2026". */
export const normalizeCode = (raw: string) => raw.replace(/\s+/g, '').toUpperCase();

/** What a bonus code may look like (it's also a Firestore document id). */
export const CODE_RE = /^[A-Z0-9_-]{3,40}$/;

export function entitlementOut(ent: Record<string, unknown> | null | undefined): EntitlementOut {
  if (!ent) return { premium: false, expiresAt: null, source: null, item: null };
  return {
    premium: ent.premium === true,
    expiresAt: ent.expiresAt instanceof Date ? ent.expiresAt.toISOString() : null,
    source: typeof ent.source === 'string' ? ent.source : null,
    item: typeof ent.item === 'string' ? ent.item : null,
  };
}

/** Days of Pro: a positive whole number, or null for lifetime. Anything else is a setup mistake. */
function readDays(v: unknown, where: string): number | null {
  if (v === null) return null;
  if (typeof v === 'number' && Number.isInteger(v) && v > 0) return v;
  throw new Error(`${where}: days must be a positive whole number or null`);
}

/** The write that sets the user's entitlement, guarded by what we read. */
function entitlementWrite(uid: string, ent: Doc | null, data: Record<string, unknown>): Write {
  return {
    path: `entitlements/${uid}`,
    data,
    precondition: ent ? { updateTime: ent.updateTime } : { exists: false },
  };
}

/**
 * Marks a payment paid and extends the user's Pro, in ONE transaction. Safe to call any number
 * of times (webhook and /check at the same moment): only the first call changes anything.
 * Returns the user's entitlement afterwards.
 */
export async function grantPayment(
  env: Env,
  paymentId: string,
  paid: { providerPaymentId: string; amountPaise: number },
  now = () => new Date(),
): Promise<{ granted: boolean; entitlement: EntitlementOut }> {
  return runTransaction<{ granted: boolean; entitlement: EntitlementOut }>(env, async (get) => {
    const pay = await get(`payments/${paymentId}`);
    if (!pay) throw new Error(`payments/${paymentId} not found`);
    const uid = String(pay.data.uid);
    const item = String(pay.data.item);
    const ent = await get(`entitlements/${uid}`);

    // Already granted (by the webhook or an earlier /check): nothing to do.
    if (pay.data.status === 'paid') {
      return { writes: [], result: { granted: false, entitlement: entitlementOut(ent?.data) } };
    }
    // Cashfree charged what we asked for (we set it), but never grant for less.
    if (paid.amountPaise < Number(pay.data.amountPaise)) {
      throw new Error(`payment ${paymentId}: paid ${paid.amountPaise} < price ${pay.data.amountPaise}`);
    }
    // Days come from the price list (it may have been switched off since: the user still paid).
    const price = await get(`store_prices/${item}`);
    if (!price) throw new Error(`store_prices/${item} missing while granting ${paymentId}`);
    const days = readDays(price.data.premiumDays, `store_prices/${item}.premiumDays`);

    const t = now();
    const writes: Write[] = [
      {
        path: `payments/${paymentId}`,
        data: { status: 'paid', providerPaymentId: paid.providerPaymentId, paidAt: t },
        fields: ['status', 'providerPaymentId', 'paidAt'],
        precondition: { updateTime: pay.updateTime },
      },
    ];
    let after = ent?.data ?? null;
    if (!isLifetime(ent?.data)) {
      after = { premium: true, expiresAt: newExpiry(ent?.data, days, t), source: 'purchase', item, updatedAt: t };
      writes.push(entitlementWrite(uid, ent, after));
    }
    return { writes, result: { granted: true, entitlement: entitlementOut(after) } };
  });
}

/** Redeems a bonus code for the user. Throws UserError with a readable reason if it can't. */
export async function redeemCode(
  env: Env,
  uid: string,
  rawCode: string,
  now = () => new Date(),
): Promise<EntitlementOut> {
  const code = normalizeCode(rawCode);
  if (!CODE_RE.test(code)) throw new UserError("That code isn't valid. Check it and try again.", 404);

  return runTransaction(env, async (get) => {
    const t = now();
    const c = await get(`premium_codes/${code}`);
    const redemption = await get(`code_redemptions/${code}_${uid}`);
    const ent = await get(`entitlements/${uid}`);

    if (!c || c.data.active !== true) throw new UserError("That code isn't valid. Check it and try again.", 404);
    if (redemption) throw new UserError("You've already used this code.", 409);
    if (c.data.expiresAt instanceof Date && c.data.expiresAt.getTime() <= t.getTime()) {
      throw new UserError('This code has expired.', 410);
    }
    const uses = Number(c.data.uses ?? 0);
    if (uses >= Number(c.data.maxUses ?? 0)) throw new UserError('This code has been used up.', 410);
    if (isLifetime(ent?.data)) throw new UserError('You already have FitBuddy Pro for life, so keep this code for a friend.', 409);

    const days = readDays(c.data.days, `premium_codes/${code}.days`);
    const after = { premium: true, expiresAt: newExpiry(ent?.data, days, t), source: 'code', item: code, updatedAt: t };
    const writes: Write[] = [
      {
        path: `premium_codes/${code}`,
        data: { uses: uses + 1 },
        fields: ['uses'],
        precondition: { updateTime: c.updateTime },
      },
      {
        path: `code_redemptions/${code}_${uid}`,
        data: { code, uid, days, redeemedAt: t },
        precondition: { exists: false },
      },
      entitlementWrite(uid, ent, after),
    ];
    return { writes, result: entitlementOut(after) };
  });
}
