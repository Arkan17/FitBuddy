# FitBuddy AI — Architecture & Plan

Status: Phase 2 foundation (onboarding + dashboard on mock/local data). Backend not yet wired.

## 1. Principles

1. **Home-food-first.** Every nutrition feature starts from what the user already eats and has at home. Additions are optional, ranked by affordability and cultural fit. Whey, supplements and chicken are never auto-recommended.
2. **Honest numbers.** All nutrition values are *estimates* carrying a low–high range and a source (`estimated` vs `verified`). The UI always labels them. No photo-based nutrient or body-fat inference.
3. **Safe by default.** Calorie deficits are capped, intakes have floors, safety screening gates intensity, and medical red flags route to "talk to a doctor".
4. **Useful offline, without AI.** Every feature has a deterministic, rule-based path. AI is an optional enhancement behind a server-side proxy.
5. **Encouraging tone.** No shame-based copy. Streaks forgive rest days and misses; we celebrate consistency, not perfection.
6. **Pure domain core.** Calculations live in `src/domain` as pure TypeScript functions with unit tests; UI never does math inline.

## 2. Stack (verified installed versions are in the final report / package.json)

| Concern | Choice | Why |
|---|---|---|
| App | Expo SDK 57, React Native 0.86, React 19.2, TypeScript 6 | Current stable SDK (released 2026‑06‑30) |
| Navigation | Expo Router (file-based, typed routes) | Required; deep-link ready |
| State | Zustand + `persist` middleware on AsyncStorage | Tiny, no boilerplate, easy to test, works with selectors |
| Validation | Zod | Validates onboarding input, persisted state and **AI structured outputs** |
| Backend | Supabase (Auth + Postgres + RLS) | Phase 4; client gets only the anon key via `EXPO_PUBLIC_*` |
| AI | Provider-independent `CoachProvider` interface; real providers run in a Supabase Edge Function | Keys never ship in the client |
| Reminders | `expo-notifications` local DAILY triggers | Works in Expo Go for local notifications |
| Tests | jest-expo + Jest | Domain logic first, components later |
| Fonts | Fraunces (display) + Manrope (UI) via `@expo-google-fonts` | Warm, distinctive, readable |

## 3. Directory structure

```
fitsaathi-app/
  docs/ARCHITECTURE.md
  supabase/migrations/        SQL schema + RLS (Phase 4, drafted now)
  src/
    app/                      Routes only (Expo Router)
      _layout.tsx             Root stack, fonts, hydration gate
      index.tsx               Redirects → onboarding or tabs
      onboarding/             Multi-step onboarding
      (tabs)/                 Today · Food · Train · Habits · Coach
    design/                   Tokens, theme hook, primitives (Text, Button, Card, Chip, …)
    domain/                   Pure logic + __tests__
      profile.ts              Zod schemas & types
      energy.ts               BMR/TDEE/targets with safety caps
      nutrition.ts            Meal estimation with ranges, protein-gap suggestions
      streaks.ts              Forgiving streak & weekly consistency
      workouts.ts             Plan selection, missed-session handling
      safety.ts               Screening → advisory level
    data/                     Static catalogues (household foods, exercises) + mock data
    store/                    Zustand stores (profile, logs)
    services/
      ai/                     CoachProvider interface, offline rule-based provider, output validation
      notifications/          (Phase 4) reminder scheduling
      supabase/               (Phase 4) client + repositories
```

## 4. Screen map

```
/                     → redirect
/onboarding           steps: welcome → basics → goal → training → equipment → food → schedule → safety → summary
/(tabs)/              Today: greeting, plan targets, today's workout, suggested home meals, habits, consistency
/(tabs)/food          Household meal logging, portion picker, estimates vs verified, swaps        (Phase 4)
/(tabs)/train         Plan, exercise library, sets/reps, rest timer, completion                   (Phase 4)
/(tabs)/habits        Reminders, sleep, weight log, weekly check-in                               (Phase 4)
/(tabs)/coach         AI coach (offline rules without key); proposals require confirmation        (Phase 4)
/settings             Profile edit, reminders, privacy, data export/delete                        (Phase 4)
```

## 5. Data model (Postgres, all user tables RLS `auth.uid() = user_id`)

