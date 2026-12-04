// Test helpers: a fake fetch that stands in for Google (JWKS + OAuth), Firestore REST and Cashfree,
// so the tests never touch the network.
import { vi } from 'vitest';
import { bytesToB64, textToB64url, bytesToB64url } from '../src/b64';
import { JWKS_URL, resetJwksCache } from '../src/auth';
import type { Env } from '../src/env';
import { fromFields, toFields, type FsValue } from '../src/firestore';
import { resetGoogleCache, TOKEN_URL } from '../src/google';

export const PROJECT = 'fitbuddy-test';
export const KID = 'test-kid-1';

const RSA = { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' };

export async function rsaKeyPair(): Promise<CryptoKeyPair> {
  return (await crypto.subtle.generateKey(RSA, true, ['sign', 'verify'])) as CryptoKeyPair;
}

/** PKCS8 PEM with literal "\n" (two characters), the way it often ends up in a secret. */
export async function pemWithLiteralNewlines(key: CryptoKey): Promise<string> {
  const der = bytesToB64((await crypto.subtle.exportKey('pkcs8', key)) as ArrayBuffer);
  const lines = der.match(/.{1,64}/g)!.join('\\n');
  return `-----BEGIN PRIVATE KEY-----\\n${lines}\\n-----END PRIVATE KEY-----\\n`;
}

export async function jwksFor(publicKey: CryptoKey, kid = KID) {
  const jwk = (await crypto.subtle.exportKey('jwk', publicKey)) as JsonWebKey;
  return { keys: [{ kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', use: 'sig', kid }] };
}

/** Signs a Firebase-style ID token. `claims` override the good defaults. */
export async function signIdToken(
  privateKey: CryptoKey,
  claims: Record<string, unknown> = {},
  kid = KID,
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const head = textToB64url(JSON.stringify({ alg: 'RS256', kid, typ: 'JWT' }));
  const body = textToB64url(
    JSON.stringify({
      iss: `https://securetoken.google.com/${PROJECT}`,
      aud: PROJECT,
      auth_time: now - 10,
      iat: now - 10,
      exp: now + 3600,
      sub: 'user1',
      ...claims,
    }),
  );
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', privateKey, new TextEncoder().encode(`${head}.${body}`));
  return `${head}.${body}.${bytesToB64url(sig)}`;
}

// ---------- fake Firestore ----------

interface StoredDoc {
  fields: Record<string, FsValue>;
  updateTime: string;
}

/**
 * In-memory Firestore that speaks just enough REST: GET a document (optionally in a transaction),
 * :beginTransaction, :commit (with preconditions and updateMask) and :rollback. A commit fails with
 * ABORTED if a document read in its transaction changed meanwhile, like real optimistic checks.
 */
export class FakeFirestore {
  docs = new Map<string, StoredDoc>();
  commits = 0;
  /** Commits refused because a document changed meanwhile. */
  conflicts = 0;
  private clock = 0;
  private txReads = new Map<string, Map<string, string>>();
  private txCounter = 0;

  private nextTime() {
    this.clock++;
    return `2026-01-01T00:00:00.${String(this.clock).padStart(6, '0')}Z`;
  }

  set(path: string, data: Record<string, unknown>) {
    this.docs.set(path, { fields: toFields(data), updateTime: this.nextTime() });
  }

  get(path: string): Record<string, unknown> | undefined {
    const d = this.docs.get(path);
    return d ? fromFields(d.fields) : undefined;
  }

  async handle(url: URL, init: RequestInit | undefined): Promise<Response> {
    const root = `/v1/projects/${PROJECT}/databases/(default)/documents`;
    const p = decodeURIComponent(url.pathname);
    if (!p.startsWith(root)) return new Response('wrong project', { status: 404 });
    const rest = p.slice(root.length);
    const method = init?.method ?? 'GET';
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    // Let other requests run in between, so concurrent tests really interleave.
    await new Promise((r) => setTimeout(r, 0));

    if (method === 'GET') {
      const path = rest.replace(/^\//, '');
      const tx = url.searchParams.get('transaction');
      const doc = this.docs.get(path);
      if (tx) this.txReads.get(tx)?.set(path, doc?.updateTime ?? 'missing');
      if (!doc) return Response.json({ error: { code: 404, status: 'NOT_FOUND' } }, { status: 404 });
      return Response.json({ name: path, fields: doc.fields, updateTime: doc.updateTime });
    }
    if (rest === ':beginTransaction') {
      const tx = bytesToB64(new TextEncoder().encode(`tx${++this.txCounter}`));
      this.txReads.set(tx, new Map());
      return Response.json({ transaction: tx });
    }
    if (rest === ':rollback') {
      this.txReads.delete(body.transaction);
      return Response.json({});
    }
    if (rest === ':commit') {
      const fail = (status: string, code: number) => {
        if (status !== 'INVALID_ARGUMENT') this.conflicts++;
        return Response.json({ error: { code, status, message: status } }, { status: code });
      };
      if (body.transaction) {
        const reads = this.txReads.get(body.transaction);
        if (!reads) return fail('INVALID_ARGUMENT', 400);
        for (const [path, seen] of reads) {
          if ((this.docs.get(path)?.updateTime ?? 'missing') !== seen) return fail('ABORTED', 409);
        }
        this.txReads.delete(body.transaction);
      }
      const prefix = `projects/${PROJECT}/databases/(default)/documents/`;
      // Check every precondition first: a commit is all or nothing.
      for (const w of body.writes) {
        const path = String(w.update.name).slice(prefix.length);
        const cur = this.docs.get(path);
        if (w.currentDocument?.exists === false && cur) return fail('FAILED_PRECONDITION', 400);
        if (w.currentDocument?.updateTime && cur?.updateTime !== w.currentDocument.updateTime) {
          return fail('FAILED_PRECONDITION', 400);
        }
      }
      const time = this.nextTime();
      for (const w of body.writes) {
        const path = String(w.update.name).slice(prefix.length);
        const cur = this.docs.get(path);
        const fields = w.updateMask ? { ...(cur?.fields ?? {}), ...w.update.fields } : w.update.fields;
        this.docs.set(path, { fields, updateTime: time });
      }
      this.commits++;
      return Response.json({ commitTime: time });
    }
    return new Response('unexpected firestore call', { status: 500 });
  }
}

// ---------- the whole fake world ----------

export interface World {
  env: Env;
  fs: FakeFirestore;
  userKey: CryptoKey;
  /** Cashfree answers: set per test. */
  cashfree: {
    orders: Map<string, { order_status: string; amount: number }>;
    createdOrders: Record<string, unknown>[];
    failCreate: boolean;
  };
  calls: string[];
  tokenFor: (uid: string) => Promise<string>;
}

export async function setupWorld(): Promise<World> {
  resetJwksCache();
  resetGoogleCache();
  const user = await rsaKeyPair();
  const sa = await rsaKeyPair();
  const jwks = await jwksFor(user.publicKey);
  const fs = new FakeFirestore();
  const calls: string[] = [];
  const cashfree: World['cashfree'] = { orders: new Map(), createdOrders: [], failCreate: false };

  const env: Env = {
    CASHFREE_APP_ID: 'app',
    CASHFREE_SECRET_KEY: 'cf-secret-key-123',
    CASHFREE_ENV: 'sandbox',
    FIREBASE_PROJECT_ID: PROJECT,
    FIREBASE_CLIENT_EMAIL: 'worker@fitbuddy-test.iam.gserviceaccount.com',
    FIREBASE_PRIVATE_KEY: await pemWithLiteralNewlines(sa.privateKey),
    WORKER_URL: 'https://pay.example.workers.dev/',
  };

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    calls.push(`${init?.method ?? 'GET'} ${url.origin}${url.pathname}`);
    if (url.href === JWKS_URL) {
      return Response.json(jwks, { headers: { 'Cache-Control': 'public, max-age=3600' } });
    }
    if (url.href === TOKEN_URL) return Response.json({ access_token: 'ya29.test', expires_in: 3600 });
    if (url.hostname === 'firestore.googleapis.com') return fs.handle(url, init);
    if (url.hostname === 'sandbox.cashfree.com') {
      const p = url.pathname.replace(/^\/pg/, '');
      if (p === '/orders' && init?.method === 'POST') {
        if (cashfree.failCreate) return Response.json({ message: 'boom' }, { status: 500 });
        const body = JSON.parse(String(init.body));
        cashfree.createdOrders.push(body);
        cashfree.orders.set(body.order_id, { order_status: 'ACTIVE', amount: body.order_amount });
        return Response.json({ order_id: body.order_id, payment_session_id: 'session_abc+/=' });
      }
      const m = /^\/orders\/([^/]+)(\/payments)?$/.exec(p);
      if (m) {
        const o = cashfree.orders.get(decodeURIComponent(m[1]));
        if (!o) return Response.json({ message: 'order not found' }, { status: 404 });
        if (m[2]) {
          return Response.json(
            o.order_status === 'PAID' ? [{ cf_payment_id: 555, payment_status: 'SUCCESS', payment_amount: o.amount }] : [],
          );
        }
        return Response.json({ order_status: o.order_status });
      }
    }
    throw new Error(`unexpected fetch ${url.href}`);
  });
  vi.stubGlobal('fetch', fetchMock);

  return {
    env, fs, userKey: user.privateKey, cashfree, calls,
    tokenFor: (uid) => signIdToken(user.privateKey, { sub: uid }),
  };
}

/** A minimal ExecutionContext that collects waitUntil promises. */
export function makeCtx() {
  const pending: Promise<unknown>[] = [];
  const ctx = {
    waitUntil: (p: Promise<unknown>) => void pending.push(p),
    passThroughOnException: () => undefined,
    props: {},
  } as unknown as ExecutionContext;
  return { ctx, settle: () => Promise.all(pending) };
}

export function post(path: string, body: unknown, token?: string): Request {
  return new Request(`https://pay.example.workers.dev${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
}
