-- Buddy system: two accounts link up with a short invite code, see each other's streak and
-- whether they trained today, and can send one nudge a day. A buddy only ever sees a display
-- name and which days were active / had a workout, never meals, weight or anything else.

create table public.buddy_invites (
  code text primary key check (code ~ '^[A-Z2-9]{6}$'),
  inviter uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days'
);
create index on public.buddy_invites (inviter);

-- One row per direction, so "my buddies" is a plain lookup.
create table public.buddy_links (
  user_id uuid not null references auth.users (id) on delete cascade,
  buddy_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, buddy_id),
  check (user_id <> buddy_id)
);

create table public.buddy_nudges (
  id bigint generated always as identity primary key,
  from_user uuid not null default auth.uid() references auth.users (id) on delete cascade,
  to_user uuid not null references auth.users (id) on delete cascade,
  sent_on date not null default current_date,
  sent_at timestamptz not null default now(),
  seen_at timestamptz,
  -- One nudge per buddy per day: encouragement, not spam.
  unique (from_user, to_user, sent_on)
);
create index on public.buddy_nudges (to_user) where seen_at is null;

alter table public.buddy_invites enable row level security;
alter table public.buddy_invites force row level security;
alter table public.buddy_links enable row level security;
alter table public.buddy_links force row level security;
alter table public.buddy_nudges enable row level security;
alter table public.buddy_nudges force row level security;

-- Invites are created and redeemed only through the functions below; owners may see and revoke theirs.
create policy "owner can read" on public.buddy_invites for select to authenticated using ((select auth.uid()) = inviter);
create policy "owner can delete" on public.buddy_invites for delete to authenticated using ((select auth.uid()) = inviter);

create policy "owner can read" on public.buddy_links for select to authenticated using ((select auth.uid()) = user_id);

create policy "sender or receiver can read" on public.buddy_nudges for select to authenticated
  using ((select auth.uid()) in (from_user, to_user));
create policy "buddies can nudge" on public.buddy_nudges for insert to authenticated
  with check (
    (select auth.uid()) = from_user
    and exists (select 1 from public.buddy_links l where l.user_id = from_user and l.buddy_id = to_user)
  );
create policy "receiver can mark seen" on public.buddy_nudges for update to authenticated
  using ((select auth.uid()) = to_user) with check ((select auth.uid()) = to_user);

-- Most buddies anyone may have.
create or replace function public.max_buddies() returns int language sql immutable as $$ select 5 $$;

-- Returns a fresh invite code for the caller (replacing any older unused one).
create or replace function public.create_buddy_invite()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  new_code text;
begin
  if me is null then raise exception 'Not signed in'; end if;
  if (select count(*) from public.buddy_links where user_id = me) >= public.max_buddies() then
    raise exception 'You already have % buddies', public.max_buddies();
  end if;
  delete from public.buddy_invites where inviter = me;
  loop
    new_code := '';
    for i in 1..6 loop
      new_code := new_code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    begin
      insert into public.buddy_invites (code, inviter) values (new_code, me);
      return new_code;
    exception when unique_violation then
      -- Try another code.
    end;
  end loop;
end;
$$;

-- Links the caller with whoever made `invite_code`. Returns the new buddy's display name.
create or replace function public.accept_buddy_invite(invite_code text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  them uuid;
  their_name text;
begin
  if me is null then raise exception 'Not signed in'; end if;
  select inviter into them from public.buddy_invites
    where code = upper(trim(invite_code)) and expires_at > now();
  if them is null then raise exception 'That code is wrong or has expired'; end if;
  if them = me then raise exception 'That is your own code. Send it to a friend!'; end if;
  if exists (select 1 from public.buddy_links where user_id = me and buddy_id = them) then
    raise exception 'You are already buddies';
  end if;
  if (select count(*) from public.buddy_links where user_id = me) >= public.max_buddies()
     or (select count(*) from public.buddy_links where user_id = them) >= public.max_buddies() then
    raise exception 'One of you already has % buddies', public.max_buddies();
  end if;
  insert into public.buddy_links (user_id, buddy_id) values (me, them), (them, me);
  delete from public.buddy_invites where code = upper(trim(invite_code));
  select display_name into their_name from public.profiles where user_id = them;
  return coalesce(their_name, 'your buddy');
end;
$$;

create or replace function public.remove_buddy(buddy uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.buddy_links
  where (user_id = auth.uid() and buddy_id = buddy) or (user_id = buddy and buddy_id = auth.uid());
$$;

-- Each buddy's name and their active / workout days over the last 60 days (up to `today`, the
-- caller's local date). Active = any habit ticked, workout done or meal eaten, as in the app.
create or replace function public.buddy_statuses(today date)
returns table (buddy_id uuid, display_name text, active_dates date[], workout_dates date[], nudged_today boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select
    l.buddy_id,
    coalesce(p.display_name, 'Buddy'),
    array(
      select d from (
        select checked_on as d from public.habit_checks where user_id = l.buddy_id and checked_on > today - 60
        union select performed_on from public.workout_sessions where user_id = l.buddy_id and status = 'done' and performed_on > today - 60
        union select plan_date from public.meal_plan_items where user_id = l.buddy_id and status = 'eaten' and plan_date > today - 60
      ) a where d <= today + 1 order by d
    ),
    array(
      select performed_on from public.workout_sessions
      where user_id = l.buddy_id and status = 'done' and performed_on > today - 14 order by performed_on
    ),
    exists (select 1 from public.buddy_nudges n where n.from_user = auth.uid() and n.to_user = l.buddy_id and n.sent_on = current_date)
  from public.buddy_links l
  left join public.profiles p on p.user_id = l.buddy_id
  where l.user_id = auth.uid()
  order by l.created_at;
$$;

-- Unseen nudges for the caller, with the sender's name.
create or replace function public.my_nudges()
returns table (id bigint, from_name text, sent_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select n.id, coalesce(p.display_name, 'Your buddy'), n.sent_at
  from public.buddy_nudges n
  left join public.profiles p on p.user_id = n.from_user
  where n.to_user = auth.uid() and n.seen_at is null
    -- Only from current buddies.
    and exists (select 1 from public.buddy_links l where l.user_id = auth.uid() and l.buddy_id = n.from_user)
  order by n.sent_at desc;
$$;

revoke all on function public.create_buddy_invite(), public.accept_buddy_invite(text), public.remove_buddy(uuid),
  public.buddy_statuses(date), public.my_nudges() from public, anon;
grant execute on function public.create_buddy_invite(), public.accept_buddy_invite(text), public.remove_buddy(uuid),
  public.buddy_statuses(date), public.my_nudges() to authenticated;
