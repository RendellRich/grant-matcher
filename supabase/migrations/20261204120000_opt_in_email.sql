-- Opt-in email (M3, after Ren's ruling of December 2, 2026). Every email is off until the person turns it on, and goes only
-- to a signed-up account.
--   * Free accounts: deadline reminders for up to 3 grants at a time (14 and 3 days before the earliest required step), and a
--     counts-only monthly note ("You have N new Strong matches"), first sent in January 2027 (web/src/server/monthly.ts).
--   * Pro and Consultant keep the weekly email and unlimited reminders; the weekly email gains "Changed on your shortlist".
-- Written to be reviewed and applied by hand. It schedules nothing: the monthly note's pg_cron job is a snippet in
-- docs/monthly-note-schedule.md, to be run only after this is applied and the functions are deployed.
--
-- What it changes:
--   accounts   monthly_on, monthly_profile, monthly_vector, monthly_seen, monthly_month, monthly_sent_at, monthly_taken_at, monthly_token,
--              digest_changed
--   reminders  own (the date is the person's or a required step's, not the source's close date), step (which step)
--   functions  free_reminder_cap, my_digest, set_reminders, due_reminders, take_digest, finish_digest (a third argument, now boolean),
--              digest_off, finish_client_digests (now boolean), clean_lapsed, and new set_monthly, take_monthly, finish_monthly, monthly_off

-- ---------- the free cap, in one place ----------
-- web/src/plancopy.ts FREE_REMINDER_CAP is the same number (web/test/optin-email.test.ts checks they agree).
create or replace function private.free_reminder_cap()
returns int language sql immutable set search_path = '' as $$ select 3 $$;
revoke execute on function private.free_reminder_cap() from public, anon, authenticated;

-- ---------- columns ----------
-- Every statement here can be run again: columns and indexes are "if not exists", constraints and triggers are dropped before
-- they are made, and a function whose return type changed is dropped first.
alter table public.accounts
  add column if not exists monthly_on boolean not null default false,          -- off until the person turns it on
  add column if not exists monthly_profile jsonb,                              -- the profile saved for the note; deleted when it is turned off
  add column if not exists monthly_vector real[],
  add column if not exists monthly_seen text[],                                -- Strong-match keys already counted; null means remember next run
  add column if not exists monthly_month text,                                 -- 'YYYY-MM' (Eastern) the account was last handled in: once a month
  add column if not exists monthly_sent_at timestamptz,                        -- when a note last went
  add column if not exists monthly_taken_at timestamptz,                       -- when the job last took it, so a failing account waits a day
  add column if not exists monthly_token uuid not null default gen_random_uuid(),  -- the monthly note's own turn-off link, so no other email's link turns it off
  add column if not exists digest_changed text[];                              -- changes on the shortlist already told in the weekly email (keys and kinds)
alter table public.accounts drop constraint if exists accounts_monthly_profile_size;
alter table public.accounts add constraint accounts_monthly_profile_size check (monthly_profile is null or length(monthly_profile::text) <= 20000);
alter table public.accounts drop constraint if exists accounts_monthly_vector_len;
alter table public.accounts add constraint accounts_monthly_vector_len check (monthly_vector is null or array_length(monthly_vector, 1) = 384);
create index if not exists accounts_monthly_due_idx on public.accounts (monthly_taken_at nulls first) where monthly_on;
create unique index if not exists accounts_monthly_token_idx on public.accounts (monthly_token);

alter table public.reminders
  add column if not exists own boolean not null default false,
  add column if not exists step text not null default '' check (length(step) <= 60);

-- Upgrading to a paid plan ends the monthly note (the weekly email takes its place) and deletes the profile saved for it.
create or replace function private.end_monthly_on_upgrade()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.monthly_on and private.paid(new.plan, new.status) then
    new.monthly_on := false; new.monthly_profile := null; new.monthly_vector := null; new.monthly_seen := null;
  end if;
  return new;
end;
$$;
revoke execute on function private.end_monthly_on_upgrade() from public, anon, authenticated;
drop trigger if exists accounts_end_monthly_on_upgrade on public.accounts;
create trigger accounts_end_monthly_on_upgrade before update of plan, status on public.accounts
  for each row execute function private.end_monthly_on_upgrade();

-- ---------- what the page shows about the account's email ----------
create or replace function public.my_digest()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce((select jsonb_build_object('on', a.digest_on, 'sent_at', a.digest_sent_at, 'profile', a.digest_profile,
      'reminders', a.remind_on, 'reminder_count', (select count(*) from public.reminders r where r.account_id = a.id),
      'plan', a.plan, 'mode', a.digest_mode,
      'paid', private.paid(a.plan, a.status),
      'reminder_cap', case when private.paid(a.plan, a.status) then null else private.free_reminder_cap() end,
      'monthly', a.monthly_on, 'monthly_profile', a.monthly_profile,
      'clients', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'label', p.label, 'on', p.digest_on,
          'ready', p.profile <> '{}'::jsonb) order by p.created_at, p.id), '[]'::jsonb)
        from public.profiles p where p.account_id = a.id))
    from public.accounts a where a.owner = (select auth.uid())), jsonb_build_object('on', false, 'reminders', false, 'monthly', false));
