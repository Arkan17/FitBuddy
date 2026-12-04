# FitBuddy — Architecture

FitBuddy is a bare React Native app (React Native CLI, not Expo) with an optional Supabase
backend. It works fully offline; an account adds backup and multi-device sync.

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
| App | React Native 0.86 (CLI), React 19.2, TypeScript |
| Navigation | React Navigation 7: native stack (`RootNavigator`) + bottom tabs (`TabNavigator`) |
| State | Zustand + `persist` on AsyncStorage (`src/store/app-store.ts`) |
| Validation | Zod (profile and persisted state) |
| Backend | Supabase: email one-time-code auth, Google / Apple sign-in, Postgres with Row Level Security |
| Notifications | `react-native-notify-kit` (local reminders, workout alarm) |
| Health data | HealthKit (`@kingstinct/react-native-healthkit`) and Health Connect (`react-native-health-connect`) |
| Voice | `@mhpdev/react-native-speech` (workout cues) |
| Widgets | Native home-screen widgets: `ios/FitBuddyWidget` (Swift) and `android/.../widget` (Kotlin), fed by `services/widget.ts` |
| Tests | Jest + React Native Testing Library |
| Fonts | Fraunces (display) + Manrope (UI), bundled in `assets/fonts` |

## 3. Directory structure

```
app/
  App.tsx                  Root: providers, auth listener, launch sync
  docs/                    This file, privacy policy
  supabase/
    migrations/            Schema + RLS, applied in order
    functions/delete-account/  Edge Function: deletes the caller's account (service role lives only here)
    seed/, seed.sql        Reference data (foods, habits, exercises …)
  scripts/                 build-seed.mjs, db-apply.mjs
  src/
    config/                env.ts (gitignored; copy env.example.ts), version.ts
    design/                Tokens, theme hook, primitives (AppText, Button, Card, Sheet, Tile …)
    domain/                Pure logic + __tests__ (energy, nutrition, workouts, progression, coach, fasting, …)
    catalog/               Exercise catalogue (bundled JSON + store)
    features/              Feature components and hooks, grouped by area (today, meals, train, coach, …)
    screens/               One file per navigation screen
    navigation/            RootNavigator (stack), TabNavigator (Today · Food · Train · Habits · Coach), types
    services/              Side effects: Supabase client, sync, pull, account, reminders, health, widget, export …
    store/                 app-store.ts (single persisted Zustand store)
```

## 4. Navigation

- **Before onboarding:** `Intro` (first launch), then `Account` when a login is required, then `Onboarding`.
- **Tabs:** Today, Food, Train, Habits, Coach.
- **Stack screens:** Settings, Exercise, FamilyKitchen, Buddies, CustomWorkout, HealthProfile, History, Programs, Account.
- **Full-screen modals:** WorkoutSession, Alarm, ProgramComplete.

## 5. Data and sync

**Local-first.** The device store is the source of truth for the UI. Every change is queued in an
outbox (`services/sync.ts`, persisted) and pushed to Supabase when online:

- Temporary failures (offline, timeouts) retry with exponential backoff (5 s → 5 min).
- Permanent failures (Postgres classes 22/23/42, PostgREST 1xx/2xx) move to a `failed` list the user can retry or discard, so they don't block the queue.
- Rows carry `updated_at`; the `keep_newest` trigger keeps the newest copy, so an old device can't overwrite newer data.
- Sign-out refuses while changes are unsent. Logging into an account that already has data replaces the device's data and drops queued changes.
- `services/pull.ts` downloads an account onto a new device (paged, 1000 rows per request).

**Tables** (see `supabase/migrations` for columns). Every user table has `force row level security` and owner-only policies (`auth.uid() = user_id`).

| Kind | Tables |
|---|---|
| User data (synced) | `profiles`, `meal_plan_items`, `habit_checks`, `workout_sessions`, `exercise_logs`, `weight_logs`, `sleep_logs`, `water_logs`, `weekly_checkins`, `family_members`, `body_measurements`, `custom_foods` |
| Reference (public read) | `foods`, `exercises`, `habits`, `focus_areas`, `skip_reasons` |
| Buddies | `buddy_invites`, `buddy_links`, `buddy_nudges`, `buddy_invite_attempts` (max 10 wrong codes per hour), used only through `security definer` functions |
| Telemetry | `client_errors`, `app_events` (insert-only), `app_config` (public read). The app does not use these yet. |

Progress photos never leave the device.

**Account deletion:** the `delete-account` Edge Function identifies the caller from their token
and deletes the auth user; every table cascades.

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

Migrations: `20261013000000_sleep_water_logs.sql`, `20261014000000_checkins_progress_family.sql`.
