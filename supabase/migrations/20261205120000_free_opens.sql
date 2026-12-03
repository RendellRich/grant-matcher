-- The free plan's meter (M4, docs/billing.md "The meter"): the opens that count toward a free account's monthly limit.
-- An open that doesn't count (for example a dead link, a passed date or no open round) stores no row. Three columns and nothing else: the account, the month and the grant's cluster key (grantmatch/dedup.py,
-- docs/freshness.md). No grant text, title, profile or time of day. The owner may read their rows; only the search
-- function (service role) writes them, through free_opens_month(). Nothing is written while the METER switch is off.
create table public.free_opens (
  account_id uuid not null references public.accounts (id) on delete cascade,
  month date not null,
  grant_key text not null check (length(grant_key) between 1 and 200),
  primary key (account_id, month, grant_key)
);
alter table public.free_opens enable row level security;
revoke all on public.free_opens from public, anon, authenticated;
grant select on public.free_opens to authenticated;
create policy "Owners read their opens" on public.free_opens
  for select to authenticated using (account_id = (select private.my_account_id()));

-- This month's opened keys, after opening p_key when one is given and there is room. The month is decided here (US
-- Eastern), never by the caller. The account row is locked, so two presses at once can't both take the last place,
-- and a key already open is never counted twice. `spent` says this call used a place.
create function public.free_opens_month(p_owner uuid, p_limit int, p_key text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  acct uuid;
  this_month date := date_trunc('month', now() at time zone 'America/New_York')::date;
  keys text[];
  spent boolean := false;
begin
  select id into acct from public.accounts where owner = p_owner for update;
  if not found then
    raise exception 'no account';
  end if;
  select coalesce(array_agg(grant_key), '{}') into keys from public.free_opens where account_id = acct and month = this_month;
  if p_key is not null and not (p_key = any (keys)) and cardinality(keys) < p_limit then
    insert into public.free_opens (account_id, month, grant_key) values (acct, this_month, p_key);
    keys := keys || p_key;
    spent := true;
  end if;
  return jsonb_build_object('keys', to_jsonb(keys), 'spent', spent, 'resets', (this_month + interval '1 month')::date);
end;
$$;
revoke execute on function public.free_opens_month(uuid, int, text) from public, anon, authenticated;
grant execute on function public.free_opens_month(uuid, int, text) to service_role;

-- ---------- retention: this month and the one before ----------
-- Every day at 4:47 am UTC.
select cron.schedule('free-opens-retention', '47 4 * * *', $$
  delete from public.free_opens where month < date_trunc('month', now() at time zone 'America/New_York') - interval '1 month';
$$);
