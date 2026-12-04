// FitBuddy Pro payments and bonus codes (Cloudflare Worker). FitBuddy runs on Firebase's free plan
// (no Cloud Functions), so this Worker is the only server code. It talks to Firebase and Cashfree
// over plain HTTPS with WebCrypto: no SDKs.
//
// Endpoints (POST ones need "Authorization: Bearer <Firebase ID token>" and a JSON body; failures
// come back as { error: "<message you can show the user>" }):
//   POST /create            { item }        -> { payment_id, url }   open `url` in the browser
//   POST /check             { payment_id }  -> { status: 'paid'|'pending'|'failed', entitlement? }
//   POST /redeem            { code }        -> { entitlement }
//   GET  /pay?m=&s=                          Cashfree checkout page (url from /create)
//   GET  /pay?done=1                         "go back to FitBuddy" page Cashfree returns to
//   POST /cashfree-webhook                   Cashfree's server calls this when a payment succeeds
//
// Prices come only from Firestore store_prices; whether an order is paid comes only from Cashfree's
// API. Granting Pro is one Firestore transaction, so the webhook and /check can't grant twice.
// Secrets and deploy steps: README.md.
import { bearerToken, TokenError, verifyIdToken } from './auth';
import { CFO_PREFIX, createOrder, getOrderStatus, verifyWebhookSignature } from './cashfree';
import type { Env } from './env';
import { projectId } from './env';
import { commit, getDoc } from './firestore';
import { errorJson, json, readJson, UserError } from './http';
import { checkoutPage, donePage } from './pages';
import { entitlementOut, grantPayment, redeemCode } from './premium';

export type { Env } from './env';

const ITEM_RE = /^[a-z0-9_]{1,40}$/;
const PAYMENT_ID_RE = /^[A-Za-z0-9]{10,40}$/;

/** A random 20-character id, like Firestore's own auto ids. */
export function randomId(length = 20): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  while (out.length < length) {
    for (const b of crypto.getRandomValues(new Uint8Array(length * 2))) {
      // 248 = 4 * 62: skip higher bytes so every character is equally likely.
      if (b < 248 && out.length < length) out += chars[b % 62];
    }
  }
  return out;
}

/** The signed-in user's uid, or a 401 "please sign in again". */
async function requireUser(req: Request, env: Env): Promise<string> {
  const token = bearerToken(req);
  if (!token) throw new UserError('Please sign in to FitBuddy first.', 401);
  try {
    return await verifyIdToken(token, projectId(env));
  } catch (e) {
    if (e instanceof TokenError) throw new UserError('Your sign-in has expired. Please sign in again.', 401);
    throw e;
  }
}

// ---------- POST /create ----------

export async function handleCreate(req: Request, env: Env): Promise<Response> {
  const uid = await requireUser(req, env);
  const body = await readJson(req);
  const item = typeof body.item === 'string' ? body.item : '';
  if (!ITEM_RE.test(item)) throw new UserError("This plan isn't for sale right now.", 404);

  const price = await getDoc(env, `store_prices/${item}`);
  if (!price || price.data.active !== true) throw new UserError("This plan isn't for sale right now.", 404);
  const amountPaise = price.data.amountPaise;
  if (typeof amountPaise !== 'number' || !Number.isInteger(amountPaise) || amountPaise < 100) {
    throw new Error(`store_prices/${item}.amountPaise must be a whole number of paise, at least 100`);
  }
  const title = typeof price.data.title === 'string' && price.data.title ? price.data.title : 'FitBuddy Pro';

  // 1. Remember the payment as pending (so /check and the webhook can find it).
  const paymentId = randomId();
  const orderId = CFO_PREFIX + paymentId;
  await commit(env, [
    {
      path: `payments/${paymentId}`,
      data: {
        uid, item, amountPaise, status: 'pending', orderId,
        providerPaymentId: null, createdAt: new Date(), paidAt: null,
      },
      precondition: { exists: false },
    },
  ]);

  // 2. Ask Cashfree for an order and a checkout session.
  try {
    const order = await createOrder(env, { paymentId, amountPaise, title, uid, item });
    return json({ payment_id: paymentId, url: order.url });
  } catch (e) {
    console.error('Cashfree order failed', paymentId, e);
    await commit(env, [
      { path: `payments/${paymentId}`, data: { status: 'failed' }, fields: ['status'] },
    ]).catch(() => undefined);
    throw new UserError("We couldn't start the payment. Please try again in a minute.", 502);
  }
}

// ---------- POST /check ----------

