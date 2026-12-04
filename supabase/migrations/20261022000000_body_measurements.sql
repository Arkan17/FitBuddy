-- Body measurements (Habits tab). Progress photos stay on the phone and are never uploaded.

create table public.body_measurements (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  measured_on date not null,
  waist_cm numeric(5, 1) check (waist_cm between 40 and 200),
  chest_cm numeric(5, 1) check (chest_cm between 50 and 200),
  arm_cm numeric(4, 1) check (arm_cm between 15 and 70),
  hip_cm numeric(5, 1) check (hip_cm between 50 and 200),
  updated_at timestamptz not null default now(),
  primary key (user_id, measured_on)
);

alter table public.body_measurements enable row level security;
alter table public.body_measurements force row level security;
create policy "owner can read" on public.body_measurements for select to authenticated using ((select auth.uid()) = user_id);
create policy "owner can insert" on public.body_measurements for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "owner can update" on public.body_measurements for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "owner can delete" on public.body_measurements for delete to authenticated using ((select auth.uid()) = user_id);
