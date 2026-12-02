-- "Post your grant": what funders and companies send through the post-grant function (supabase/functions/post-grant).
-- Server-only, like eto_jti: row level security on, no policies, and every privilege taken from the browser roles, so the
-- site, a signed-in account and anyone holding the public key can neither read nor write it. Only the function (service
-- role) inserts, and only the review script (web/scripts/review-submissions.ts, service role from the owner's own
-- environment) reads, approves or rejects. contact_email and ip_hash never leave the table: the export lists approved
-- rows by an explicit field list (web/src/posting.ts).

create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  org_name text not null check (length(org_name) between 2 and 120),
  org_website text not null check (length(org_website) between 10 and 300),
  program_name text not null check (length(program_name) between 3 and 140),
  funds text not null check (length(funds) between 20 and 1200),
  who_can_apply text not null check (length(who_can_apply) between 10 and 600),
  org_types text[] not null default '{}' check (cardinality(org_types) <= 12),
  states text[] not null default '{}' check (cardinality(states) <= 60),
  counties text not null default '' check (length(counties) <= 300),
  award_min integer check (award_min is null or award_min between 0 and 1000000000),
  award_max integer check (award_max is null or award_max between 0 and 1000000000),
  deadline date,
  rolling boolean not null default false,
  apply_url text not null check (length(apply_url) between 10 and 400),
  support_kind text not null check (support_kind in ('grant', 'sponsorship', 'in_kind', 'other')),
  contact_email text not null check (length(contact_email) between 6 and 254),   -- for the Grant Matcher team only; never shown, and posting sends it no email
  flags text[] not null default '{}',                                           -- why a person should look twice, e.g. host_mismatch
  ip_hash text not null check (length(ip_hash) <= 64),                          -- keyed hash, for the rate limit only
  reviewed_at timestamptz,
  reviewer_note text check (reviewer_note is null or length(reviewer_note) <= 500),
  check (rolling or deadline is not null),
  check (award_min is null or award_max is null or award_min <= award_max)
);

alter table public.submissions enable row level security;
revoke all on public.submissions from public, anon, authenticated;

create index submissions_ip_idx on public.submissions (ip_hash, created_at);
create index submissions_status_idx on public.submissions (status, created_at);

-- The only way a row gets in. It counts and inserts under one lock, so parallel posts cannot all read "under the limit".
-- Limits match web/src/posting.ts RATE: 2 an hour and 5 a day per caller, 300 a day for the site. The same program (apply
-- link and name) already waiting, approved or taken down after approval is dropped quietly. Returns ok, ip, site or dup. Only the service role runs it.
create function public.insert_submission(p jsonb, p_ip_hash text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('submissions'));
  if (select count(*) from public.submissions where created_at > now() - interval '1 day') >= 300 then return 'site'; end if;
  if (select count(*) from public.submissions where ip_hash = p_ip_hash and created_at > now() - interval '1 hour') >= 2
     or (select count(*) from public.submissions where ip_hash = p_ip_hash and created_at > now() - interval '1 day') >= 5 then return 'ip'; end if;
  if exists (select 1 from public.submissions where apply_url = p->>'apply_url' and program_name = p->>'program_name' and (status in ('pending', 'approved') or (status = 'rejected' and reviewer_note like 'removed:%'))) then return 'dup'; end if;
  insert into public.submissions (org_name, org_website, program_name, funds, who_can_apply, org_types, states, counties, award_min, award_max,
                                  deadline, rolling, apply_url, support_kind, contact_email, flags, ip_hash)
  values (p->>'org_name', p->>'org_website', p->>'program_name', p->>'funds', p->>'who_can_apply',
          coalesce(array(select jsonb_array_elements_text(p->'org_types')), '{}'), coalesce(array(select jsonb_array_elements_text(p->'states')), '{}'),
          coalesce(p->>'counties', ''), (p->>'award_min')::integer, (p->>'award_max')::integer, (p->>'deadline')::date,
          coalesce((p->>'rolling')::boolean, false), p->>'apply_url', p->>'support_kind', p->>'contact_email',
          coalesce(array(select jsonb_array_elements_text(p->'flags')), '{}'), p_ip_hash);
  return 'ok';
end;
$$;
revoke execute on function public.insert_submission(jsonb, text) from public, anon, authenticated;
grant execute on function public.insert_submission(jsonb, text) to service_role;

-- A funder's request to take its posting down, sent through the same function (it sends no email). Server-only like submissions;
-- a person reads it with the review script and removes the posting. Same lock and limits, with its own site cap, so a flood of postings can't crowd out a funder's takedown request.
create table public.removal_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending', 'done', 'dismissed')),
  program_name text not null check (length(program_name) between 3 and 140),
  org_website text not null check (length(org_website) between 10 and 400),
  apply_url text not null check (length(apply_url) between 10 and 400),
  contact_email text not null check (length(contact_email) between 6 and 254),   -- team only; never shown, and a removal request sends it no email
  reason text not null default '' check (length(reason) <= 300),
  ip_hash text not null check (length(ip_hash) <= 64),
  reviewed_at timestamptz
);
alter table public.removal_requests enable row level security;
revoke all on public.removal_requests from public, anon, authenticated;
create index removal_requests_ip_idx on public.removal_requests (ip_hash, created_at);

create function public.insert_removal_request(p jsonb, p_ip_hash text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('removal_requests'));
  if (select count(*) from public.removal_requests where created_at > now() - interval '1 day') >= 300 then return 'site'; end if;
  if (select count(*) from public.removal_requests where ip_hash = p_ip_hash and created_at > now() - interval '1 hour') >= 2
     or (select count(*) from public.removal_requests where ip_hash = p_ip_hash and created_at > now() - interval '1 day') >= 5 then return 'ip'; end if;
  insert into public.removal_requests (program_name, org_website, apply_url, contact_email, reason, ip_hash)
  values (p->>'program_name', p->>'org_website', p->>'apply_url', p->>'contact_email', coalesce(p->>'reason', ''), p_ip_hash);
  return 'ok';
end;
$$;
revoke execute on function public.insert_removal_request(jsonb, text) from public, anon, authenticated;
grant execute on function public.insert_removal_request(jsonb, text) to service_role;
