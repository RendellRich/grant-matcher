-- Free accounts can save one profile and its shortlist to the account (Ren, December 8, 2026). Saving stays opt-in for them
-- (off until they turn it on); paid accounts keep exactly what they had. Client profiles stay Consultant-only. Email is not
-- touched: the weekly email stays paid, and free keeps its capped reminders and monthly note (20261204120000_opt_in_email.sql).
-- Written to be reviewed and applied by hand, before the site change that shows free accounts "Save to my account".
--
-- Why a second flag. accounts.sync_on defaults to true and every existing row, free ones included, already holds true, so it
-- can't tell a free account that chose saving from one that never chose. free_sync_on is that choice, false until made.
--   * Which flag counts: a paid plan reads sync_on (default on, as before); any other account reads free_sync_on (default off).
--   * set_sync writes both, so a choice the person made carries across plan changes.
--   * Downgrade (paid to free): an account that never chose stops saving; nothing is deleted. Its saved profiles stay, and the
--     one-year clean-up in clean_lapsed still applies to them. A free account sees and writes only its first profile; any
--     other client profiles stay on the account, unseen, until that clean-up or until the person upgrades again.
--   * Upgrade (free to paid): sync_on is on unless the person turned saving off, so a free account that saved keeps saving, and
--     one that never chose starts saving the way every paid account always has.
--   * clean_lapsed keeps the first profile of a lapsed account that turned saving on as a free account, since free saving is now
--     part of the Free plan; everything else it deleted before it still deletes.
--
-- What it changes:
--   accounts   free_sync_on
--   grants     select, insert, update and delete on profiles and shortlist_items revoked from anon and authenticated
--   functions  new private.saving_on; private.workspace_profile, public.my_workspace, public.set_sync, public.rename_client,
--              public.delete_client, private.clean_lapsed (latest definitions: 20261120180000_client_profiles.sql and
--              20261204120000_opt_in_email.sql). save_profile and save_shortlist are unchanged: they call workspace_profile.

alter table public.accounts add column if not exists free_sync_on boolean not null default false;

-- Whether this account saves to the account now: a paid plan's own setting, or the free account's choice.
create or replace function private.saving_on(a public.accounts)
returns boolean language sql stable set search_path = '' as $$
  select case when private.paid(a.plan, a.status) then a.sync_on else a.free_sync_on end;
$$;
revoke execute on function private.saving_on(public.accounts) from public, anon, authenticated;

-- Whether the account may open profiles other than its first (a paid Consultant plan).
create or replace function private.has_clients(a public.accounts)
returns boolean language sql stable set search_path = '' as $$
  select private.paid(a.plan, a.status) and a.plan = 'consultant';
$$;
revoke execute on function private.has_clients(public.accounts) from public, anon, authenticated;

-- The profile to read or write: p_id when it is one of the account's and the plan has clients, else the first one (made the
-- first time). Any account may save now; null when saving is off. Free and Pro only ever reach the first profile.
create or replace function private.workspace_profile(p_owner uuid, p_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  acct public.accounts%rowtype;
  pid uuid;
  first_pid uuid;
begin
  select * into acct from public.accounts where owner = p_owner for update;
  if not found then raise exception 'no account'; end if;
  if not private.saving_on(acct) then return null; end if;
  select id into first_pid from public.profiles where account_id = acct.id order by created_at, id limit 1;
  if p_id is not null then
    select id into pid from public.profiles where id = p_id and account_id = acct.id;
    if pid is null then raise exception 'That client isn''t on this account.'; end if;
    if pid <> first_pid and not private.has_clients(acct) then raise exception 'Client profiles come with Consultant.'; end if;
    return pid;
  end if;
  if first_pid is null then insert into public.profiles (account_id) values (acct.id) returning id into first_pid; end if;
  return first_pid;
end;
$$;
revoke execute on function private.workspace_profile(uuid, uuid) from public, anon, authenticated;

-- What the page loads. 'on' is whether this account saves now (see saving_on). Without clients the profile list is only the
-- first profile and p_id is ignored, so a free or Pro account doesn't load or save a former Consultant's other clients here
-- (my_digest still lists their ids and names for the email box). 'free_saving' tells the page this version is applied: a page
-- that finds it missing treats a free account as not saving, since the older function says 'on' for every free account.
create or replace function public.my_workspace(p_id uuid default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce((
    select jsonb_build_object('paid', private.paid(a.plan, a.status), 'plan', a.plan, 'on', private.saving_on(a), 'free_saving', true,
      'profiles', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'label', x.label) order by x.created_at, x.id)
        from (select * from public.profiles y where y.account_id = a.id order by y.created_at, y.id
              limit case when private.has_clients(a) then null else 1 end) x), '[]'::jsonb),
      'id', p.id, 'profile', nullif(p.profile, '{}'::jsonb), 'vector', p.vector, 'updated_at', p.updated_at,
      'version', coalesce(p.shortlist_version, 0), 'shortlist', case when p.id is null then null else private.shortlist_of(p.id) end)
    from public.accounts a
    left join lateral (
      select * from public.profiles x where x.account_id = a.id
      order by (private.has_clients(a) and x.id = p_id) desc, x.created_at, x.id limit 1
    ) p on true
    where a.owner = (select auth.uid())), jsonb_build_object('paid', false, 'on', false));
