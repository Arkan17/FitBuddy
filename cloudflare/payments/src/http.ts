// Small helpers for answers sent back to the app.

/** An error whose message is safe (and meant) to show to the user. */
export class UserError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });

export const errorJson = (message: string, status: number) => json({ error: message }, status);

export const html = (body: string, status = 200) =>
  new Response(body, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    },
  });

/** Reads a JSON object body, or explains what's wrong. */
export async function readJson(req: Request): Promise<Record<string, unknown>> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new UserError('The request body must be JSON, for example {"item": "pro_month"}.');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new UserError('The request body must be a JSON object.');
  }
  return body as Record<string, unknown>;
}

/** Escapes text for use inside HTML (element text and quoted attributes). */
export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Constant-time string compare, so a signature can't be guessed byte by byte. */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
