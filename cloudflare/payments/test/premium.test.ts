import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../src/index';
import { newExpiry, normalizeCode } from '../src/premium';
import { makeCtx, post, setupWorld, type World } from './helpers';

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-12-04T00:00:00.000Z');

describe('expiry maths', () => {
  it('fresh: now + days', () => {
    expect(newExpiry(null, 30, NOW)).toEqual(new Date(NOW.getTime() + 30 * DAY));
  });

  it('lapsed Pro starts again from now', () => {
    const past = new Date(NOW.getTime() - 5 * DAY);
    expect(newExpiry({ premium: true, expiresAt: past }, 30, NOW)).toEqual(new Date(NOW.getTime() + 30 * DAY));
  });

  it('extends from a future expiry', () => {
    const future = new Date(NOW.getTime() + 10 * DAY);
    expect(newExpiry({ premium: true, expiresAt: future }, 365, NOW)).toEqual(new Date(future.getTime() + 365 * DAY));
  });

  it('lifetime stays lifetime', () => {
    expect(newExpiry({ premium: true, expiresAt: null }, 30, NOW)).toBeNull();
  });

  it('a lifetime grant makes it lifetime', () => {
    expect(newExpiry({ premium: true, expiresAt: new Date(NOW.getTime() + DAY) }, null, NOW)).toBeNull();
  });

  it('premium:false with a null expiry is not lifetime', () => {
    expect(newExpiry({ premium: false, expiresAt: null }, 30, NOW)).toEqual(new Date(NOW.getTime() + 30 * DAY));
  });
});

describe('code normalisation', () => {
  it('uppercases and strips spaces', () => {
    expect(normalizeCode('  fit 2026 ')).toBe('FIT2026');
    expect(normalizeCode('Fit\tBuddy\n-pro')).toBe('FITBUDDY-PRO');
  });
});

describe('POST /redeem', () => {
  let w: World;
  beforeEach(async () => {
    w = await setupWorld();
  });
  afterEach(() => vi.unstubAllGlobals());

  const redeem = async (code: string, uid = 'user1') => {
    const { ctx } = makeCtx();
    const res = await worker.fetch(post('/redeem', { code }, await w.tokenFor(uid)), w.env, ctx);
    return { status: res.status, body: (await res.json()) as any };
  };

  it('grants days, counts the use and records the redemption', async () => {
    w.fs.set('premium_codes/WELCOME', { days: 7, maxUses: 10, uses: 0, active: true, expiresAt: null });
    const r = await redeem(' welcome ');
    expect(r.status).toBe(200);
    expect(r.body.entitlement.premium).toBe(true);
    expect(r.body.entitlement.source).toBe('code');
    const exp = new Date(r.body.entitlement.expiresAt).getTime();
    expect(Math.abs(exp - (Date.now() + 7 * DAY))).toBeLessThan(5000);
    expect(w.fs.get('premium_codes/WELCOME')!.uses).toBe(1);
    expect(w.fs.get('premium_codes/WELCOME')!.maxUses).toBe(10); // other fields kept
    expect(w.fs.get('code_redemptions/WELCOME_user1')).toBeTruthy();
    expect(w.fs.get('entitlements/user1')!.premium).toBe(true);
  });

  it('gives lifetime for a days:null code', async () => {
    w.fs.set('premium_codes/FOREVER', { days: null, maxUses: 1, uses: 0, active: true, expiresAt: null });
    const r = await redeem('forever');
    expect(r.body.entitlement).toMatchObject({ premium: true, expiresAt: null });
  });

  it('refuses a wrong or inactive code', async () => {
    w.fs.set('premium_codes/OFF', { days: 7, maxUses: 10, uses: 0, active: false, expiresAt: null });
    expect((await redeem('NOPE')).status).toBe(404);
    expect((await redeem('off')).status).toBe(404);
    expect((await redeem('a/b')).body.error).toMatch(/isn't valid/);
  });

  it('refuses a second use by the same person', async () => {
    w.fs.set('premium_codes/ONCE', { days: 7, maxUses: 10, uses: 0, active: true, expiresAt: null });
    expect((await redeem('ONCE')).status).toBe(200);
    const again = await redeem('ONCE');
    expect(again.status).toBe(409);
    expect(again.body.error).toMatch(/already used/);
    expect(w.fs.get('premium_codes/ONCE')!.uses).toBe(1);
  });

  it('refuses a used-up code', async () => {
    w.fs.set('premium_codes/FULL', { days: 7, maxUses: 2, uses: 2, active: true, expiresAt: null });
    const r = await redeem('FULL');
    expect(r.status).toBe(410);
    expect(r.body.error).toMatch(/used up/);
  });

  it('refuses an expired code', async () => {
    w.fs.set('premium_codes/OLD', { days: 7, maxUses: 9, uses: 0, active: true, expiresAt: new Date(Date.now() - DAY) });
    const r = await redeem('OLD');
    expect(r.status).toBe(410);
    expect(r.body.error).toMatch(/expired/);
  });

  it('lets only maxUses people in when they redeem at the same time', async () => {
    w.fs.set('premium_codes/RACE', { days: 7, maxUses: 1, uses: 0, active: true, expiresAt: null });
    const results = await Promise.all([redeem('RACE', 'a'), redeem('RACE', 'b')]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 410]);
    expect(w.fs.get('premium_codes/RACE')!.uses).toBe(1);
  });

  it('needs a signed-in user', async () => {
    const { ctx } = makeCtx();
    const res = await worker.fetch(post('/redeem', { code: 'X' }), w.env, ctx);
    expect(res.status).toBe(401);
  });
});
