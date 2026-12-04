-- Limits wrong invite codes: at most 10 per account per hour, so codes can't be guessed by
-- trying many in a row. A wrong code is recorded and returns null (the app shows "That code
-- is wrong or has expired"), because raising an error would roll back the record.

create table public.buddy_invite_attempts (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  attempted_at timestamptz not null default now()
);
create index on public.buddy_invite_attempts (user_id, attempted_at);

-- Written and read only by accept_buddy_invite (security definer); no policies, so no direct access.
alter table public.buddy_invite_attempts enable row level security;
alter table public.buddy_invite_attempts force row level security;

create or replace function public.max_wrong_invite_codes_per_hour() returns int language sql immutable as $$ select 10 $$;

-- Links the caller with whoever made `invite_code`. Returns the new buddy's display name,
-- or null when the code is wrong or has expired.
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
  if (select count(*) from public.buddy_invite_attempts
      where user_id = me and attempted_at > now() - interval '1 hour') >= public.max_wrong_invite_codes_per_hour() then
    raise exception 'Too many wrong codes. Try again in an hour.';
  end if;
  select inviter into them from public.buddy_invites
    where code = upper(trim(invite_code)) and expires_at > now();
  if them is null then
    delete from public.buddy_invite_attempts where user_id = me and attempted_at < now() - interval '1 day';
    insert into public.buddy_invite_attempts (user_id) values (me);
    return null;
  end if;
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

revoke all on function public.accept_buddy_invite(text) from public, anon;
grant execute on function public.accept_buddy_invite(text) to authenticated;
