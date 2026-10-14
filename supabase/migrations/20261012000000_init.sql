-- FitSaathi schema.
-- Catalogue tables (foods, exercises, focus areas, skip reasons, habits) are public read-only:
-- the app renders whatever is active here, so content changes need no app release.
-- Every user-owned table has RLS with "owner only" policies. Users sign in anonymously on first launch.
-- The service-role key must only ever be used server-side, never in the app.

create extension if not exists pgcrypto;

-- Catalogue -----------------------------------------------------------------
create table public.foods (
  key text primary key,
  name text not null,
  category text not null check (category in ('grain', 'dal', 'sabzi', 'dairy', 'egg', 'meat', 'snack', 'fruit', 'drink')),
  -- Role in a plate; substitutes are chosen from the same role.
  role text not null check (role in ('base', 'protein', 'veg', 'extra')),
  tags text[] not null default '{}' check (tags <@ array['dairy', 'egg', 'meat']),
  meal_slots text[] not null default '{breakfast,lunch,dinner}' check (meal_slots <@ array['breakfast', 'lunch', 'dinner', 'snack']),
  -- Ready in about 10 minutes without real cooking.
  quick boolean not null default false,
  cost_tier smallint not null check (cost_tier between 1 and 3),
  -- Relative uncertainty of a home portion, e.g. 0.3 = ±30%.
  variability numeric(3, 2) not null check (variability between 0 and 1),
  -- [{ "key": "katori", "label": "1 katori (≈150 ml)", "kcal": 120, "proteinG": 6.5 }]
  units jsonb not null check (jsonb_typeof(units) = 'array' and jsonb_array_length(units) > 0),
  image_url text,
  sort smallint not null default 0,
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table public.exercises (
  id text primary key,
  name text not null,
  category text not null,
  level text not null check (level in ('beginner', 'intermediate', 'expert')),
  equipment text not null default 'body only',
  force text,
  mechanic text,
  primary_muscles text[] not null default '{}',
  secondary_muscles text[] not null default '{}',
  instructions text[] not null default '{}',
  -- Ordered frames (start position, end position). Absolute URLs.
  image_urls text[] not null default '{}',
  -- Safe when intensity is limited: no jumping, no heavy spinal loading.
  low_impact boolean not null default true,
  -- Higher = preferred by the plan generator. Lets us curate without code changes.
  priority smallint not null default 0,
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);
create index on public.exercises using gin (primary_muscles);

create table public.focus_areas (
  key text primary key,
  label text not null,
  description text not null,
  muscles text[] not null default '{}',
  sort smallint not null default 0,
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table public.skip_reasons (
  key text primary key,
  label text not null,
  strategy text not null check (strategy in ('other_household', 'different_food', 'quick', 'cheaper', 'lighter', 'ate_outside')),
  sort smallint not null default 0,
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table public.habits (
  key text primary key,
  -- May contain {sleepTime}, {wakeTime} or {workoutTime}.
  title text not null,
  hint text not null,
  sort smallint not null default 0,
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['foods', 'exercises', 'focus_areas', 'skip_reasons', 'habits'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "anyone can read active" on public.%I for select to anon, authenticated using (is_active)', t);
  end loop;
end $$;

-- Profiles ------------------------------------------------------------------
create table public.profiles (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 40),
  age smallint not null check (age between 18 and 80),
  sex text not null check (sex in ('female', 'male', 'unspecified')),
  height_cm numeric(5, 1) not null check (height_cm between 120 and 220),
  weight_kg numeric(5, 2) not null check (weight_kg between 30 and 250),
  goal text not null check (goal in ('fat_loss', 'muscle_gain', 'recomposition')),
  focus_areas text[] not null default '{}',
  experience text not null check (experience in ('beginner', 'intermediate', 'advanced')),
  activity_level text not null check (activity_level in ('sedentary', 'light', 'moderate', 'active')),
  training_location text not null check (training_location in ('home', 'gym')),
  days_per_week smallint not null check (days_per_week between 2 and 6),
  session_minutes smallint not null check (session_minutes in (20, 30, 45, 60)),
  equipment text[] not null default '{}',
  diet_type text not null check (diet_type in ('vegetarian', 'eggetarian', 'non_vegetarian', 'vegan')),
  budget text not null check (budget in ('tight', 'moderate', 'comfortable')),
  household_foods text[] not null default '{}',
  wake_time time not null,
  sleep_time time not null,
  workout_time time not null,
  reminders jsonb not null default '{}'::jsonb,
  safety jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Daily meal plan: what to eat today, and what actually happened ------------
create table public.meal_plan_items (
  -- Generated on the device so items work offline and sync later.
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  plan_date date not null,
  meal_slot text not null check (meal_slot in ('breakfast', 'lunch', 'dinner', 'snack')),
  position smallint not null default 0,
  food_key text not null,
  unit_key text not null,
  quantity numeric(4, 1) not null check (quantity > 0 and quantity <= 20),
  status text not null default 'pending' check (status in ('pending', 'eaten', 'skipped')),
  skip_reason text,
  -- Set on an item that was added to replace a skipped one.
  substitute_for uuid references public.meal_plan_items (id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint skipped_has_reason check (status <> 'skipped' or skip_reason is not null)
);
create index on public.meal_plan_items (user_id, plan_date);

-- Logs ----------------------------------------------------------------------
create table public.weight_logs (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  logged_on date not null,
  weight_kg numeric(5, 2) not null check (weight_kg between 30 and 250),
  primary key (user_id, logged_on)
);

create table public.habit_checks (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  checked_on date not null,
  habit_key text not null,
  primary key (user_id, checked_on, habit_key)
);

create table public.workout_sessions (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  performed_on date not null,
  session_key text not null,
  status text not null check (status in ('done', 'skipped')),
  updated_at timestamptz not null default now(),
  primary key (user_id, performed_on, session_key)
);

-- Row Level Security --------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['profiles', 'meal_plan_items', 'weight_logs', 'habit_checks', 'workout_sessions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format(
      'create policy "owner can read" on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format(
      'create policy "owner can insert" on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format(
      'create policy "owner can update" on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format(
      'create policy "owner can delete" on public.%I for delete to authenticated using ((select auth.uid()) = user_id)', t);
  end loop;
end $$;
