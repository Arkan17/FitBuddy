// Settings the Worker reads. Secrets are set with `npx wrangler secret put <NAME>`,
// plain vars live in wrangler.toml [vars].
export interface Env {
  /** Cashfree Dashboard -> Developers -> API keys. Secret. */
  CASHFREE_APP_ID: string;
  /** Cashfree secret key. Also signs webhooks. Secret. */
  CASHFREE_SECRET_KEY: string;
  /** 'sandbox' (test keys) or 'production' (live keys). Var. */
  CASHFREE_ENV: string;
  /** Firebase project id. Var, default fitbuddy-52756. */
  FIREBASE_PROJECT_ID: string;
  /** Service account e-mail (client_email in the JSON key). Secret. */
  FIREBASE_CLIENT_EMAIL: string;
  /** Service account private key (private_key in the JSON key, PKCS8 PEM). Secret. */
  FIREBASE_PRIVATE_KEY: string;
  /** Public address of this Worker, e.g. https://fitbuddy-payments.me.workers.dev. Var. */
  WORKER_URL: string;
}

/** Firebase project id, with the FitBuddy default. */
export const projectId = (env: Env) => env.FIREBASE_PROJECT_ID || 'fitbuddy-52756';

/** Worker address without a trailing slash. */
export const workerUrl = (env: Env) => (env.WORKER_URL ?? '').replace(/\/+$/, '');
