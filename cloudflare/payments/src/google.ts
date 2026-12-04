// Google OAuth access token for the Firebase service account, so the Worker can use Firestore's
// REST API with admin rights (security rules don't apply to it).
//   1. Sign a JWT with the service account's private key (RS256).
//   2. Swap it at https://oauth2.googleapis.com/token for an access token (valid 1 hour).
//   3. Keep the token in memory and reuse it until shortly before it expires.
import { b64ToBytes, bytesToB64url, textToB64url } from './b64';
import type { Env } from './env';

export const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/datastore';

let tokenCache: { token: string; expiresAt: number; email: string } | null = null;
let keyCache: { pem: string; key: CryptoKey } | null = null;

/** For tests: forget the cached token and key. */
export function resetGoogleCache() {
  tokenCache = null;
  keyCache = null;
}

/**
 * Turns the PEM text into a signing key. Secrets pasted from the JSON key file often contain
 * the two characters "\n" instead of real line breaks, so both are accepted.
 */
export async function importPrivateKey(pem: string): Promise<CryptoKey> {
  if (keyCache?.pem === pem) return keyCache.key;
  const body = pem
    .replace(/\\n/g, '\n')
    .replace(/-----(BEGIN|END) PRIVATE KEY-----/g, '')
    .replace(/\s+/g, '');
  if (!body) throw new Error('FIREBASE_PRIVATE_KEY is empty');
  const key = await crypto.subtle.importKey(
    'pkcs8',
    b64ToBytes(body),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  keyCache = { pem, key };
  return key;
}

/** Signs a JWT (RS256) with the given claims. */
export async function signJwt(claims: Record<string, unknown>, key: CryptoKey): Promise<string> {
  const head = textToB64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const body = textToB64url(JSON.stringify(claims));
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${head}.${body}`));
  return `${head}.${body}.${bytesToB64url(sig)}`;
}

/** A Firestore-capable access token for the service account (cached). */
export async function getAccessToken(env: Env): Promise<string> {
  if (tokenCache && tokenCache.email === env.FIREBASE_CLIENT_EMAIL && tokenCache.expiresAt > Date.now()) {
    return tokenCache.token;
  }
  if (!env.FIREBASE_CLIENT_EMAIL || !env.FIREBASE_PRIVATE_KEY) {
    throw new Error('FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY are not set');
  }
  const now = Math.floor(Date.now() / 1000);
  const assertion = await signJwt(
    { iss: env.FIREBASE_CLIENT_EMAIL, scope: SCOPE, aud: TOKEN_URL, iat: now, exp: now + 3600 },
    await importPrivateKey(env.FIREBASE_PRIVATE_KEY),
  );
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }).toString(),
  });
  const json = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error_description?: string };
  if (!res.ok || !json.access_token) {
    throw new Error(`Google token exchange failed (${res.status}): ${json.error_description ?? 'no details'}`);
  }
  // Renew a minute early so a request never starts with a token that's about to die.
  const lifetime = Math.max(60, (json.expires_in ?? 3600) - 60);
  tokenCache = { token: json.access_token, expiresAt: Date.now() + lifetime * 1000, email: env.FIREBASE_CLIENT_EMAIL };
  return json.access_token;
}