$$;

-- Turns saving on, or off (deleting the saved profiles and their shortlists), for any account. Both flags follow the choice.
-- Turning it off deletes only what the account can see. With clients (or with one profile) that is every profile. Without
-- clients but with more than one (a former Consultant on Free or Pro), the first profile is emptied, not deleted: it stays
-- first, so turning saving on again never opens another client's profile and shortlist, and the unseen clients stay as they
-- were for clean_lapsed or a new paid plan. "First" is by created_at, id here and everywhere else.
create or replace function public.set_sync(p_on boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  acct public.accounts%rowtype;
  first_pid uuid;
begin
  acct := private.my_account();
  update public.accounts set sync_on = p_on, free_sync_on = p_on where id = acct.id;
  if not p_on then
    if private.has_clients(acct) or (select count(*) from public.profiles where account_id = acct.id) <= 1 then
      delete from public.profiles where account_id = acct.id;
    else
      select id into first_pid from public.profiles where account_id = acct.id order by created_at, id limit 1;
      delete from public.shortlist_items where profile_id = first_pid;
      delete from public.match_runs where profile_id = first_pid;
      update public.profiles set profile = '{}'::jsonb, vector = null, updated_at = now(),
        shortlist_version = shortlist_version + 1, digest_on = false, digest_seen = null where id = first_pid;
    end if;
  end if;
  return public.my_workspace();
end;
$$;

-- Renaming and deleting clients are Consultant's too. With the table grants revoked at the end of this file, these functions
-- are the only way a signed-in person reaches a profile, so a free or Pro account can't read or change clients it can't see.
create or replace function public.rename_client(p_id uuid, p_label text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  acct public.accounts%rowtype;
  name text := left(btrim(coalesce(p_label, '')), 120);
begin
  acct := private.my_account();
  if not private.has_clients(acct) then raise exception 'Client profiles come with Consultant.'; end if;
  if name = '' then raise exception 'Name the client.'; end if;
  update public.profiles set label = name where id = p_id and account_id = acct.id;
  if not found then raise exception 'That client isn''t on this account.'; end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.delete_client(p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  acct public.accounts%rowtype;
begin
  acct := private.my_account();
  if not private.has_clients(acct) then raise exception 'Client profiles come with Consultant.'; end if;
  if (select count(*) from public.profiles where account_id = acct.id) <= 1 then
    raise exception 'Keep at least one client.';
  end if;
  delete from public.profiles where id = p_id and account_id = acct.id;
  if not found then raise exception 'That client isn''t on this account.'; end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- Lapsed accounts, a year after the paid plan ended: as in 20261204120000_opt_in_email.sql, except that an account saving as a
-- free account keeps its first profile and shortlist (the one the Free plan saves).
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
      or a.digest_profile is not null or a.digest_on or a.remind_on or a.digest_changed is not null);
  if cardinality(ids) = 0 then return 0; end if;
  delete from public.profiles p using public.accounts a      -- their shortlists go with them
  where p.account_id = a.id and a.id = any (ids)
    and not (a.free_sync_on and p.id = (select f.id from public.profiles f where f.account_id = a.id order by f.created_at, f.id limit 1));
  delete from public.reminders where account_id = any (ids);
  update public.accounts set digest_on = false, digest_profile = null, digest_vector = null, digest_seen = null,
    digest_changed = null, remind_on = false where id = any (ids);
  return cardinality(ids);
end;
$$;
revoke execute on function private.clean_lapsed() from public, anon, authenticated;

-- ---------- profiles and shortlists only through the functions ----------
-- The accounts migration granted signed-in people select, insert, update and delete on these tables, checked only by owner,
-- so the REST API could write a profile with saving off, or read, rename or delete a former Consultant's unseen clients.
-- Nothing in the site or the functions uses the tables directly: every read and write goes through the security definer
-- functions above (my_workspace, save_profile, save_shortlist, set_sync, add_client, rename_client, delete_client, my_digest,
-- save_client_digest, set_reminders), which run as their owner and are not affected. The service role is not affected.
revoke select, insert, update, delete on public.profiles, public.shortlist_items from anon, authenticated;
