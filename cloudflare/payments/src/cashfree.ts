// Cashfree Payment Gateway orders, the same way Tutoza does it (supabase/functions/_shared/cashfree.ts).
// Docs: https://www.cashfree.com/docs/api-reference/payments/latest/orders/create
//
//   - We create an order (amount from Firestore store_prices, never from the app).
//   - Cashfree returns a payment_session_id. Our own /pay page opens Cashfree checkout with it.
//   - To learn whether it was paid we always ask Cashfree's API (/orders/{id} and
//     /orders/{id}/payments), never the app or a webhook body.
//
// Order ids are "cfo_" + our payment id (Cashfree allows 3-45 chars of [A-Za-z0-9_-]).
import type { Env } from './env';
import { workerUrl } from './env';
import { bytesToB64 } from './b64';
import { safeEqual } from './http';

export const CFO_PREFIX = 'cfo_';
export const API_VERSION = '2026-01-01';

export const cfMode = (env: Env): 'production' | 'sandbox' =>
  env.CASHFREE_ENV === 'production' ? 'production' : 'sandbox';

const base = (env: Env) =>
  cfMode(env) === 'production' ? 'https://api.cashfree.com/pg' : 'https://sandbox.cashfree.com/pg';

async function cf(env: Env, path: string, init?: RequestInit): Promise<any> {
  const res = await fetch(`${base(env)}${path}`, {
    ...init,
    headers: {
      'x-client-id': env.CASHFREE_APP_ID ?? '',
      'x-client-secret': env.CASHFREE_SECRET_KEY ?? '',
      'x-api-version': API_VERSION,
      'Content-Type': 'application/json',
    },
  });
  const json = (await res.json().catch(() => ({}))) as { message?: string };
  if (!res.ok) throw new Error(json?.message ?? `Cashfree error ${res.status}`);
  return json;
}

/** Creates a Cashfree order and returns the /pay URL that opens checkout. */
export async function createOrder(
  env: Env,
  opts: { paymentId: string; amountPaise: number; title: string; uid: string; item: string },
): Promise<{ orderId: string; url: string }> {
  const orderId = CFO_PREFIX + opts.paymentId;
  const order = await cf(env, '/orders', {
    method: 'POST',
    body: JSON.stringify({
      order_id: orderId,
      order_amount: opts.amountPaise / 100, // Cashfree wants rupees
      order_currency: 'INR',
      order_expiry_time: new Date(Date.now() + 60 * 60 * 1000).toISOString(), // valid 1 hour
      order_note: opts.title,
      customer_details: {
        customer_id: opts.uid.replace(/[^A-Za-z0-9]/g, '').slice(0, 50) || 'fitbuddyuser', // alphanumeric only
        // Cashfree requires a phone. We don't collect one, so we send a placeholder (like Tutoza).
        customer_phone: '9999999999',
      },
      order_meta: {
        return_url: `${workerUrl(env)}/pay?done=1`,
        notify_url: `${workerUrl(env)}/cashfree-webhook`,
      },
      order_tags: { payment_id: opts.paymentId, item: opts.item },
    }),
  });
  if (!order.payment_session_id) throw new Error('Cashfree did not return a payment_session_id');
  const url = `${workerUrl(env)}/pay?m=${cfMode(env)}&s=${encodeURIComponent(order.payment_session_id)}`;
  return { orderId, url };
}

export type OrderStatus =
  | { status: 'paid'; providerPaymentId: string; amountPaise: number }
  | { status: 'pending' | 'failed' };

/** Asks Cashfree whether the order is paid. */
export async function getOrderStatus(env: Env, orderId: string): Promise<OrderStatus> {
  const order = await cf(env, `/orders/${encodeURIComponent(orderId)}`);
  if (order.order_status === 'PAID') {
    const pays: { cf_payment_id: string | number; payment_status: string; payment_amount: number }[] =
      await cf(env, `/orders/${encodeURIComponent(orderId)}/payments`);
    const ok = (Array.isArray(pays) ? pays : []).find((p) => p.payment_status === 'SUCCESS');
    if (ok) {
      return {
        status: 'paid',
        providerPaymentId: 'cf:' + ok.cf_payment_id,
        amountPaise: Math.round(Number(ok.payment_amount) * 100),
      };
    }
    return { status: 'pending' };
  }
  if (order.order_status === 'EXPIRED' || order.order_status === 'TERMINATED') return { status: 'failed' };
  return { status: 'pending' };
}

/** base64(HMAC-SHA256(key = secret, message)). */
export async function hmacBase64(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return bytesToB64(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message)));
}

/**
 * Checks a Cashfree webhook: x-webhook-signature must equal
 * base64(HMAC-SHA256(CASHFREE_SECRET_KEY, x-webhook-timestamp + rawBody)), compared in constant time.
 */
export async function verifyWebhookSignature(
  secret: string,
  timestamp: string,
  rawBody: string,
  signature: string,
): Promise<boolean> {
  if (!secret || !timestamp || !signature) return false;
  const expected = await hmacBase64(secret, timestamp + rawBody);
  return safeEqual(expected, signature);
}
