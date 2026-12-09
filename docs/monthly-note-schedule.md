# Monthly note: the schedule

**Applied on December 9, 2026.** The `monthly-note` job is scheduled in the Grant Matcher project (every ten minutes, active) and
`private.clean_lapsed()` now clears the monthly note data (`supabase/migrations/20261209120000_clean_lapsed_monthly.sql`). The
schedule is not in a migration on purpose: a migration that held `cron.schedule` would start the job the moment it was applied, so the
snippet below stays here. Until January 2, 2027 the job only remembers matches for accounts just turned on and sends nothing.
`supabase/migrations/20261204120000_opt_in_email.sql` writes the columns and functions the note needs.

## Order

1. **Apply `supabase/migrations/20261204120000_opt_in_email.sql` first, before the site change is merged and deployed** (`supabase db push`,
   your call). It sends nothing. If the site goes out first, the old `set_reminders` still answers a free account with "Deadline
   reminders come with Pro", and the new Email box shows that person only "Couldn't save that. Try again in a minute."
2. Build and deploy the `weekly-email` function (`npm run build:digest` in `web/`, then the usual deploy). It now also serves the
   monthly note at `?job=monthly`. Deploy `deadline-reminders` too (`npm run build:reminders`); free accounts' reminders ride on it.
3. Optional rehearsal, **before January 2, 2027 only**: set the function secret `EMAIL_DRY_RUN=1`, call the schedule's request once
   by hand, read the function's log (the `stale-guard monthly-note {...}` line has the counts), then remove the secret. A dry run
   calls no Resend and marks nothing sent, **but it is not read-only**: `take_monthly` (and `take_digest` for the weekly email)
   still run first and use up that account's month (or week). Never rehearse on live accounts after January 2, 2027, because that
   account would lose its note for the month. (A dry flag on the take functions would fix this; it was not built.)
4. Run the snippet below. Done December 9, 2026.

## Before the first send (January 2, 2027)

- [x] `private.clean_lapsed()` clears a lapsed account's monthly note data too (`monthly_profile`, `monthly_vector`,
  `monthly_seen`, `monthly_on`). Done December 9, 2026 (`20261209120000_clean_lapsed_monthly.sql`).
- [ ] Confirm the Privacy page text (Decision 0 / G5) before the first note goes.

## The snippet (already run on December 9, 2026; kept for re-creating the job)

```sql
-- Calls the weekly-email function's monthly job every ten minutes. Each call takes at most one account and returns at once when
-- nobody needs a look. Before January 2, 2027 (Eastern) it only remembers what matches for accounts just turned on and sends
-- nothing; the day is a constant in web/src/server/monthly.ts (MONTHLY_FIRST_SEND), and the function checks it, not the schedule.
-- The token is the weekly email's own, read at call time from private.job_tokens, so it never appears in the schedule.
select cron.schedule('monthly-note', '*/10 * * * *', $$
  select net.http_post(
    url := 'https://lthfecwgvpekrjjqszof.supabase.co/functions/v1/weekly-email?job=monthly',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-job-token', (select token::text from private.job_tokens where name = 'weekly-email')),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
$$);
```

To stop it: `select cron.unschedule('monthly-note');`

## What it costs and does

- Resend: one email per free account that opted in, once a month, from January 2, 2027. Resend is already the sender for the
  weekly email and reminders, so there is no new service. Free-plan Resend limits are Ren's to check against the number of opt-ins.
- A run that finds the export partly written is skipped (HTTP 503 and a `skipped` log line), like the weekly email.
- A note is sent only when at least one new Strong match passed the stale-data guard. Zero is not sent, and counts as that month's
  look, so the account is not retried until next month.

## Deadline reminders

No schedule change. `deadline-reminders` keeps its existing schedule (every ten minutes, 8 to 11 am Eastern). Free accounts that
turn reminders on appear in the same `due_reminders` list, capped at 3 grants.
