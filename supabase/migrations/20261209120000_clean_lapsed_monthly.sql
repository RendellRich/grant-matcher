-- The lapsed-account clean-up also clears the monthly note's saved data (monthly_on, monthly_profile, monthly_vector,
-- monthly_seen). Same function as 20261208120000_free_workspace.sql plus the marked lines.
create or replace function private.clean_lapsed()
returns int language plpgsql security definer set search_path = '' as $$
declare
  ids uuid[];
begin
  select coalesce(array_agg(a.id), '{}') into ids from public.accounts a
  where a.plan = 'free' and a.plan_ended_at < now() - interval '1 year'
    and (exists (select 1 from public.profiles p where p.account_id = a.id
                   and not (a.free_sync_on and p.id = (select f.id from public.profiles f where f.account_id = a.id order by f.created_at, f.id limit 1)))
      or exists (select 1 from public.reminders r where r.account_id = a.id)
      or a.digest_profile is not null or a.digest_on or a.remind_on or a.digest_changed is not null
      or a.monthly_on or a.monthly_profile is not null);                                                    -- new
  if cardinality(ids) = 0 then return 0; end if;
  delete from public.profiles p using public.accounts a      -- their shortlists go with them
  where p.account_id = a.id and a.id = any (ids)
    and not (a.free_sync_on and p.id = (select f.id from public.profiles f where f.account_id = a.id order by f.created_at, f.id limit 1));
  delete from public.reminders where account_id = any (ids);
  update public.accounts set digest_on = false, digest_profile = null, digest_vector = null, digest_seen = null,
    digest_changed = null, remind_on = false,
    monthly_on = false, monthly_profile = null, monthly_vector = null, monthly_seen = null                  -- new
  where id = any (ids);
  return cardinality(ids);
end;
$$;
revoke execute on function private.clean_lapsed() from public, anon, authenticated;

