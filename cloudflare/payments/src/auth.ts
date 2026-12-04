// Checks the Firebase ID token the app sends as "Authorization: Bearer <idToken>".
// This is what firebase-admin's verifyIdToken() does, written out with WebCrypto:
//   - the token is a JWT signed with RS256 by one of Google's securetoken keys (JWKS below),
//   - iss = https://securetoken.google.com/<projectId>, aud = <projectId>,
//   - not expired, not issued in the future, and sub (the user's uid) is set.
import { b64urlToBytes, b64urlToText } from './b64';

export const JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

/** A little slack for phones whose clock is a bit off. */
const CLOCK_SKEW_SECONDS = 60;

// Google's public keys, cached for as long as Google's Cache-Control max-age says (they rotate).
let jwksCache: { keys: Map<string, CryptoKey>; expiresAt: number; loadedAt: number } | null = null;

/** For tests: forget cached keys. */
export function resetJwksCache() {
  jwksCache = null;
}

async function getKeys(): Promise<Map<string, CryptoKey>> {
  if (jwksCache && jwksCache.expiresAt > Date.now()) return jwksCache.keys;
  const res = await fetch(JWKS_URL);
  if (!res.ok) throw new Error(`Could not load Google's token keys (${res.status})`);
  const body = (await res.json()) as { keys?: (JsonWebKey & { kid?: string })[] };
  const keys = new Map<string, CryptoKey>();
  for (const jwk of body.keys ?? []) {
    if (!jwk.kid || jwk.kty !== 'RSA') continue;
    const key = await crypto.subtle.importKey(
      'jwk',
      { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true },
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    keys.set(jwk.kid, key);
  }
  const maxAge = Number(/max-age=(\d+)/.exec(res.headers.get('cache-control') ?? '')?.[1] ?? 3600);
  jwksCache = { keys, expiresAt: Date.now() + maxAge * 1000, loadedAt: Date.now() };
  return keys;
}

/** Why a token was refused (kept for logs and tests; the app only sees "please sign in again"). */
export class TokenError extends Error {}

/**
 * Returns the user's uid if the token is a valid Firebase ID token for this project.
 * Throws TokenError otherwise.
 */
export async function verifyIdToken(token: string, projectId: string, nowMs = Date.now()): Promise<string> {
  const parts = token.split('.');
  if (parts.length !== 3) throw new TokenError('not a JWT');
  let header: { alg?: string; kid?: string };
  let claims: { iss?: string; aud?: string; exp?: number; iat?: number; auth_time?: number; sub?: string };
  try {
    header = JSON.parse(b64urlToText(parts[0]));
    claims = JSON.parse(b64urlToText(parts[1]));
  } catch {
    throw new TokenError('unreadable JWT');
  }
  if (header.alg !== 'RS256') throw new TokenError('wrong alg');
  if (!header.kid) throw new TokenError('no kid');

  // Check the claims first: cheap, and no need to fetch keys for an obviously wrong token.
  const now = Math.floor(nowMs / 1000);
  if (claims.iss !== `https://securetoken.google.com/${projectId}`) throw new TokenError('wrong iss');
  if (claims.aud !== projectId) throw new TokenError('wrong aud');
  if (typeof claims.exp !== 'number' || claims.exp + CLOCK_SKEW_SECONDS < now) throw new TokenError('expired');
  if (typeof claims.iat !== 'number' || claims.iat - CLOCK_SKEW_SECONDS > now) throw new TokenError('issued in the future');
  if (typeof claims.auth_time === 'number' && claims.auth_time - CLOCK_SKEW_SECONDS > now) {
    throw new TokenError('auth_time in the future');
  }
  if (typeof claims.sub !== 'string' || !claims.sub || claims.sub.length > 128) throw new TokenError('no sub');

  let key = (await getKeys()).get(header.kid);
  if (!key && jwksCache && Date.now() - jwksCache.loadedAt > 60_000) {
    // Google may have just rotated its keys: reload (at most once a minute, so made-up key ids
    // can't make us hammer Google).
    jwksCache = null;
    key = (await getKeys()).get(header.kid);
  }
  if (!key) throw new TokenError('unknown kid');

  let sig: Uint8Array;
  try {
    sig = b64urlToBytes(parts[2]);
  } catch {
    throw new TokenError('bad signature encoding');
  }
  const ok = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    key,
    sig,
    new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
  );
  if (!ok) throw new TokenError('bad signature');
  return claims.sub;
}

/** Reads "Authorization: Bearer <token>". */
export function bearerToken(req: Request): string {
  return (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
}
