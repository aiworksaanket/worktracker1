-- Lock profiles.role against changes from authenticated application sessions.
--
-- Intentional product model is unchanged: every authenticated teammate may still
-- perform operational work. This only prevents mutating the role column via the
-- anon/authenticated Supabase client.
--
-- Still allowed to change role:
--   • service_role API key
--   • SQL Editor / postgres (no JWT / auth.uid() is null)
--   • Explicit opt-in: set local app.allow_profile_role_change = 'true';
--
-- full_name (and other non-role columns) remain updatable under existing RLS.

create or replace function public.prevent_profile_role_change_from_app()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  jwt_role text;
begin
  if new.role is not distinct from old.role then
    return new;
  end if;

  -- Controlled SQL / migrations
  if current_setting('app.allow_profile_role_change', true) = 'true' then
    return new;
  end if;

  jwt_role := coalesce(auth.jwt() ->> 'role', '');

  -- Supabase service_role key (bypasses RLS; must still pass this trigger)
  if jwt_role = 'service_role' then
    return new;
  end if;

  -- SQL Editor / dashboard SQL as postgres (no end-user JWT)
  if auth.uid() is null and jwt_role = '' then
    return new;
  end if;

  raise exception 'profiles.role cannot be changed from the application session'
    using errcode = '42501';
end;
$$;

drop trigger if exists trg_prevent_profile_role_change_from_app on public.profiles;
create trigger trg_prevent_profile_role_change_from_app
  before update on public.profiles
  for each row
  execute function public.prevent_profile_role_change_from_app();

-- Defense in depth: authenticated role may UPDATE full_name only.
revoke update on table public.profiles from authenticated;
grant update (full_name) on table public.profiles to authenticated;
