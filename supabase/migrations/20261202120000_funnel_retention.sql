-- Funnel counts and the retention caps that need no email (docs/data-inventory.md).
--
-- funnel_daily holds one number per day per event: no account, IP address, URL, state or source. Events are named
-- in supabase/functions/_shared/funnel.ts. Server-only: row level security on, no policies, nothing granted to the
-- browser roles. Only the search, billing and stripe-webhook functions (service role) add to it, through bump_funnel().
create table public.funnel_daily (
  day date not null default current_date,
  event text not null check (length(event) between 1 and 60),
  count bigint not null default 0,
  primary key (day, event)
);
alter table public.funnel_daily enable row level security;
revoke all on public.funnel_daily from public, anon, authenticated;

create function public.bump_funnel(p_event text)
returns void language sql security definer set search_path = '' as $$
  insert into public.funnel_daily as f (event, count) values (p_event, 1)
  on conflict (day, event) do update set count = f.count + 1;
$$;
revoke execute on function public.bump_funnel(text) from public, anon, authenticated;
grant execute on function public.bump_funnel(text) to service_role;

-- ---------- retention ----------
-- A funder's contact email can now be cleared. The length check still applies to any value that is there.
alter table public.submissions alter column contact_email drop not null;
alter table public.removal_requests alter column contact_email drop not null;

-- search_log: 13 months. Submission and removal-request caller hashes: 90 days after they were sent. Contact
-- emails: 90 days after the posting was approved or rejected, or the removal request answered. No funder can opt in
-- to email yet; the change that adds opt-in (M3) must keep an opted-in funder's address until 90 days after the
-- listing closes or after they unsubscribe.
-- The posting rules also say rejected postings, and ones nobody reviewed within 60 days, are deleted. A posting
-- taken down after approval (note "removed:") stays, so the same program can't be posted again.
create function private.apply_retention()
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.search_log where ran_at < now() - interval '13 months';
  delete from public.submissions where status = 'pending' and created_at < now() - interval '60 days';
  delete from public.submissions where status = 'rejected' and coalesce(reviewer_note, '') not like 'removed:%';
  update public.submissions set ip_hash = '' where ip_hash <> '' and created_at < now() - interval '90 days';
  update public.removal_requests set ip_hash = '' where ip_hash <> '' and created_at < now() - interval '90 days';
  update public.submissions set contact_email = null where contact_email is not null and reviewed_at < now() - interval '90 days';
  update public.removal_requests set contact_email = null where contact_email is not null and reviewed_at < now() - interval '90 days';
end;
$$;
revoke execute on function private.apply_retention() from public, anon, authenticated;

-- Every day at 4:37 am UTC.
select cron.schedule('apply-retention', '37 4 * * *', $$ select private.apply_retention(); $$);
