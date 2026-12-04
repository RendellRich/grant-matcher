-- M6. Apply this BEFORE the code that uses it is merged (docs/corrections.md, "Deploy order"). It only adds, so the
-- functions already deployed keep working after it runs.
--
-- 1. Corrections and removals asked from a funder's card ("Is this your organization?"), in the table that already
--    holds requests to take a posting down. Nothing acts on a row by itself: a person checks it, records who checked and
--    how (verified_by, verified_note), and edits data/suppressed.json by hand. Server-only, like submissions.
-- 2. A free account's one full "Funders to approach" sample.

alter table public.removal_requests
  add column request_type text not null default 'posting' check (request_type in ('posting', 'correction', 'hide_peers', 'removal')),
  add column org_name text check (length(org_name) between 2 and 200),
  add column ein text check (ein ~ '^[0-9]{9}$'),                          -- pre-filled from the card: proves nothing
  add column verified_by text check (length(verified_by) between 2 and 100),
  add column verified_note text check (length(verified_note) between 5 and 500),  -- how it was checked; no names or addresses
  alter column program_name drop not null,
  alter column org_website drop not null,
  alter column apply_url drop not null,
  add constraint removal_requests_fields check (
    case when request_type = 'posting' then program_name is not null and org_website is not null and apply_url is not null
         else org_name is not null end),
  -- A card's request can't be marked done without the record of the check.
  add constraint removal_requests_checked check (
    request_type = 'posting' or status <> 'done' or (verified_by is not null and verified_note is not null));

-- Restated so this file shows the lock itself: row level security on, no policies, nothing for the browser roles.
alter table public.removal_requests enable row level security;
revoke all on public.removal_requests from public, anon, authenticated;

-- Retention. The nightly job (20261202120000_funnel_retention.sql) already clears this table's ip_hash 90 days after a
-- request is sent and its contact_email 90 days after it is answered. It now also clears what a card's requester typed
-- (reason) 90 days after the answer. A posting's removal request keeps its reason. The rest of the job is unchanged.
create or replace function private.apply_retention()
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.search_log where ran_at < now() - interval '13 months';
  delete from public.submissions where status = 'pending' and created_at < now() - interval '60 days';
  delete from public.submissions where status = 'rejected' and coalesce(reviewer_note, '') not like 'removed:%';
  update public.submissions set ip_hash = '' where ip_hash <> '' and created_at < now() - interval '90 days';
  update public.removal_requests set ip_hash = '' where ip_hash <> '' and created_at < now() - interval '90 days';
  update public.submissions set contact_email = null where contact_email is not null and reviewed_at < now() - interval '90 days';
  update public.removal_requests set contact_email = null where contact_email is not null and reviewed_at < now() - interval '90 days';
  update public.removal_requests set reason = '' where request_type <> 'posting' and reason <> '' and reviewed_at < now() - interval '90 days';
end;
$$;
revoke execute on function private.apply_retention() from public, anon, authenticated;

-- The same lock and limits as before, now keeping the request type and the card's fields.
create or replace function public.insert_removal_request(p jsonb, p_ip_hash text)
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
  insert into public.removal_requests (request_type, org_name, ein, program_name, org_website, apply_url, contact_email, reason, ip_hash)
  values (coalesce(p->>'request_type', 'posting'), p->>'org_name', p->>'ein', p->>'program_name', p->>'org_website', p->>'apply_url',
          p->>'contact_email', coalesce(p->>'reason', ''), p_ip_hash);
  return 'ok';
end;
$$;
revoke execute on function public.insert_removal_request(jsonb, text) from public, anon, authenticated;
grant execute on function public.insert_removal_request(jsonb, text) to service_role;

-- ---------- the free sample ----------
-- One funder per account, as "ST:EIN", set once by the search function and never changed by it. The owner can read
-- their row (as before); the browser roles may update only accounts.name, so they can't reset it.
alter table public.accounts add column sample_prospect text check (sample_prospect ~ '^[A-Z]{2}:[0-9]{9}$');

-- The account's sample, claiming p_pick first when it has none. One statement, so two searches at once get one answer.
create function public.claim_sample_prospect(p_owner uuid, p_pick text default null)
returns text
language sql
security definer
set search_path = ''
as $$
  update public.accounts set sample_prospect = coalesce(sample_prospect, p_pick) where owner = p_owner returning sample_prospect;
$$;
revoke execute on function public.claim_sample_prospect(uuid, text) from public, anon, authenticated;
grant execute on function public.claim_sample_prospect(uuid, text) to service_role;
