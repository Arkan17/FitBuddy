-- Email accounts: the app now downloads a user's data on a new phone, so the profile
-- needs every field the app keeps, including the enrolled program.

alter table public.profiles
  -- { "key": "lose_belly", "weeks": 12, "startDate": "2026-10-01" } or null
  add column program jsonb check (program is null or jsonb_typeof(program) = 'object');
