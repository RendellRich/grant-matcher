-- ETO's signed handoff (supabase/functions/eto-signin). Opening the matcher from Exceed the Odds' Owner/Admin page
-- signs in the person's ETO email and opens the full search results for 12 hours. It never changes the account's
-- plan: record_search() only says `full` for the search gate, and everything else that reads the plan (the saved
-- workspace, the weekly email, billing, Consultant clients) still reads public.accounts.
--
-- Both tables are server-only: row level security on, no policies, nothing granted to the browser roles. Only
-- the function (service role) writes them.

-- Each assertion's jti is burned once, so a copied assertion can't be used twice. The function deletes old rows.
create table public.eto_jti (
  jti text primary key check (length(jti) <= 64),
  burned_at timestamptz not null default now()
);
alter table public.eto_jti enable row level security;
revoke all on public.eto_jti from anon, authenticated;
create index eto_jti_burned_idx on public.eto_jti (burned_at);

-- Who has ETO access right now: one row per matcher account, renewed by each handoff.
create table public.eto_access (
  owner uuid primary key references auth.users (id) on delete cascade,
  expires_at timestamptz not null
);
alter table public.eto_access enable row level security;
revoke all on public.eto_access from anon, authenticated;

-- As the billing version, plus: a current ETO access row also opens the search gate.
create or replace function public.record_search(p_sig text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  acct public.accounts%rowtype;
  paid boolean;
  eto boolean;
  month_start timestamptz := date_trunc('month', now());
  seen boolean := false;
begin
  select * into acct from public.accounts where owner = (select auth.uid());
  if not found then
    return jsonb_build_object('full', false, 'reason', 'signed_out');
  end if;
  if p_sig is not null and length(p_sig) > 128 then
    raise exception 'search signature too long';
  end if;
  paid := acct.plan in ('pro', 'consultant') and acct.status in ('active', 'trialing', 'past_due');
  eto := exists (select 1 from public.eto_access where owner = acct.owner and expires_at > now());
  if p_sig is not null then
    select exists (
      select 1 from public.search_log
      where account_id = acct.id and sig = p_sig and ran_at >= month_start
    ) into seen;
  end if;
  if not seen then
    insert into public.search_log (account_id, sig) values (acct.id, p_sig);
  end if;
  return jsonb_build_object('full', paid or eto, 'plan', acct.plan, 'status', acct.status, 'repeat', seen);
end;
$$;
revoke execute on function public.record_search(text) from public, anon;
grant execute on function public.record_search(text) to authenticated;
