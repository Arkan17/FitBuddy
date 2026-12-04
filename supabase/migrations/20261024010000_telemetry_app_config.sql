-- Crash reports, anonymous usage events and remote app settings (minimum version).
-- Nothing here holds health data, meals, weights or names. Users can switch reporting off in
-- Settings. Rows are write-only from the app; only the dashboard (service role) reads them.

create table public.client_errors (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  -- Null for people without an account. Used only to count how many people a crash affects.
  user_id uuid default auth.uid() references auth.users (id) on delete set null,
  app_version text not null check (char_length(app_version) <= 20),
  platform text not null check (platform in ('ios', 'android')),
  fatal boolean not null default false,
  message text not null check (char_length(message) <= 500),
  stack text check (char_length(stack) <= 4000),
  screen text check (char_length(screen) <= 60)
);
create index on public.client_errors (created_at desc);

create table public.app_events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  -- e.g. "workout_completed", "food_logged". No user id: counts only.
  event text not null check (event ~ '^[a-z][a-z0-9_]{1,40}$'),
  app_version text not null check (char_length(app_version) <= 20),
  platform text not null check (platform in ('ios', 'android')),
  -- Small, non-identifying details, e.g. { "source": "widget" }.
  props jsonb not null default '{}'::jsonb check (jsonb_typeof(props) = 'object' and pg_column_size(props) <= 512)
);
create index on public.app_events (event, created_at desc);

alter table public.client_errors enable row level security;
alter table public.client_errors force row level security;
alter table public.app_events enable row level security;
alter table public.app_events force row level security;

create policy "anyone can report" on public.client_errors for insert to anon, authenticated
  with check (user_id is null or user_id = (select auth.uid()));
create policy "anyone can record" on public.app_events for insert to anon, authenticated with check (true);

-- Remote settings the app reads on start, e.g. the oldest version still allowed to run.
-- { "min_version": "1.0", "latest_version": "1.1", "ios_url": "...", "android_url": "..." }
create table public.app_config (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.app_config enable row level security;
alter table public.app_config force row level security;
create policy "anyone can read" on public.app_config for select to anon, authenticated using (true);

insert into public.app_config (key, value) values
  ('release', '{"min_version": "1.0", "latest_version": "1.0", "ios_url": "", "android_url": "https://play.google.com/store/apps/details?id=com.fitbuddy"}'::jsonb);
