import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hmacBase64, verifyWebhookSignature } from '../src/cashfree';
import worker from '../src/index';
import { makeCtx, setupWorld, type World } from './helpers';

const SECRET = 'cf-secret-key-123';

describe('Cashfree webhook signature', () => {
  it('accepts a good signature', async () => {
    const body = '{"type":"PAYMENT_SUCCESS_WEBHOOK"}';
    const sig = await hmacBase64(SECRET, '1700000000' + body);
    await expect(verifyWebhookSignature(SECRET, '1700000000', body, sig)).resolves.toBe(true);
  });

  it('rejects a bad signature, a changed body or timestamp, and missing parts', async () => {
    const body = '{"a":1}';
    const sig = await hmacBase64(SECRET, '1700000000' + body);
    await expect(verifyWebhookSignature(SECRET, '1700000000', body, 'AAAA' + sig.slice(4))).resolves.toBe(false);
    await expect(verifyWebhookSignature(SECRET, '1700000000', '{"a":2}', sig)).resolves.toBe(false);
    await expect(verifyWebhookSignature(SECRET, '1700000001', body, sig)).resolves.toBe(false);
    await expect(verifyWebhookSignature('other-secret', '1700000000', body, sig)).resolves.toBe(false);
    await expect(verifyWebhookSignature(SECRET, '', body, sig)).resolves.toBe(false);
    await expect(verifyWebhookSignature(SECRET, '1700000000', body, '')).resolves.toBe(false);
  });
});

describe('POST /cashfree-webhook', () => {
  let w: World;
  beforeEach(async () => {
    w = await setupWorld();
  });
  afterEach(() => vi.unstubAllGlobals());

  const send = async (body: string, sig?: string) => {
    const ts = '1700000000';
    const { ctx, settle } = makeCtx();
    const res = await worker.fetch(
      new Request('https://pay.example.workers.dev/cashfree-webhook', {
        method: 'POST',
        headers: {
          'x-webhook-timestamp': ts,
          'x-webhook-signature': sig ?? (await hmacBase64(SECRET, ts + body)),
        },
        body,
      }),
      w.env,
      ctx,
    );
    await settle();
    return res;
  };

  it('rejects a bad signature with 401 and does nothing', async () => {
    const res = await send('{"data":{"order":{"order_id":"cfo_x"}}}', 'bm9wZQ==');
    expect(res.status).toBe(401);
    expect(w.calls.some((c) => c.includes('cashfree'))).toBe(false);
  });

  it('re-checks with Cashfree and grants when paid (ignoring what the body says)', async () => {
    const pid = 'PAYMENTID00000000001';
    w.fs.set('store_prices/pro_month', { title: 'Pro month', amountPaise: 9900, premiumDays: 30, active: true });
    w.fs.set(`payments/${pid}`, {
      uid: 'user1', item: 'pro_month', amountPaise: 9900, status: 'pending', orderId: `cfo_${pid}`,
      providerPaymentId: null, createdAt: new Date(), paidAt: null,
    });
    // Body claims success but Cashfree says the order is still active: no grant.
    w.cashfree.orders.set(`cfo_${pid}`, { order_status: 'ACTIVE', amount: 99 });
    const body = JSON.stringify({ type: 'PAYMENT_SUCCESS_WEBHOOK', data: { order: { order_id: `cfo_${pid}` }, payment: { payment_status: 'SUCCESS' } } });
    expect((await send(body)).status).toBe(200);
    expect(w.fs.get(`payments/${pid}`)!.status).toBe('pending');
    expect(w.fs.get('entitlements/user1')).toBeUndefined();

    // Now Cashfree says PAID: granted.
    w.cashfree.orders.set(`cfo_${pid}`, { order_status: 'PAID', amount: 99 });
    expect((await send(body)).status).toBe(200);
    expect(w.fs.get(`payments/${pid}`)!.status).toBe('paid');
    expect(w.fs.get(`payments/${pid}`)!.providerPaymentId).toBe('cf:555');
    expect(w.fs.get('entitlements/user1')!.premium).toBe(true);
  });

  it('answers 200 for valid events it does not care about', async () => {
    expect((await send('{"type":"TEST"}')).status).toBe(200);
    expect((await send('not json')).status).toBe(200);
    expect((await send('{"data":{"order":{"order_id":"cfo_UNKNOWNPAYMENT0001"}}}')).status).toBe(200);
  });
});
