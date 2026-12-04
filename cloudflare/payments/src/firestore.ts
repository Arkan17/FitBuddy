// Firestore over its REST API (no SDK): read documents, and change several documents together in
// one transaction. Docs: https://firebase.google.com/docs/firestore/reference/rest
//
// Firestore REST doesn't use plain JSON: every value is wrapped, e.g. 5 -> { integerValue: "5" }.
// toValue / fromValue convert between the two.
//
// The Worker uses a service account, so security rules don't apply here: the Worker itself must
// check who may do what.
import type { Env } from './env';
import { projectId } from './env';
import { getAccessToken } from './google';

// ---------- value conversion ----------

/** A Firestore Value as the REST API sends and receives it. */
export type FsValue =
  | { nullValue: null }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { timestampValue: string }
  | { stringValue: string }
  | { arrayValue: { values?: FsValue[] } }
  | { mapValue: { fields?: Record<string, FsValue> } };

/** Plain JS value -> Firestore Value. Dates become timestamps; undefined fields are dropped. */
export function toValue(v: unknown): FsValue {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') {
    return Number.isSafeInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  }
  if (typeof v === 'string') return { stringValue: v };
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(toValue) } };
  if (typeof v === 'object') return { mapValue: { fields: toFields(v as Record<string, unknown>) } };
  throw new Error(`Can't store a ${typeof v} in Firestore`);
}

/** Firestore Value -> plain JS value. Timestamps become Dates. */
export function fromValue(v: FsValue): unknown {
  if ('nullValue' in v) return null;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('stringValue' in v) return v.stringValue;
  // Firestore sends microseconds (…:00.123456Z); Date only understands milliseconds.
  if ('timestampValue' in v) return new Date(v.timestampValue.replace(/(\.\d{3})\d+/, '$1'));
  if ('arrayValue' in v) return (v.arrayValue.values ?? []).map(fromValue);
  if ('mapValue' in v) return fromFields(v.mapValue.fields ?? {});
  return null; // types we don't use (bytes, references, geo points)
}

export function toFields(obj: Record<string, unknown>): Record<string, FsValue> {
  const out: Record<string, FsValue> = {};
  for (const [k, val] of Object.entries(obj)) if (val !== undefined) out[k] = toValue(val);
  return out;
}

export function fromFields(fields: Record<string, FsValue>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, val] of Object.entries(fields)) out[k] = fromValue(val);
  return out;
}

// ---------- REST calls ----------

/** A document as read: its data, and the time it last changed (used to detect clashes). */
export interface Doc {
  data: Record<string, unknown>;
  updateTime: string;
}

/** Firestore said "someone else changed this meanwhile": the transaction should be tried again. */
export class ContentionError extends Error {}

/** "only if the document doesn't exist yet" or "only if it hasn't changed since I read it". */
export type Precondition = { exists: false } | { updateTime: string };

/** One change inside a commit. `fields` limits the write to those fields (others are kept). */
export interface Write {
  path: string;
  data: Record<string, unknown>;
  fields?: string[];
  precondition?: Precondition;
}

const docsRoot = (env: Env) => `projects/${projectId(env)}/databases/(default)/documents`;
const apiBase = (env: Env) => `https://firestore.googleapis.com/v1/${docsRoot(env)}`;

/** Document paths come from our own code (validated ids), but encode each part anyway. */
const encodePath = (path: string) => path.split('/').map(encodeURIComponent).join('/');

async function call(env: Env, url: string, init: RequestInit = {}): Promise<Response> {
  const token = await getAccessToken(env);
  return fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  });
}

async function failure(res: Response, what: string): Promise<Error> {
  const body = (await res.json().catch(() => ({}))) as { error?: { status?: string; message?: string } };
  const status = body.error?.status ?? '';
  // ABORTED = lock clash, FAILED_PRECONDITION / ALREADY_EXISTS = a document changed after we read it.
  if (status === 'ABORTED' || status === 'FAILED_PRECONDITION' || status === 'ALREADY_EXISTS') {
    return new ContentionError(`${what}: ${status}`);
  }
  return new Error(`Firestore ${what} failed (${res.status} ${status}): ${body.error?.message ?? ''}`);
}

/** Reads one document (inside a transaction if `tx` is given). Missing -> null. */
export async function getDoc(env: Env, path: string, tx?: string): Promise<Doc | null> {
  const q = tx ? `?transaction=${encodeURIComponent(tx)}` : '';
  const res = await call(env, `${apiBase(env)}/${encodePath(path)}${q}`);
  if (res.status === 404) return null;
  if (!res.ok) throw await failure(res, `read ${path}`);
  const doc = (await res.json()) as { fields?: Record<string, FsValue>; updateTime: string };
  return { data: fromFields(doc.fields ?? {}), updateTime: doc.updateTime };
}

export async function beginTransaction(env: Env): Promise<string> {
  const res = await call(env, `${apiBase(env)}:beginTransaction`, {
    method: 'POST',
    body: JSON.stringify({ options: { readWrite: {} } }),
  });
  if (!res.ok) throw await failure(res, 'beginTransaction');
  return ((await res.json()) as { transaction: string }).transaction;
}

/** Applies all writes at once (all or nothing). Without `tx` it's a plain atomic batch. */
export async function commit(env: Env, writes: Write[], tx?: string): Promise<void> {
  const body = {
    transaction: tx,
    writes: writes.map((w) => ({
      update: { name: `${docsRoot(env)}/${w.path}`, fields: toFields(w.data) },
      updateMask: w.fields ? { fieldPaths: w.fields } : undefined,
      currentDocument: w.precondition,
    })),
  };
  const res = await call(env, `${apiBase(env)}:commit`, { method: 'POST', body: JSON.stringify(body) });
  if (!res.ok) throw await failure(res, 'commit');
}

export async function rollback(env: Env, tx: string): Promise<void> {
  await call(env, `${apiBase(env)}:rollback`, { method: 'POST', body: JSON.stringify({ transaction: tx }) }).catch(
    () => undefined, // best effort: an unused transaction expires by itself
  );
}

/**
 * Runs `fn` in a Firestore transaction and retries if another request changed the same
 * documents meanwhile. `fn` reads with `get` and returns the writes to make plus a result.
 * Writes should carry preconditions (updateTime / exists:false) from what was read, so a clash
 * is always caught even if Firestore's locks didn't serialise the two requests.
 */
export async function runTransaction<T>(
  env: Env,
  fn: (get: (path: string) => Promise<Doc | null>) => Promise<{ writes: Write[]; result: T }>,
  attempts = 5,
): Promise<T> {
  for (let i = 1; ; i++) {
    const tx = await beginTransaction(env);
    try {
      const { writes, result } = await fn((path) => getDoc(env, path, tx));
      if (writes.length === 0) {
        await rollback(env, tx);
        return result;
      }
      await commit(env, writes, tx);
      return result;
    } catch (e) {
      await rollback(env, tx);
      if (e instanceof ContentionError && i < attempts) continue;
      throw e;
    }
  }
}