- `profiles` (user_id PK→auth.users, display_name, birth_year, sex, height_cm, goal, experience, training_location, days_per_week, activity_level, diet_type, budget_tier, wake_time, sleep_time, safety_flags jsonb, created_at, updated_at)
- `household_foods` (id, user_id, food_key, custom_name, is_available)
- `equipment` (user_id, item) — or array column on profiles
- `meal_logs` (id, user_id, logged_on date, meal_slot, created_at)
- `meal_log_items` (id, meal_log_id, user_id, food_key, portion_key, quantity, source `estimated|verified`, kcal_low/mid/high, protein_low/mid/high, label_kcal, label_protein)
- `weight_logs` (id, user_id, logged_on, weight_kg)
- `sleep_logs`, `habit_checks` (user_id, date, habit_key, done)
- `workout_sessions` (id, user_id, planned_on, status `done|partial|skipped|recovery`, notes) + `workout_sets`
- `weekly_checkins` (user_id, week_start, energy, hunger, sleep_quality, notes)
- `reminders` (user_id, kind, hour, minute, enabled)
- `coach_proposals` (id, user_id, payload jsonb validated, status `pending|accepted|rejected`) — audit trail for consequential AI changes

Reference data (`foods`, `exercises`) are public read-only tables. The service-role key is only used in Edge Functions.

## 6. AI coach design

```
UI → CoachProvider.ask(context) → CoachResponse (zod-validated)
        ├─ OfflineRulesProvider (default; no key needed)
        └─ RemoteProvider → Supabase Edge Function → LLM vendor (key server-side)
```
- Context = minimal profile + household foods + recent logs (no free-text PII beyond what's needed).
- Response contains `message` plus optional typed `proposals` (e.g. `adjust_calorie_target`, `swap_food`). Proposals are validated against schemas *and* safety limits (same `energy.ts` caps) and require explicit user confirmation before applying.
- Invalid output → discarded, user sees the rule-based answer.

## 7. Implementation sequence

1. ✅ Environment inspection, plan (this doc)
2. ✅ Foundation: project, design system, domain core + tests, onboarding, Today dashboard on local state
3. ✅ Verify: typecheck, lint, tests, export bundle
4. Next, each a separate reviewable change:
   - **M1 Nutrition engine**: food catalogue expansion, meal log screen with portion picker, estimated vs verified entries, protein-gap swaps
   - **M2 Workouts**: exercise library, session player with sets/reps/rest timer, missed-session/recovery logic
   - **M3 Habits & reminders**: expo-notifications scheduling, sleep, weight logs, weekly check-in
   - **M4 Supabase**: auth (email OTP), migrations + RLS, repository layer, local→remote sync
   - **M5 AI coach**: provider interface wiring, Edge Function proxy, proposal confirmation UI

## 8. Retention & differentiation features

All rule-based and offline; logic lives in `src/domain` with tests.

| Feature | Domain | UI | Sync table |
|---|---|---|---|
| **Adaptive targets** — weekly check-in reads the weight trend (least squares over 28 days, ≥10-day span) plus energy/hunger and proposes one ±100–150 kcal step. Total offset capped at ±300 kcal; the 500 kcal deficit cap, calorie floors and "no deficit" screening still win. | `checkin.ts`, `energy.ts` (`calorieOffsetKcal`) | `features/today/CheckinSheet.tsx` (card on Today when due) | `weekly_checkins`, `profiles.calorie_offset_kcal` |
| **Progressive overload** — reps/seconds/load logged per set; double progression (fill the rep range, then +1 kg / +2.5 kg on barbell & machines); eases load after two misses; no load increases on low-impact plans. | `progression.ts` | Workout player steppers + "Last time" hint; history on the exercise screen | `exercise_logs` |
| **Vrat & roza mode** — Navratri, Ekadashi, Shravan Somvar (phalahar foods only), Ramadan (sehri + iftar, dates), Karva Chauth (sargi + after moonrise, rest day). Fasting days never run more than 300 kcal below maintenance; workouts are lighter. | `fasting.ts`, `meal-plan.ts` | `features/fasting/*` (Food tab tile, Today card) | `profiles.fasting` |
| **Family kitchen** — adults sharing the kitchen get their own targets (same safety rules); today's plan is scaled per person (grains by calories, protein dishes by protein, sabzi a full portion) and summed into "how much to cook", shareable on WhatsApp. | `family.ts` | `screens/FamilyKitchenScreen.tsx` (Food tab tile) | `family_members` |

Migrations: `20261013000000_sleep_water_logs.sql`, `20261014000000_checkins_progress_family.sql`.