$$;

-- ---------- reminders: any account may turn them on; a free account keeps up to 3 ----------
-- A free account's set is cut to the 3 earliest dates, here and again when the job picks what to send (due_reminders).
create or replace function public.set_reminders(p_on boolean, p_items jsonb, p_id uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  acct public.accounts%rowtype;
  who text := coalesce(p_id::text, '');
  label text := '';
  is_paid boolean;
begin
  acct := private.my_account();
  if not p_on then
    update public.accounts set remind_on = false where id = acct.id;
    delete from public.reminders where account_id = acct.id;
    return public.my_digest();
  end if;
  is_paid := private.paid(acct.plan, acct.status);
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 300 then
    raise exception 'Send a list';
  end if;
  if p_id is not null then
    if not is_paid then raise exception 'Client reminders come with Consultant.'; end if;
    select x.label into label from public.profiles x where x.id = p_id and x.account_id = acct.id;
    if not found then raise exception 'That client isn''t on this account.'; end if;
  end if;
  update public.accounts set remind_on = true where id = acct.id;
  with incoming as (
    select distinct on (e->>'key') left(e->>'key', 200) as key, left(coalesce(e->>'title', ''), 300) as title,
      left(coalesce(e->>'url', ''), 500) as url, left(coalesce(e->>'source', ''), 10) as source,
      case when e->>'stage' = 'applying' then 'applying' else 'saved' end as stage, (e->>'due')::date as due,
      coalesce(e->>'own', '') = 'true' as own, left(coalesce(e->>'step', ''), 60) as step
    from jsonb_array_elements(p_items) e
    where e->>'key' is not null and coalesce(e->>'due', '') ~ '^\d{4}-\d{2}-\d{2}$'
  ), kept as (
    select * from incoming order by due, key
    limit (case when is_paid then 300 else private.free_reminder_cap() end)
  ), gone as (
    delete from public.reminders r where r.account_id = acct.id and r.client = who and r.key not in (select key from kept)
  )
  insert into public.reminders (account_id, client, client_label, key, title, url, source, stage, due, own, step)
  select acct.id, who, coalesce(label, ''), key, title, url, source, stage, due, own, step from kept
  on conflict (account_id, client, key) do update set client_label = excluded.client_label, title = excluded.title,
    url = excluded.url, source = excluded.source, stage = excluded.stage, due = excluded.due, own = excluded.own, step = excluded.step,
    sent14 = case when public.reminders.due = excluded.due then public.reminders.sent14 else false end,
    sent3 = case when public.reminders.due = excluded.due then public.reminders.sent3 else false end;
  return public.my_digest();
end;
$$;

-- For the reminder job: the accounts with a reminder to send today (Eastern time). Every account that turned reminders on, not only
-- paid ones; an account that is not paid is held to the cap, counting only dates still ahead, earliest first.
create or replace function public.due_reminders(p_limit int default 25)
returns jsonb language sql stable security definer set search_path = '' as $$
  with today as (select (now() at time zone 'America/New_York')::date as d),
  ranked as (
    select r.*, r.due - (select d from today) as days, private.paid(a.plan, a.status) as paid,
      row_number() over (partition by r.account_id order by r.due, r.client, r.key) as n
    from public.reminders r join public.accounts a on a.id = r.account_id
    where a.remind_on and r.due >= (select d from today)
  ), due as (
    select * from ranked
    where (paid or n <= private.free_reminder_cap())
      and ((not sent14 and days between 4 and 14) or (not sent3 and days between 0 and 3))
  ), accts as (
    select account_id from due group by account_id order by min(days) limit greatest(1, least(p_limit, 100))
  )
  select coalesce(jsonb_agg(jsonb_build_object('account_id', a.id, 'email', u.email, 'token', a.digest_token,
    'paid', private.paid(a.plan, a.status),
    'items', (select jsonb_agg(jsonb_build_object('key', d.key, 'client', d.client, 'client_label', d.client_label,
      'title', d.title, 'url', d.url, 'source', d.source, 'stage', d.stage, 'due', d.due, 'days', d.days,
      'own', d.own, 'step', d.step) order by d.days)
      from due d where d.account_id = a.id))), '[]'::jsonb)
  from accts x join public.accounts a on a.id = x.account_id join auth.users u on u.id = a.owner;
$$;

-- ---------- the weekly email: "Changed on your shortlist" ----------
-- Pro: also the saved shortlist (key, title, link, the close date it had when saved) and the changes already told.
create or replace function public.take_digest()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  row jsonb;
begin
  with due as (
    select a.id from public.accounts a
    where a.digest_on and a.plan in ('pro', 'consultant') and a.status in ('active', 'trialing', 'past_due')
      and (a.digest_sent_at is null or a.digest_sent_at < now() - interval '7 days')
    order by a.digest_sent_at nulls first limit 1 for update skip locked
  ), took as (
    update public.accounts a set digest_sent_at = now() from due where a.id = due.id
    returning a.id, a.owner, a.plan, a.digest_mode, a.digest_profile, a.digest_vector, a.digest_seen, a.digest_token, a.digest_changed
  )
  select jsonb_build_object('id', t.id, 'email', u.email, 'profile', t.digest_profile, 'vector', t.digest_vector,
    'seen', t.digest_seen, 'token', t.digest_token, 'mode', t.digest_mode,
    'clients', case when t.plan = 'consultant' then (
      select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'label', p.label, 'profile', p.profile, 'vector', p.vector,
        'seen', p.digest_seen) order by p.created_at, p.id), '[]'::jsonb)
      from public.profiles p where p.account_id = t.id and p.digest_on and p.profile <> '{}'::jsonb) end,
    'changed', t.digest_changed,
    'shortlist', case when t.plan = 'pro' then (
      select coalesce(jsonb_agg(jsonb_build_object('key', s.match_key, 'title', left(coalesce(s.snapshot->>'title', ''), 300),
          'url', left(coalesce(s.snapshot->>'url', ''), 500),
          'saved_close', case when coalesce(s.snapshot->>'sortClose', '') ~ '^\d+(\.\d+)?$'
            then to_char(to_timestamp((s.snapshot->>'sortClose')::double precision / 1000) at time zone 'America/New_York', 'YYYY-MM-DD') end)
        order by s.position, s.match_key), '[]'::jsonb)
      from (select x.* from public.shortlist_items x
            where x.profile_id = (select f.id from public.profiles f where f.account_id = t.id order by f.created_at, f.id limit 1)
              and x.stage in ('saved', 'applying')
            order by x.position, x.match_key limit 300) s) end)
  into row from took t join auth.users u on u.id = t.owner;
  return row;
