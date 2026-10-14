-- Weekly check-ins (adaptive targets), per-set exercise logs (progressive overload),
-- family members (family kitchen) and vrat / roza mode on the profile.

alter table public.profiles
  add column calorie_offset_kcal smallint not null default 0 check (calorie_offset_kcal between -300 and 300),
  -- { "mode": "navratri", "startDate": "2026-10-11", "endDate": "2026-10-19" } or null
  add column fasting jsonb check (fasting is null or jsonb_typeof(fasting) = 'object');

create table public.weekly_checkins (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  checked_on date not null,
  weight_kg numeric(5, 2) not null check (weight_kg between 30 and 250),
  energy text not null check (energy in ('low', 'ok', 'good')),
  hunger text not null check (hunger in ('often', 'sometimes', 'rarely')),
  applied_delta_kcal smallint not null default 0 check (applied_delta_kcal between -300 and 300),
  primary key (user_id, checked_on)
);

create table public.exercise_logs (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  performed_on date not null,
  exercise_id text not null,
  -- [{ "reps": 12, "weightKg": 5 }, { "seconds": 30 }]
  sets jsonb not null check (jsonb_typeof(sets) = 'array' and jsonb_array_length(sets) between 1 and 20),
  updated_at timestamptz not null default now(),
  primary key (user_id, performed_on, exercise_id)
);

create table public.family_members (
  -- Generated on the device so members work offline and sync later.
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 30),
  relation text,
  age smallint not null check (age between 18 and 95),
  sex text not null check (sex in ('female', 'male', 'unspecified')),
  height_cm numeric(5, 1) not null check (height_cm between 120 and 220),
  weight_kg numeric(5, 2) not null check (weight_kg between 30 and 250),
  activity_level text not null check (activity_level in ('sedentary', 'light', 'moderate', 'active')),
  goal text not null check (goal in ('maintain', 'fat_loss', 'muscle_gain')),
  diet_type text not null check (diet_type in ('vegetarian', 'eggetarian', 'non_vegetarian', 'vegan')),
  health jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create index on public.family_members (user_id);

-- Row Level Security --------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['weekly_checkins', 'exercise_logs', 'family_members'] loop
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
