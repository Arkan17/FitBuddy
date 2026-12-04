# FitBuddy payments Worker

FitBuddy runs on Firebase's free Spark plan, so there are no Cloud Functions. This Cloudflare Worker
is FitBuddy's only server code. It:

- sells FitBuddy Pro through Cashfree (same approach as Tutoza's `_shared/cashfree.ts`),
- serves the Cashfree checkout page itself (FitBuddy has no website),
- redeems bonus codes,
- is the only writer of the Pro-related Firestore collections.

It talks to Firebase and Cashfree over plain HTTPS with WebCrypto. There are no runtime npm packages.

## Files

| File | What it does |
| --- | --- |
| `src/index.ts` | Router and the endpoint handlers |
| `src/auth.ts` | Checks the Firebase ID token (RS256 + Google JWKS, cached) |
| `src/google.ts` | Service-account OAuth token for Firestore (signed JWT, cached) |
| `src/firestore.ts` | Firestore REST: value conversion, reads, transactions |
| `src/premium.ts` | Expiry maths, granting a payment, redeeming a code |
| `src/cashfree.ts` | Cashfree orders, order status, webhook signature |
| `src/pages.ts` | The `/pay` HTML pages |
| `src/http.ts`, `src/b64.ts`, `src/env.ts` | Small helpers and settings |
| `test/*.test.ts` | vitest tests. All network calls are faked (`test/helpers.ts`) |

## Endpoints

Every POST endpoint takes a JSON body and needs `Authorization: Bearer <Firebase ID token>`
(`await auth().currentUser.getIdToken()`). When something goes wrong you get
`{ "error": "<message you can show the user>" }` with an HTTP status.

### `POST /create`
Request: `{ "item": "pro_month" }` (or `"pro_year"`)
Response 200: `{ "payment_id": "Ab3...20 chars", "url": "https://<worker>/pay?m=sandbox&s=<session>" }`

Open `url` in the browser (for example `Linking.openURL`). The price always comes from
`store_prices/{item}`, never from the app.

Errors: 401 not signed in, 404 `This plan isn't for sale right now.` (unknown or inactive item),
502 `We couldn't start the payment...` (Cashfree refused), 400 bad JSON.

### `POST /check`
Request: `{ "payment_id": "..." }`
Response 200: one of
- `{ "status": "paid", "entitlement": { "premium": true, "expiresAt": "2027-01-03T10:00:00.000Z" | null, "source": "purchase", "item": "pro_month" } }`
- `{ "status": "pending" }`
- `{ "status": "failed" }` (the order expired or was cancelled, so start a new purchase)

The Worker asks Cashfree for the status and grants Pro if the order is paid. You can call it as
often as you like, because Pro is granted only once. Errors: 404 `Payment not found.` (also when the
payment belongs to someone else), 401.

### `POST /redeem`
Request: `{ "code": " fit 2026 " }` (spaces are removed and the code is uppercased)
Response 200: `{ "entitlement": { "premium": true, "expiresAt": "..." | null, "source": "code", "item": "FIT2026" } }`

Errors:
| Status | Message |
| --- | --- |
| 404 | `That code isn't valid. Check it and try again.` |
| 409 | `You've already used this code.` |
| 410 | `This code has expired.` |
| 410 | `This code has been used up.` |
| 409 | `You already have FitBuddy Pro for life, so keep this code for a friend.` |
| 400 | `Please type a code.` |

### `GET /pay`
- `?m=sandbox|production&s=<payment_session_id>`: loads Cashfree's JS SDK and opens checkout.
- `?done=1`: Cashfree sends the user here after checkout. The page has a "Back to FitBuddy" button
  that opens `fitbuddy://premium?check=1`. The app should handle that link by calling `/check` for
  the last `payment_id`.

### `POST /cashfree-webhook`
This one is for Cashfree only. It checks `x-webhook-signature` = base64(HMAC-SHA256(CASHFREE_SECRET_KEY,
x-webhook-timestamp + raw body)), answers 200 straight away, and then, in the background, asks
Cashfree's API whether the order is paid and grants Pro if it is. It never trusts the webhook body.
A bad signature gets a 401.

### App side: is the user Pro?
Read `entitlements/{uid}`. Pro is active when `premium == true && (expiresAt == null || expiresAt > now)`.
Nothing resets `premium` to false when time runs out, so the app **must** check `expiresAt` too.

## Firestore

The Worker is the only writer of these collections:

```
entitlements/{uid}          { premium, expiresAt (null = lifetime), source: 'purchase'|'code', item, updatedAt }
payments/{paymentId}        { uid, item, amountPaise, status: 'pending'|'paid'|'failed', orderId, providerPaymentId, createdAt, paidAt }
store_prices/{item}         { title, amountPaise, premiumDays (null = lifetime), active }
premium_codes/{CODE}        { days (null = lifetime), maxUses, uses, active, expiresAt }
code_redemptions/{CODE}_{uid}  { code, uid, days, redeemedAt }
```

Create these by hand in the Firebase console (Firestore, Start collection):

- `store_prices/pro_month`: `title` "FitBuddy Pro (1 month)", `amountPaise` 9900 (number, which is ₹99), `premiumDays` 30, `active` true
- `store_prices/pro_year`: `title` "FitBuddy Pro (1 year)", `amountPaise` 79900, `premiumDays` 365, `active` true
- A bonus code, for example `premium_codes/WELCOME7`: `days` 7, `maxUses` 100, `uses` 0, `active` true, `expiresAt` null.
  The document id must be UPPERCASE, using letters, digits, `-` and `_` (3 to 40 characters).

Amounts are whole paise (at least 100). Days are whole numbers, or null for lifetime.

### Security rules snippet
Merge this into `firestore.rules`, inside `match /databases/{database}/documents { ... }`. It uses the
`signedIn()` and `isUser()` helpers that are already in the file.

```
    // FitBuddy Pro. Only the payments Worker (service account) writes these.
    match /entitlements/{uid} {
      allow read: if isUser(uid);
      allow write: if false;
    }

    // A user may read their own payments. List queries must filter by uid:
    //   where('uid', '==', currentUser.uid)
    match /payments/{paymentId} {
      allow read: if signedIn() && resource.data.uid == request.auth.uid;
      allow write: if false;
    }

    match /store_prices/{item} {
      allow read: if true;
      allow write: if false;
    }

    // Bonus codes and who used them: no app access at all.
    match /premium_codes/{code} {
      allow read, write: if false;
    }
    match /code_redemptions/{id} {
      allow read, write: if false;
    }
```

## Secrets and settings

| Name | Kind | Value |
| --- | --- | --- |
| `CASHFREE_APP_ID` | secret | Cashfree Dashboard, Developers, API Keys |
| `CASHFREE_SECRET_KEY` | secret | Same page. It is also used to check webhook signatures |
| `FIREBASE_CLIENT_EMAIL` | secret | `client_email` from the service-account JSON key |
| `FIREBASE_PRIVATE_KEY` | secret | `private_key` from the same JSON. Paste it as is. Literal `\n` is fine |
| `CASHFREE_ENV` | var (wrangler.toml) | `sandbox` (test keys) or `production` (live keys) |
| `FIREBASE_PROJECT_ID` | var (wrangler.toml) | `fitbuddy-52756` |
| `WORKER_URL` | var (wrangler.toml) | This Worker's address, e.g. `https://fitbuddy-payments.<you>.workers.dev` |

The Cashfree keys must match `CASHFREE_ENV`. Sandbox keys only work with `sandbox`.

## Deploy steps

Run these from `cloudflare/payments`, on a disk with a few hundred MB free.

1. **Service account key.** Firebase console, Project settings, Service accounts, *Generate new private
   key*. This downloads a JSON file. Keep it secret and never commit it. You could instead create a
   dedicated service account in Google Cloud IAM with only the *Cloud Datastore User* role, and make a
   key for that one.
2. **Install** (only for tests and typecheck): `npm install`, then `npm test` and `npm run typecheck`.
3. **Log in to Cloudflare:** `npx wrangler@4 login`.
4. **First deploy**, to get the address: `npx wrangler@4 deploy`. Copy the `https://fitbuddy-payments.<you>.workers.dev`
   URL it prints into `WORKER_URL` in `wrangler.toml`.
5. **Secrets** (each command asks you to paste the value):
   ```
   npx wrangler@4 secret put CASHFREE_APP_ID
   npx wrangler@4 secret put CASHFREE_SECRET_KEY
   npx wrangler@4 secret put FIREBASE_CLIENT_EMAIL
   npx wrangler@4 secret put FIREBASE_PRIVATE_KEY
   ```
6. **Deploy again** so `WORKER_URL` takes effect: `npx wrangler@4 deploy`.
7. **Firestore.** Merge the rules snippet above and deploy the rules. Create the `store_prices` documents.
8. **Cashfree dashboard.**
   - Each order sets its own webhook through `notify_url` (`<WORKER_URL>/cashfree-webhook`). If you also
     add a webhook under Developers, Webhooks, use the same URL.
   - For production, Cashfree asks you to whitelist the domain checkout runs on and returns to. Add the
     `workers.dev` host (or your custom domain) under Developers, Whitelisting.
9. **Sandbox test.** From the app, call `/create` and open the URL. Pay with a Cashfree test card or UPI,
   tap *Back to FitBuddy*, and check that `/check` returns `paid` and that `entitlements/{uid}` appears.
10. **Go live.** Put the live keys in with `secret put`, set `CASHFREE_ENV = "production"` in
    `wrangler.toml`, and deploy.

Logs: `npx wrangler@4 tail`, or Cloudflare dashboard, Workers, fitbuddy-payments, Logs.

## How it stays safe

- **Prices** come from `store_prices` only. The app sends just the item name.
- **Paid or not** comes from Cashfree's API (`/orders/{id}` and `/orders/{id}/payments`), never from
  the app or the webhook body.
- **Granting** happens in one Firestore transaction (`:beginTransaction`, reads in the transaction,
  then `:commit`). It marks the payment paid and extends `entitlements/{uid}` together, and every
  write carries an `updateTime` or `exists: false` precondition. If the webhook and `/check` run at
  the same moment, one commit fails, retries, sees `status: 'paid'` and does nothing.
- **Bonus codes** work the same way: incrementing `uses`, creating the redemption doc and extending Pro
  is one transaction, so two people can't take the last use.
- **Expiry:** new end = max(now, current end) + days. Lifetime stays lifetime.
