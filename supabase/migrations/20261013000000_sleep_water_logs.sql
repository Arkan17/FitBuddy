-- Sleep and water logs, synced from the device like the other daily logs.

create table public.sleep_logs (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  logged_on date not null,
  hours numeric(3, 1) not null check (hours between 0 and 16),
  updated_at timestamptz not null default now(),
  primary key (user_id, logged_on)
);

create table public.water_logs (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  logged_on date not null,
  glasses smallint not null check (glasses between 0 and 40),
  updated_at timestamptz not null default now(),
  primary key (user_id, logged_on)
);

-- Row Level Security --------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['sleep_logs', 'water_logs'] loop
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
