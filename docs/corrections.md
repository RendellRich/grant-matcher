# Corrections, removals and the free sample (M6)

## What visitors see

Every foundation card, every "Funders to approach" card and row, every grantee named on one ("Organizations like yours it funded"), every community foundation cycle, regional funder and United Way program, and every facts-only stub carries "Is this your organization? Ask for a correction or removal". Government and federal program cards, "Local funders to ask" (local governments) and funders' own postings (they have "Request removal of a posting") don't. Emails, CSV, calendar files and one-page summaries are not cards and carry no link.

The link opens `#/correct` with the name and EIN filled in. The request goes to the `post-grant` function (`kind: "listing"`) under the same limits as posting removals (2 an hour and 5 a day per caller, 300 a day for the site) and is stored as pending in `public.removal_requests`. It changes nothing on its own, and no email is sent either way.

## Reviewing requests (Ren)

The page and the Privacy page promise "within 10 business days". Aim for 7, so look at least weekly.

In `web/`, with the service key in your own environment, never in a file:

1. `npm run review-posted -- list-removals`
2. **Check that the sender speaks for the organization.** The EIN was filled in from the card and proves nothing, and the name is whatever they typed. Find the organization's own public website yourself (start from the EIN on ProPublica, or a search; don't use a link the sender gave). The contact email's domain should be that site's domain, or the site itself should say the same thing the request asks. If you can't tell, don't act: `npm run review-posted -- removal-dismiss <id>`.
3. Make the change by hand. Nothing writes `data/suppressed.json` for you.
   - Hide peer names and proof sentences (this also hides the how-to-apply text): add the funder's EIN to `eins`.
   - Remove a foundation: add its EIN to `rows`. Remove a hand-kept program: add its record id (`local-...`) to `rows`.
   - Correct a hand-kept program: edit `data/local-ST.json`. Foundation facts come from its IRS return and can't be rewritten here; the choices are to hide or remove.
   - A grantee asking to be taken off a funder's list: the request names the grantee and "listed under" the funder, with the funder's EIN. Grantee names can only be hidden funder by funder (`eins`). There is no switch that hides one grantee everywhere.
   `data/suppressed.json` is applied by the site export and the Streamlit workspace. It does not take names out of the public `data-latest` release files, the data snapshot in `data/`, or their git history: those still hold the funder's grant list as its IRS return gives it. Say so if the funder asks. Funders already saved to the private workspace keep the copy they were saved with.
4. Commit and merge the change. It takes effect at the next site build after the merge (`data/suppressed.json` is not one of the paths that starts a build; the Grants.gov refresh starts one twice a day).
5. Record the check: `npm run review-posted -- removal-done <id> "<who checked>" "<how it was checked>"`. The database refuses to mark a card request done without both. The note is kept with no end date: put no names of other people or email addresses in it, and don't copy the sender's text into it.
6. `npm run review-posted -- prune` as before. It keeps acted-on card requests as the record of each check; the nightly job still clears their contact email and typed reason (90 days after the answer) and address hash (90 days after sending).

## What is kept from a card request, and for how long

| What | Kept |
| --- | --- |
| Address hash (`ip_hash`) | Cleared 90 days after the request is sent (nightly job) |
| `contact_email` | Cleared 90 days after the answer (nightly job) |
| `reason`, the free text the sender typed | Cleared 90 days after the answer (nightly job) |
| `org_name`, `ein`, `request_type`, status and dates | Acted on: no end date, as the record of the check |
| `verified_by` (who checked) and `verified_note` (free text: how it was checked) | Acted on: no end date, with the same record |

A dismissed request is deleted by `prune` 60 days after it is closed, and an unanswered one 60 days after it is sent. `prune` is run by hand, so run it. A posting's removal request is not a card request: its reason goes when `prune` deletes the row.

## "Funders to approach" for free accounts

- Built in the `search` function (`web/src/server/prospects-preview.ts`). A free account gets every prospect's name, label, "Can we apply?" checks and filings link, plus one full card with proof and peers. A visitor gets none. The page says "1 of them in full" above the list and on the lock card only while the sample is on screen; the Plans view describes the plan and always says it. Paid accounts rank the full list in the browser, as before.
- Not behind `METER`, and uses no full grant. The list and the sample only add to what a free account saw before; the one thing taken away is the grantee names on some match cards (below). The wording on the lock card, meter and Plans view is in `web/src/plancopy.ts`.
- The sample is one funder per account, kept in `accounts.sample_prospect` as `ST:EIN`. The server picks it (the best fit that has a proof sentence and peers) the first time the account searches its own work, not an example. Later searches, new key words, new cities and other states don't change it.
- Limits: the one funder's proof and peers are ranked against the current search, so changing key words can bring up other grantees of that same funder. A different email address is a different account with its own sample. If a data refresh drops the funder from the list, the account sees "Your free sample isn't on this list." and gets no new one; to reset one by hand: `update public.accounts set sample_prospect = null where id = '...';`
- Match cards: a visitor's and a free account's foundation cards list their largest grants as before, but without the grantee names when that funder is also one to approach (in any state it gives in, whatever the profile's cities), except the claimed sample. Meter on or off, opened cards too. The card says "Grantee names are left out here". Amounts, places and purposes stay, and a purpose written on the return can itself mention an organization. A shortlisted copy of such a card keeps no grant list at all, so nothing blank is left after an upgrade. This is its own commit, so it can be reverted alone.
- A slim foundation file uploaded before this change is marked old (no `proof` field): no sample is claimed or drawn from it.
- The "Hide ones we can't apply for" filter is drawn only on full (paid) results.

## Deploy order

0. **Before merging, Ren re-approves the changed `docs/policies/privacy.md`** (gate G5: it covers new request data, and merging publishes it). Its effective date still says December 3, 2026: set it to the merge day, at merge.
1. **Before merging**, apply `supabase/migrations/20261206120000_corrections_and_sample.sql` (Supabase, SQL editor, once, the whole file). It only adds, so the live functions keep working. Check: `select column_name from information_schema.columns where table_name = 'removal_requests' and column_name in ('request_type', 'verified_by');` returns two rows, `select proname from pg_proc where proname = 'claim_sample_prospect';` returns one, and `select proname from pg_proc where proname = 'apply_retention' and prosrc like '%set reason%';` returns one.
2. Merge. The push redeploys the functions (Deploy functions) and the site (Deploy site); the site build also re-uploads the foundation files with the slim copy the sample needs.
3. Check both runs succeeded. Then send nothing to the live form just to test it unless you mean to review it.

What happens if the order slips, or one run is late:

- Site published before the functions: no "Funders to approach" section for free accounts (the page draws it only from the function's answer). The correction page says it couldn't take the request and gives the email address. The Plans view would mention the free sample, and the lock card the checks, before either is served.
- Functions deployed before the migration: card requests fail with the same email fallback, posting removals still work, and free accounts see the checks but "The free sample isn't available right now."
- Functions deployed before the new foundation files are uploaded: no sample is claimed or shown ("The free sample isn't available right now.") until they are. Nothing is used up.
