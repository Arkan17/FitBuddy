-- Sync conflicts: every synced row carries the time of the change on the phone, and the
-- server keeps whichever copy is newest. An older copy (an offline phone catching up, or a
-- second phone) is silently ignored instead of overwriting newer data.
-- Also: foods the user adds by hand (Food tab → Add food → "Add your own").

alter table public.weight_logs add column updated_at timestamptz not null default now();
alter table public.weekly_checkins add column updated_at timestamptz not null default now();

create or replace function public.keep_newest()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.updated_at < old.updated_at then
    return null; -- skip this update; the stored row is newer
  end if;
  return new;
end;
$$;

create table public.custom_foods (
  -- Generated on the device so foods work offline and sync later. The app uses "custom:<id>" as the food key.
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  category text not null check (category in ('grain', 'dal', 'sabzi', 'dairy', 'egg', 'meat', 'snack', 'fruit', 'drink', 'outside')),
  meal_slots text[] not null default '{breakfast,lunch,dinner,snack}' check (meal_slots <@ array['breakfast', 'lunch', 'dinner', 'snack']),
  -- "1 plate", "1 bowl", "100 g"
  unit_label text not null check (char_length(unit_label) between 1 and 30),
  kcal smallint not null check (kcal between 0 and 3000),
  protein_g numeric(4, 1) not null check (protein_g between 0 and 200),
  -- Saved meal (several foods in one tap) when set: [{ "foodKey": "roti", "unitKey": "piece", "quantity": 2 }]
  items jsonb check (items is null or (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 12)),
  updated_at timestamptz not null default now()
);
create index on public.custom_foods (user_id);

alter table public.custom_foods enable row level security;
alter table public.custom_foods force row level security;
create policy "owner can read" on public.custom_foods for select to authenticated using ((select auth.uid()) = user_id);
create policy "owner can insert" on public.custom_foods for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "owner can update" on public.custom_foods for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "owner can delete" on public.custom_foods for delete to authenticated using ((select auth.uid()) = user_id);

do $$
declare t text;
begin
  foreach t in array array[
    'profiles', 'meal_plan_items', 'workout_sessions', 'weight_logs', 'sleep_logs', 'water_logs',
    'weekly_checkins', 'exercise_logs', 'family_members', 'body_measurements', 'custom_foods'
  ] loop
    execute format('create trigger keep_newest before update on public.%I for each row execute function public.keep_newest()', t);
  end loop;
end $$;

-- Profile additions: health conditions, cycle tracking, pregnancy / postpartum mode,
-- preferred exercise swaps and the user's own workouts.
alter table public.profiles
  add column conditions text[] not null default '{}' check (conditions <@ array['diabetes', 'pcos', 'thyroid', 'high_bp']),
  -- { "lastPeriodStart": "2026-10-01", "cycleLength": 28, "periodLength": 5 } or null
  add column cycle jsonb check (cycle is null or jsonb_typeof(cycle) = 'object'),
  -- { "stage": "postpartum", "since": "2026-06-10" } or null
  add column pregnancy jsonb check (pregnancy is null or jsonb_typeof(pregnancy) = 'object'),
  add column exercise_swaps jsonb not null default '{}'::jsonb check (jsonb_typeof(exercise_swaps) = 'object'),
  add column custom_workouts jsonb not null default '[]'::jsonb check (jsonb_typeof(custom_workouts) = 'array');

-- Restaurant and street food ("Eating out" in Add food). Rows come from supabase/seed.sql.
alter table public.foods drop constraint foods_category_check;
alter table public.foods add constraint foods_category_check
  check (category in ('grain', 'dal', 'sabzi', 'dairy', 'egg', 'meat', 'snack', 'fruit', 'drink', 'outside'));
