import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetJwksCache, verifyIdToken } from '../src/auth';
import { jwksFor, PROJECT, rsaKeyPair, signIdToken } from './helpers';

describe('Firebase ID token verification', () => {
  let good: CryptoKeyPair;
  let other: CryptoKeyPair;

  beforeAll(async () => {
    good = await rsaKeyPair();
    other = await rsaKeyPair();
  });

  beforeEach(async () => {
    resetJwksCache();
    const jwks = await jwksFor(good.publicKey);
    vi.stubGlobal('fetch', vi.fn(async () => Response.json(jwks, { headers: { 'Cache-Control': 'max-age=600' } })));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('accepts a good token and returns the uid', async () => {
    const token = await signIdToken(good.privateKey, { sub: 'abc123' });
    await expect(verifyIdToken(token, PROJECT)).resolves.toBe('abc123');
  });

  it('caches the keys', async () => {
    await verifyIdToken(await signIdToken(good.privateKey), PROJECT);
    await verifyIdToken(await signIdToken(good.privateKey), PROJECT);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('rejects the wrong audience', async () => {
    const token = await signIdToken(good.privateKey, { aud: 'some-other-project' });
    await expect(verifyIdToken(token, PROJECT)).rejects.toThrow('wrong aud');
  });

  it('rejects the wrong issuer', async () => {
    const token = await signIdToken(good.privateKey, { iss: 'https://securetoken.google.com/evil' });
    await expect(verifyIdToken(token, PROJECT)).rejects.toThrow('wrong iss');
  });

  it('rejects an expired token', async () => {
    const now = Math.floor(Date.now() / 1000);
    const token = await signIdToken(good.privateKey, { iat: now - 7200, exp: now - 3600 });
    await expect(verifyIdToken(token, PROJECT)).rejects.toThrow('expired');
  });

  it('rejects a token issued in the future', async () => {
    const now = Math.floor(Date.now() / 1000);
    const token = await signIdToken(good.privateKey, { iat: now + 3600, exp: now + 7200 });
    await expect(verifyIdToken(token, PROJECT)).rejects.toThrow('future');
  });

  it('rejects an empty sub', async () => {
    const token = await signIdToken(good.privateKey, { sub: '' });
    await expect(verifyIdToken(token, PROJECT)).rejects.toThrow('no sub');
  });

  it('rejects a bad signature (signed by another key)', async () => {
    const token = await signIdToken(other.privateKey);
    await expect(verifyIdToken(token, PROJECT)).rejects.toThrow('bad signature');
  });

  it('rejects a tampered payload', async () => {
    const token = await signIdToken(good.privateKey, { sub: 'alice' });
    const [h, , s] = token.split('.');
    const forged = btoa(JSON.stringify({
      iss: `https://securetoken.google.com/${PROJECT}`, aud: PROJECT, sub: 'mallory',
      iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 3600,
    })).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
    await expect(verifyIdToken(`${h}.${forged}.${s}`, PROJECT)).rejects.toThrow('bad signature');
  });

  it('rejects a non-RS256 token and garbage', async () => {
    const token = await signIdToken(good.privateKey);
    const noneHeader = btoa(JSON.stringify({ alg: 'none', kid: 'test-kid-1' })).replace(/=+$/, '');
    await expect(verifyIdToken(`${noneHeader}.${token.split('.')[1]}.`, PROJECT)).rejects.toThrow('wrong alg');
    await expect(verifyIdToken('not-a-token', PROJECT)).rejects.toThrow();
  });

  it('rejects an unknown key id', async () => {
    const token = await signIdToken(good.privateKey, {}, 'unknown-kid');
    await expect(verifyIdToken(token, PROJECT)).rejects.toThrow('unknown kid');
  });
});