export async function handleCheck(req: Request, env: Env): Promise<Response> {
  const uid = await requireUser(req, env);
  const body = await readJson(req);
  const paymentId = typeof body.payment_id === 'string' ? body.payment_id : '';
  if (!PAYMENT_ID_RE.test(paymentId)) throw new UserError('Payment not found.', 404);

  const pay = await getDoc(env, `payments/${paymentId}`);
  // Someone else's payment looks exactly like a missing one.
  if (!pay || pay.data.uid !== uid) throw new UserError('Payment not found.', 404);

  if (pay.data.status === 'paid') {
    const ent = await getDoc(env, `entitlements/${uid}`);
    return json({ status: 'paid', entitlement: entitlementOut(ent?.data) });
  }

  // Never trust the app: ask Cashfree.
  const s = await getOrderStatus(env, String(pay.data.orderId));
  if (s.status === 'paid') {
    const { entitlement } = await grantPayment(env, paymentId, s);
    return json({ status: 'paid', entitlement });
  }
  if (s.status === 'failed') {
    if (pay.data.status !== 'failed') {
      // Only if nobody marked it paid meanwhile (updateTime precondition).
      await commit(env, [
        {
          path: `payments/${paymentId}`,
          data: { status: 'failed' },
          fields: ['status'],
          precondition: { updateTime: pay.updateTime },
        },
      ]).catch((e) => console.error('could not mark failed', paymentId, e));
    }
    return json({ status: 'failed' });
  }
  return json({ status: 'pending' });
}

// ---------- POST /redeem ----------

export async function handleRedeem(req: Request, env: Env): Promise<Response> {
  const uid = await requireUser(req, env);
  const body = await readJson(req);
  if (typeof body.code !== 'string' || !body.code.trim()) throw new UserError('Please type a code.', 400);
  const entitlement = await redeemCode(env, uid, body.code);
  return json({ entitlement });
}

// ---------- POST /cashfree-webhook ----------

/** Re-checks an order with Cashfree and grants Pro if it's paid. Used by the webhook. */
export async function processOrder(env: Env, orderId: string): Promise<void> {
  const paymentId = orderId.slice(CFO_PREFIX.length);
  if (!PAYMENT_ID_RE.test(paymentId)) return;
  const pay = await getDoc(env, `payments/${paymentId}`);
  if (!pay || pay.data.status === 'paid') return; // not ours, or already done
  const s = await getOrderStatus(env, orderId);
  if (s.status === 'paid') await grantPayment(env, paymentId, s);
}

export async function handleWebhook(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  // Fail closed: without a secret anyone could sign a fake event.
  if ((env.CASHFREE_SECRET_KEY ?? '').length < 8) {
    console.error('CASHFREE_SECRET_KEY is not set');
    return new Response('webhook not configured', { status: 500 });
  }
  const raw = await req.text();
  const ok = await verifyWebhookSignature(
    env.CASHFREE_SECRET_KEY,
    req.headers.get('x-webhook-timestamp') ?? '',
    raw,
    req.headers.get('x-webhook-signature') ?? '',
  );
  if (!ok) return new Response('bad signature', { status: 401 });

  let orderId: unknown;
  try {
    orderId = (JSON.parse(raw) as { data?: { order?: { order_id?: unknown } } })?.data?.order?.order_id;
  } catch {
    console.error('Cashfree webhook body is not JSON:', raw.slice(0, 200));
  }
  if (typeof orderId !== 'string' || !orderId.startsWith(CFO_PREFIX)) return new Response('ignored');

  // Answer Cashfree right away; the work carries on in the background. We don't trust the event
  // body: processOrder asks Cashfree's API. If this fails, the app's /check still grants.
  ctx.waitUntil(processOrder(env, orderId).catch((e) => console.error('webhook processing failed', orderId, e)));
  return new Response('ok');
}

// ---------- router ----------

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    // No CORS needed (the app isn't a browser), but answer pre-flights harmlessly.
    if (req.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: { Allow: 'GET, POST, OPTIONS' } });
    }

    try {
      if (path === '/pay' && (req.method === 'GET' || req.method === 'HEAD')) {
        if (url.searchParams.get('done') === '1') return donePage();
        return checkoutPage(url.searchParams.get('m') ?? '', url.searchParams.get('s') ?? '');
      }

      const routes: Record<string, (r: Request, e: Env, c: ExecutionContext) => Promise<Response>> = {
        '/create': handleCreate,
        '/check': handleCheck,
        '/redeem': handleRedeem,
        '/cashfree-webhook': handleWebhook,
      };
      const handler = routes[path];
      if (!handler) return errorJson('Unknown address.', 404);
      if (req.method !== 'POST') return errorJson('Use POST for this address.', 405);
      return await handler(req, env, ctx);
    } catch (e) {
      if (e instanceof UserError) return errorJson(e.message, e.status);
      console.error(e); // details stay in the Worker logs, not in the app
      return errorJson('Something went wrong on our side. Please try again in a minute.', 500);
    }
  },
} satisfies ExportedHandler<Env>;
