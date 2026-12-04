import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../src/index';
import { makeCtx, post, setupWorld, type World } from './helpers';

const DAY = 24 * 60 * 60 * 1000;

describe('payments endpoints', () => {
  let w: World;
  beforeEach(async () => {
    w = await setupWorld();
    w.fs.set('store_prices/pro_month', { title: 'FitBuddy Pro (1 month)', amountPaise: 9900, premiumDays: 30, active: true });
    w.fs.set('store_prices/pro_year', { title: 'FitBuddy Pro (1 year)', amountPaise: 79900, premiumDays: 365, active: true });
    w.fs.set('store_prices/old_plan', { title: 'Old', amountPaise: 100, premiumDays: 7, active: false });
  });
  afterEach(() => vi.unstubAllGlobals());

  const call = async (path: string, body: unknown, uid: string | null = 'user1') => {
    const { ctx } = makeCtx();
    const res = await worker.fetch(post(path, body, uid ? await w.tokenFor(uid) : undefined), w.env, ctx);
    return { status: res.status, body: (await res.json()) as any };
  };

  describe('POST /create', () => {
    it('creates a pending payment and a Cashfree order at the Firestore price', async () => {
      const r = await call('/create', { item: 'pro_month', amountPaise: 1 });
      expect(r.status).toBe(200);
      expect(r.body.payment_id).toMatch(/^[A-Za-z0-9]{20}$/);
      expect(r.body.url).toBe('https://pay.example.workers.dev/pay?m=sandbox&s=session_abc%2B%2F%3D');

      const pay = w.fs.get(`payments/${r.body.payment_id}`)!;
      expect(pay).toMatchObject({
        uid: 'user1', item: 'pro_month', amountPaise: 9900, status: 'pending',
        orderId: `cfo_${r.body.payment_id}`, providerPaymentId: null, paidAt: null,
      });
      expect(pay.createdAt).toBeInstanceOf(Date);

      const order = w.cashfree.createdOrders[0] as any;
      expect(order.order_id).toBe(`cfo_${r.body.payment_id}`);
      expect(order.order_amount).toBe(99);
      expect(order.customer_details).toMatchObject({ customer_id: 'user1', customer_phone: '9999999999' });
      expect(order.order_meta).toEqual({
        return_url: 'https://pay.example.workers.dev/pay?done=1',
        notify_url: 'https://pay.example.workers.dev/cashfree-webhook',
      });
    });

    it('rejects an unknown item', async () => {
      const r = await call('/create', { item: 'pro_forever' });
      expect(r.status).toBe(404);
      expect(r.body.error).toMatch(/isn't for sale/);
      expect(w.cashfree.createdOrders).toHaveLength(0);
    });

    it('rejects an inactive item', async () => {
      const r = await call('/create', { item: 'old_plan' });
      expect(r.status).toBe(404);
      expect(w.cashfree.createdOrders).toHaveLength(0);
    });

    it('rejects a missing or odd item and a non-JSON body', async () => {
      expect((await call('/create', {})).status).toBe(404);
      expect((await call('/create', { item: '../x' })).status).toBe(404);
      const { ctx } = makeCtx();
      const res = await worker.fetch(
        new Request('https://pay.example.workers.dev/create', {
          method: 'POST', headers: { Authorization: `Bearer ${await w.tokenFor('user1')}` }, body: 'oops',
        }),
        w.env, ctx,
      );
      expect(res.status).toBe(400);
      expect(((await res.json()) as any).error).toMatch(/JSON/);
    });

    it('needs a sign-in', async () => {
      const r = await call('/create', { item: 'pro_month' }, null);
      expect(r.status).toBe(401);
      expect(r.body.error).toMatch(/sign in/);
    });

    it('marks the payment failed and says so when Cashfree fails', async () => {
      w.cashfree.failCreate = true;
      const r = await call('/create', { item: 'pro_month' });
      expect(r.status).toBe(502);
      expect(r.body.error).toMatch(/couldn't start the payment/);
      const [path] = [...w.fs.docs.keys()].filter((k) => k.startsWith('payments/'));
      expect(w.fs.get(path)!.status).toBe('failed');
    });
  });

  describe('POST /check', () => {
    it("refuses another user's payment", async () => {
      const created = await call('/create', { item: 'pro_month' }, 'alice');
      w.cashfree.orders.get(`cfo_${created.body.payment_id}`)!.order_status = 'PAID';
      const r = await call('/check', { payment_id: created.body.payment_id }, 'mallory');
      expect(r.status).toBe(404);
      expect(r.body.error).toBe('Payment not found.');
      expect(w.fs.get('entitlements/mallory')).toBeUndefined();
      expect(w.fs.get('entitlements/alice')).toBeUndefined();
    });

    it('reports pending while Cashfree has no payment', async () => {
      const created = await call('/create', { item: 'pro_month' });
      const r = await call('/check', { payment_id: created.body.payment_id });
      expect(r.body).toEqual({ status: 'pending' });
    });

    it('reports failed when the order expired', async () => {
      const created = await call('/create', { item: 'pro_month' });
      w.cashfree.orders.get(`cfo_${created.body.payment_id}`)!.order_status = 'EXPIRED';
      const r = await call('/check', { payment_id: created.body.payment_id });
      expect(r.body).toEqual({ status: 'failed' });
      expect(w.fs.get(`payments/${created.body.payment_id}`)!.status).toBe('failed');
    });

    it('grants a paid order exactly once when checked twice', async () => {
      const created = await call('/create', { item: 'pro_month' });
      const id = created.body.payment_id;
      w.cashfree.orders.get(`cfo_${id}`)!.order_status = 'PAID';

      const first = await call('/check', { payment_id: id });
      expect(first.body.status).toBe('paid');
      expect(first.body.entitlement).toMatchObject({ premium: true, source: 'purchase', item: 'pro_month' });
      const exp1 = first.body.entitlement.expiresAt;
      expect(Math.abs(new Date(exp1).getTime() - (Date.now() + 30 * DAY))).toBeLessThan(5000);

      const second = await call('/check', { payment_id: id });
      expect(second.body.status).toBe('paid');
      expect(second.body.entitlement.expiresAt).toBe(exp1); // not 60 days
      expect(w.fs.get(`payments/${id}`)).toMatchObject({ status: 'paid', providerPaymentId: 'cf:555' });
      expect(w.fs.get(`payments/${id}`)!.paidAt).toBeInstanceOf(Date);
    });

    it('grants exactly once when two checks run at the same moment', async () => {
      const created = await call('/create', { item: 'pro_year' });
      const id = created.body.payment_id;
      w.cashfree.orders.get(`cfo_${id}`)!.order_status = 'PAID';
      const commitsBefore = w.fs.commits;

      const [a, b] = await Promise.all([call('/check', { payment_id: id }), call('/check', { payment_id: id })]);
      expect(a.body.status).toBe('paid');
      expect(b.body.status).toBe('paid');
      expect(w.fs.commits - commitsBefore).toBe(1);
      expect(w.fs.conflicts).toBeGreaterThan(0); // the two really clashed, and one backed off
      const exp = (w.fs.get('entitlements/user1')!.expiresAt as Date).getTime();
      expect(Math.abs(exp - (Date.now() + 365 * DAY))).toBeLessThan(5000);
    });

    it('extends an active subscription instead of resetting it', async () => {
      const future = new Date(Date.now() + 10 * DAY);
      w.fs.set('entitlements/user1', { premium: true, expiresAt: future, source: 'code', item: 'X', updatedAt: new Date() });
      const created = await call('/create', { item: 'pro_month' });
      w.cashfree.orders.get(`cfo_${created.body.payment_id}`)!.order_status = 'PAID';
      const r = await call('/check', { payment_id: created.body.payment_id });
      expect(new Date(r.body.entitlement.expiresAt).getTime()).toBe(future.getTime() + 30 * DAY);
    });
  });

  describe('router', () => {
    it('handles OPTIONS, wrong methods and unknown paths', async () => {
      const { ctx } = makeCtx();
      const opt = await worker.fetch(new Request('https://x/create', { method: 'OPTIONS' }), w.env, ctx);
      expect(opt.status).toBe(204);
      const get = await worker.fetch(new Request('https://x/create'), w.env, ctx);
      expect(get.status).toBe(405);
      const nope = await worker.fetch(new Request('https://x/nope', { method: 'POST' }), w.env, ctx);
      expect(nope.status).toBe(404);
    });
  });

  describe('GET /pay', () => {
    const get = async (qs: string) => {
      const { ctx } = makeCtx();
      return worker.fetch(new Request(`https://pay.example.workers.dev/pay${qs}`), w.env, ctx);
    };

    it('serves the checkout page with the session id escaped', async () => {
      const res = await get('?m=sandbox&s=' + encodeURIComponent('sess"><script>alert(1)</script>'));
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toMatch(/text\/html/);
      const page = await res.text();
      expect(page).toContain('https://sdk.cashfree.com/js/v3/cashfree.js');
      expect(page).toContain("redirectTarget: '_self'");
      expect(page).toContain('data-session="sess&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;"');
      expect(page).not.toContain('<script>alert(1)');
    });

    it('refuses an unknown mode', async () => {
      const res = await get('?m=<b>&s=abc');
      expect(res.status).toBe(400);
      expect(await res.text()).not.toContain('<b>');
    });

    it('serves the done page with the app link', async () => {
      const res = await get('?done=1');
      const page = await res.text();
      expect(page).toContain('Payment received');
      expect(page).toContain('href="fitbuddy://premium?check=1"');
    });
  });
});
