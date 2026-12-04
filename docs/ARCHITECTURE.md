# FitBuddy — Architecture

FitBuddy is an Expo app (SDK 58, expo-router, dev client + Continuous Native Generation) with an
optional Firebase backend. It works fully offline; an account adds backup and multi-device sync.
FitBuddy Pro is sold through a Cloudflare Worker that talks to Cashfree (section 8).

## 1. Principles

1. **Home-food-first.** Every nutrition feature starts from what the user already eats and has at home. Additions are optional, ranked by affordability and cultural fit. Whey, supplements and chicken are never auto-recommended.
2. **Honest numbers.** All nutrition values are *estimates* carrying a low–high range and a source (`estimated` vs `verified`). The UI always labels them. No photo-based nutrient or body-fat inference.
3. **Safe by default.** Calorie deficits are capped, intakes have floors, safety screening gates intensity, and medical red flags route to "talk to a doctor".
4. **Useful offline, without AI.** Every feature, the coach included, is deterministic and rule-based and runs on the device. There is no LLM and no AI service.
5. **Encouraging tone.** No shame-based copy. Streaks forgive rest days and misses; we celebrate consistency, not perfection.
6. **Pure domain core.** Calculations live in `src/domain` as pure TypeScript functions with unit tests; UI never does math inline.

## 2. Stack

See `package.json` for exact versions.

| Concern | Choice |
|---|---|
| App | Expo SDK 58 (React Native 0.88, React 19.3), TypeScript; built with EAS |
| Navigation | expo-router: file routes in `src/app`, `Stack.Protected` guards, `(tabs)` group. Screens call `useNavigation()` from `src/navigation/nav.ts`, a typed wrapper over `router` |
| Native config | `app.json` + config plugins (`plugins/with-fitbuddy-android.js`); `android/` and `ios/` are generated |
| State | Zustand + `persist` on AsyncStorage (`src/store/app-store.ts`) |
| Validation | Zod (profile and persisted state) |
| Backend | Firebase (Spark plan): Auth (email + password, Google / Apple sign-in) and Cloud Firestore, guarded by `firestore.rules` |
| Notifications | `react-native-notify-kit` (local reminders, workout alarm) |
| Health data | HealthKit (`@kingstinct/react-native-healthkit`) and Health Connect (`react-native-health-connect`) |
| Voice | `expo-speech` (workout cues) |
| Files, photos, sharing | `expo-file-system`, `expo-image-picker`, `expo-sharing` |
| Widgets | Local Expo module `modules/fitbuddy-widget` (Android widget + iOS bridge) and the iOS widget target `targets/widget` (`@bacons/apple-targets`), fed by `services/widget.ts` |
| Payments | Cloudflare Worker `cloudflare/payments` + Cashfree hosted checkout, opened with `expo-web-browser` |
| Tests | Jest (`jest-expo`) + React Native Testing Library |
| Fonts | Fraunces (display) + Manrope (UI), bundled in `assets/fonts` |

## 3. Directory structure

```
app/
  app.json, app.config.js  Expo config (app.config.js swaps in Firebase files from EAS env vars)
  eas.json                 EAS build profiles: development, preview, production, apk
  plugins/                 Config plugins (Android tweaks, debug keystore)
  modules/fitbuddy-widget/ Local Expo module: home-screen widget
  targets/widget/          iOS widget extension (Swift)
  cloudflare/payments/     Payments Worker (Cashfree + Firestore REST), own tests
  docs/                    This file, privacy policy
  firestore.rules          Firestore security rules (publish in the Firebase console)
  scripts/                 build-seed.mjs (bundled exercise catalogue + test fixture)
  src/
    app/                   expo-router routes; _layout.tsx is the root (providers, auth listener, launch sync, guards)
    config/                env.ts (reads EXPO_PUBLIC_* from .env / EAS), version.ts
    design/                Tokens, theme hook, primitives (AppText, Button, Card, Sheet, Tile …)
    domain/                Pure logic + __tests__ (energy, nutrition, workouts, progression, coach, fasting, …)
    catalog/               Reference data (seed/*.json: foods, habits, exercises …) bundled into the app
    features/              Feature components and hooks, grouped by area (today, meals, train, coach, …)
    screens/               One file per navigation screen
    navigation/            nav.ts (screen name → route path, typed navigate/replace/goBack), types
    services/              Side effects: Firebase (firebase.ts), sync, pull, account, reminders, health, widget, export …
    store/                 app-store.ts (single persisted Zustand store)
```

## 4. Navigation

- **Before onboarding:** `Intro` (first launch), then `Account` when a login is required, then `Onboarding`.
- **Tabs:** Today, Food, Train, Habits, Coach.
- **Stack screens:** Settings, Exercise, FamilyKitchen, Buddies, CustomWorkout, HealthProfile, History, Programs, Account, Premium.
- **Deep links:** `fitbuddy://premium?check=1` (back from checkout), `fitbuddy://alarm`, and every route by its path.
- **Full-screen modals:** WorkoutSession, Alarm, ProgramComplete.

## 5. Data and sync

**Local-first.** The device store is the source of truth for the UI. Every change is queued in an
outbox (`services/sync.ts`, persisted) and pushed to Firestore when online:

- Temporary failures (offline, timeouts) retry with exponential backoff (5 s → 5 min).
- Permanent failures (`permission-denied`, `invalid-argument`, `failed-precondition`, `out-of-range`, or a row missing its key fields) move to a `failed` list the user can retry or discard, so they don't block the queue.
- Rows carry `updated_at`; `putRow` writes in a transaction that keeps the newest copy, so an old device can't overwrite newer data.
- Sign-out refuses while changes are unsent. Logging into an account that already has data replaces the device's data and drops queued changes.
- `services/pull.ts` downloads an account onto a new device (one read per table, sorted on the device).

**Collections.** Each user's rows live at `users/{uid}/{table}/{rowId}` with the same snake_case fields as before. `rowId` is the row's key fields joined (`KEY_COLUMNS` in `sync.ts`); the profile is `me`. `firestore.rules` lets only the owner read or write their `users/{uid}` tree.

| Kind | Collections |
|---|---|
| User data (synced) | `profiles`, `meal_plan_items`, `habit_checks`, `workout_sessions`, `exercise_logs`, `weight_logs`, `sleep_logs`, `water_logs`, `weekly_checkins`, `family_members`, `body_measurements`, `custom_foods` |
| Reference | Not on the server: bundled from `src/catalog/seed` |
| Buddies | `invites/{code}` (6 characters, 7 days), `users/{uid}/buddies/{otherUid}` (one per side), `users/{uid}/public/status` (name + active days, readable by buddies), `users/{uid}/nudges/{from}__{date}` (one per sender per day). Max 5 buddies is checked in the app. |

Progress photos never leave the device.

**Account deletion** runs on the device (Cloud Functions need the paid plan): it deletes every
row under `users/{uid}`, the buddy links on both sides and open invites, then the auth user.
Firebase may ask for a recent login first.

## 6. Coach

The coach (`domain/coach.ts`, `domain/coach-text.ts`, `screens/CoachScreen.tsx`) is an action hub,
not a chatbot. It picks a "right now" nudge from today's data, offers cards for common questions
(English and Hinglish), and matches free-text questions by keyword. Answers use the user's own plan
(targets, pending meals, workout, streak). An answer can carry a typed proposal that is applied only
after the user taps to confirm; today the only one produced is `adjust_workout_days`. Calorie
changes go through the weekly check-in (`domain/checkin.ts`), capped by `energy.ts`.

## 7. Retention & differentiation features

All rule-based and offline; logic lives in `src/domain` with tests.

| Feature | Domain | UI | Sync table |
|---|---|---|---|
| **Adaptive targets** — weekly check-in reads the weight trend (least squares over 28 days, ≥10-day span) plus energy/hunger and proposes one ±100–150 kcal step. Total offset capped at ±300 kcal; the 500 kcal deficit cap, calorie floors and "no deficit" screening still win. | `checkin.ts`, `energy.ts` (`calorieOffsetKcal`) | `features/today/CheckinSheet.tsx` (card on Today when due) | `weekly_checkins`, `profiles.calorie_offset_kcal` |
| **Progressive overload** — reps/seconds/load logged per set; double progression (fill the rep range, then +1 kg / +2.5 kg on barbell & machines); eases load after two misses; no load increases on low-impact plans. | `progression.ts` | Workout player steppers + "Last time" hint; history on the exercise screen | `exercise_logs` |
| **Vrat & roza mode** — Navratri, Ekadashi, Shravan Somvar (phalahar foods only), Ramadan (sehri + iftar, dates), Karva Chauth (sargi + after moonrise, rest day). Fasting days never run more than 300 kcal below maintenance; workouts are lighter. | `fasting.ts`, `meal-plan.ts` | `features/fasting/*` (Food tab tile, Today card) | `profiles.fasting` |
| **Family kitchen** — adults sharing the kitchen get their own targets (same safety rules); today's plan is scaled per person (grains by calories, protein dishes by protein, sabzi a full portion) and summed into "how much to cook", shareable on WhatsApp. | `family.ts` | `screens/FamilyKitchenScreen.tsx` (Food tab tile) | `family_members` |


## 8. FitBuddy Pro

The core plan stays free. Pro (`domain/premium.ts`) unlocks: Family kitchen, Mandi list, custom
workouts, full history and long-term charts (free keeps the last `FREE_HISTORY_DAYS` = 14 days),
Health Connect / Apple Health sync, and data export. The sample (demo) profile has everything.

- **Who has Pro:** `entitlements/{uid}` (`premium`, `expiresAt`, `source`, `item`). The app
  listens to it (`features/premium/use-premium.ts`); `useIsPro()` gates features. Pro counts
  only while `expiresAt` is null or in the future.
- **Gates:** whole screens use `<ProScreen>`, buttons send free users to the Premium screen with
  the feature highlighted, History shows `<ProUpsell>` for older days and charts.
- **Buying:** `services/premium.ts` asks the Worker for a Cashfree order (`/create`), opens the
  hosted checkout with `WebBrowser.openAuthSessionAsync`, then polls `/check`. The Cashfree
  webhook also grants Pro, so a closed app still gets it. Bonus codes go through `/redeem`.
- **Trust:** the app never writes entitlements, payments or codes (`firestore.rules`). The Worker
  verifies the Firebase ID token, reads prices from `store_prices`, confirms the order with
  Cashfree itself, and writes with a service account.