end;
$$;

-- After a run: what the account has now been sent (p_seen), and the changes told or found (p_changed; null leaves them as they were).
-- Returns whether it saved, not void: the email job reads every reply as JSON and a void function replies with nothing
-- (20261119234000_finish_digest_returns_boolean.sql fixed exactly that; web/test/optin-email.test.ts answers like PostgREST does).
drop function if exists public.finish_digest(uuid, text[]);
drop function if exists public.finish_digest(uuid, text[], text[]);
create function public.finish_digest(p_id uuid, p_seen text[], p_changed text[] default null)
returns boolean language sql security definer set search_path = '' as $$
  with done as (update public.accounts set digest_seen = p_seen, digest_changed = coalesce(p_changed, digest_changed)
    where id = p_id and digest_on returning 1)
  select exists (select 1 from done);
$$;
revoke execute on function public.finish_digest(uuid, text[], text[]) from public, anon, authenticated;
grant execute on function public.finish_digest(uuid, text[], text[]) to service_role;

create or replace function public.digest_off(p_token uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  acct uuid;
begin
  update public.accounts set digest_on = false, digest_profile = null, digest_vector = null, digest_seen = null, digest_changed = null
    where digest_token = p_token and digest_on returning id into acct;
  if acct is null then return false; end if;
  update public.profiles set digest_on = false, digest_seen = null where account_id = acct;
  return true;
end;
$$;

-- ---------- the monthly note (accounts that are not paid) ----------
-- Turns the monthly note on for this profile, or off (which deletes the saved profile). Not for paid accounts, which have the weekly email.
create or replace function public.set_monthly(p_profile jsonb, p_vector real[], p_on boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  acct public.accounts%rowtype;
begin
  acct := private.my_account();
  if not p_on then
    update public.accounts set monthly_on = false, monthly_profile = null, monthly_vector = null, monthly_seen = null where id = acct.id;
    return public.my_digest();
  end if;
  if private.paid(acct.plan, acct.status) then raise exception 'Your plan has the weekly email instead of the monthly note.'; end if;
  if p_profile is null or jsonb_typeof(p_profile) <> 'object' or length(p_profile::text) > 20000 then raise exception 'Send a profile'; end if;
  if p_vector is not null and array_length(p_vector, 1) <> 384 then raise exception 'Bad vector'; end if;
  -- monthly_month is kept, so turning it off and on again does not bring a second note in the same month.
  update public.accounts set monthly_on = true, monthly_profile = p_profile, monthly_vector = p_vector,
    monthly_seen = null, monthly_taken_at = null where id = acct.id;
  return public.my_digest();
end;
$$;
revoke execute on function public.set_monthly(jsonb, real[], boolean) from public, anon;
grant execute on function public.set_monthly(jsonb, real[], boolean) to authenticated;

-- For the email job: one account that needs a look. An account just turned on (monthly_seen null) is taken at any time, to remember
-- what matches now. An account that already remembers is taken only when p_can_send (the first-send day has come) and its note
-- has not been handled this calendar month; taking it marks the month, so a failing account waits until next month.
create or replace function public.take_monthly(p_can_send boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  cur text := to_char(now() at time zone 'America/New_York', 'YYYY-MM');
  row jsonb;
begin
  with due as (
    select a.id, a.monthly_month as last_month from public.accounts a
    where a.monthly_on and a.monthly_profile is not null and not private.paid(a.plan, a.status)
      and (a.monthly_taken_at is null or a.monthly_taken_at < now() - interval '1 day')
      and (a.monthly_seen is null or (p_can_send and a.monthly_month is distinct from cur))
    order by a.monthly_taken_at nulls first limit 1 for update skip locked
  ), took as (
    update public.accounts a set monthly_taken_at = now(),
      monthly_month = case when a.monthly_seen is not null then cur else a.monthly_month end
    from due where a.id = due.id
    returning a.id, a.owner, a.monthly_profile, a.monthly_vector, a.monthly_seen, a.monthly_token, due.last_month
  )
  select jsonb_build_object('id', t.id, 'email', u.email, 'profile', t.monthly_profile, 'vector', t.monthly_vector,
    'seen', t.monthly_seen, 'token', t.monthly_token, 'last_month', t.last_month)
  into row from took t join auth.users u on u.id = t.owner;
  return row;
end;
$$;

-- After the job looked at an account: what it now remembers, and whether a note went.
-- Returns whether it saved (boolean, not void: see finish_digest).
drop function if exists public.finish_monthly(uuid, text[], boolean);
create function public.finish_monthly(p_id uuid, p_seen text[], p_sent boolean)
returns boolean language sql security definer set search_path = '' as $$
  with done as (update public.accounts set monthly_seen = p_seen, monthly_sent_at = case when p_sent then now() else monthly_sent_at end
    where id = p_id and monthly_on returning 1)
  select exists (select 1 from done);
$$;

-- The note's turn-off link and mail apps' one-click (RFC 8058): the note's own token (monthly_token), so the weekly email's or
-- the reminders' link does not turn it off. Safe to call again: the second call finds it off.
-- (The weekly email's and the reminders' links still share accounts.digest_token, because links already sent carry it.)
create or replace function public.monthly_off(p_token uuid)
returns boolean language sql security definer set search_path = '' as $$
  with off as (update public.accounts set monthly_on = false, monthly_profile = null, monthly_vector = null, monthly_seen = null
    where monthly_token = p_token and monthly_on returning 1) select exists (select 1 from off);
$$;

-- The Consultant weekly email's save was void too, so its reply failed to parse and the clients' sent keys were never kept.
drop function if exists public.finish_client_digests(uuid, jsonb);
create function public.finish_client_digests(p_id uuid, p_seen jsonb)
returns boolean language sql security definer set search_path = '' as $$
  with done as (update public.profiles p set digest_seen = array(select jsonb_array_elements_text(p_seen -> p.id::text))
    where p.account_id = p_id and p.digest_on and p_seen ? p.id::text returning 1)
  select exists (select 1 from done);
$$;
revoke execute on function public.finish_client_digests(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.finish_client_digests(uuid, jsonb) to service_role;

revoke execute on function public.take_monthly(boolean) from public, anon, authenticated;
revoke execute on function public.finish_monthly(uuid, text[], boolean) from public, anon, authenticated;
revoke execute on function public.monthly_off(uuid) from public, anon, authenticated;
grant execute on function public.take_monthly(boolean) to service_role;
grant execute on function public.finish_monthly(uuid, text[], boolean) to service_role;
grant execute on function public.monthly_off(uuid) to service_role;

-- ---------- lapsed accounts: also forget what the weekly email told ----------
create or replace function private.clean_lapsed()
returns int language plpgsql security definer set search_path = '' as $$
declare
  ids uuid[];
begin
  select coalesce(array_agg(a.id), '{}') into ids from public.accounts a
  where a.plan = 'free' and a.plan_ended_at < now() - interval '1 year'
    and (exists (select 1 from public.profiles p where p.account_id = a.id)
      or exists (select 1 from public.reminders r where r.account_id = a.id)
      or a.digest_profile is not null or a.digest_on or a.remind_on or a.digest_changed is not null);
  if cardinality(ids) = 0 then return 0; end if;
  delete from public.profiles where account_id = any (ids);      -- their shortlists go with them
  delete from public.reminders where account_id = any (ids);
  update public.accounts set digest_on = false, digest_profile = null, digest_vector = null, digest_seen = null,
    digest_changed = null, remind_on = false where id = any (ids);
  return cardinality(ids);
end;
$$;
