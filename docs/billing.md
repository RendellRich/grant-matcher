# Billing, plans, the weekly email and deadline reminders

How paid plans work, where each piece lives, and how it runs on real payments.
Nothing secret is in this file or anywhere in the repository.

## The pieces

| Piece | Where | What it does |
| --- | --- | --- |
| Plans on the page | `web/src/app.tsx`, `web/src/access.ts`, `web/src/plansview.tsx`, `web/src/plancopy.ts` | Upgrade and Manage plan buttons, `?upgrade=pro` links, the payment step (nothing goes to Stripe until Go to payment is pressed), the Plans view at `#/plans`, the notes after checkout (`?upgraded=1`) or a cancelled payment (`?checkout=cancelled`). Every plan, price and renewal sentence comes from `plancopy.ts` |
| `billing` function | `supabase/functions/billing` | Starts a Stripe Checkout for Pro or Consultant, or opens Stripe's billing portal |
| `stripe-webhook` function | `supabase/functions/stripe-webhook` | Checks Stripe's signature, then sets the account's plan from the subscription |
| Shared rules | `supabase/functions/_shared/billing-core.ts` | Lookup keys, which statuses count as paid, the founding coupon prefix (tested in `web/test/billing.test.ts`) |
| `weekly-email` function | `supabase/functions/weekly-email`, `web/src/server/digest.ts` | Emails each opted-in paid account its new strong matches once a week |
| `deadline-reminders` function | `supabase/functions/deadline-reminders`, `web/src/server/reminder-email.ts` | Emails each account with reminders on about shortlisted deadlines 14 and 3 days out |
| Email switches | `web/src/weekly.tsx` | Turns the weekly email and deadline reminders on or off; keeps the saved shortlist dates in step; the confirm-to-turn-off note |
| Database | `supabase/migrations/2026111920*`, `...21*`, `...22*`, `...23*`, `20261203120000_trial_used.sql`, `20261205120000_free_opens.sql` | `billing_events`, the tester flag, the weekly email columns and functions, the schedule, the one-trial flag, the meter's table |
| The meter (off) | `supabase/functions/search`, `web/src/server/preview.ts`, `web/src/lanes.ts` | A free account's full grants each month. See "The meter" below |
| The meter notice (off) | `supabase/functions/search`, `web/src/meternotice.tsx`, `web/src/plansview.tsx` | Tells signed-in free accounts the day the monthly limit starts. See "The notice before the meter" below |

The plan an account has is decided only by the webhook (or by hand in SQL for a free comp). The page never sets it.

## Secrets (Supabase, Edge Functions, Secrets)

| Name | Used by | Where it comes from |
| --- | --- | --- |
| `STRIPE_SECRET_KEY` | billing, stripe-webhook | A restricted key (see below). `rk_test_` while testing, `rk_live_` when live |
| `STRIPE_WEBHOOK_SECRET` | stripe-webhook | The webhook destination's signing secret (`whsec_`) |
| `METER` | search | Optional. `on` starts the free plan's meter. Anything else, or unset, is off. Set it only by following "Steps for Ren: switching the meter on" |
| `METER_NOTICE` | search | Optional. `on` shows signed-in free accounts the notice that the meter is coming. Anything else, or unset, is off |
| `METER_START` | search | The day the meter starts, `YYYY-MM-DD` (such as `2027-01-01`), read only for the notice. Missing, or not a real day in that form, means no notice. It does not switch the meter on |
| `RESEND_API_KEY` | weekly-email (weekly email and monthly note), deadline-reminders | Resend, API Keys, sending access for solutionsbyrich.com (key `grant-matcher-weekly-email`) |
| `EMAIL_DRY_RUN` | weekly-email, deadline-reminders | Optional, for a rehearsal only. `1` builds and logs every email, calls no Resend and marks nothing sent. It does not make the weekly email or monthly note read-only: `take_digest` and `take_monthly` still run first and use up that account's week or month, so a dry run on a live account costs it that send. Reminders (`due_reminders`) only read, so a reminder dry run costs nothing. Rehearse before January 2, 2027 only, never on live accounts after that. Leave it unset in production |

Restricted key permissions: Write on Customers, Checkout Sessions, Customer portal and Subscriptions; Read on Prices and Products. Everything else None. Subscriptions was Read until the delete-account function: it cancels the account's subscriptions, so the key needs Subscriptions Write before that function goes live (a step for Ren in the Dashboard; without it Delete my account refuses and deletes nothing). Trial checkouts also list and expire the customer's open Checkout sessions; this assumes Write on Checkout Sessions covers listing (Read is included in Write) and expiring. Confirm it in the sandbox before turning trials on (step d).
In the Dashboard this is Create secret key, Building your own integration, Custom permissions.

## Safety rules built in

- **Nothing leaves the page by itself.** Upgrade, a `?upgrade=` link and a plan chosen on the Plans view all open a payment step first. It shows the price, the billing period, "Renews automatically until you cancel." and "Cancel any time in Manage plan.", and only the Go to payment button calls the billing function.
- **Checkout metadata.** Each Checkout session carries `metadata.from`, the button that started it (`lock`, `header`, `plans`, `link`, else `other`). A cancelled payment comes back to `?checkout=cancelled`.
- **Terms checkbox (off).** `CHECKOUT_TERMS_CONSENT=on` in the billing function's secrets adds Stripe's `consent_collection.terms_of_service = required`. Stripe refuses it until a Terms link is set in the dashboard, so leave it off until that is done (Decision 5).
- **Free trial (off).** `TRIALS=on` in the billing function's secrets starts a 14-day free trial on a first checkout. Off, or once an account has had one, Checkout is exactly what it was. See Free trial below and do not switch it on without Ren (M5).
- **Test key, tester accounts only.** While the key is a test key, `billing` lets only accounts with `billing_tester = true` check out. Everyone else sees "Paid plans aren't open yet", so nobody can unlock Pro with Stripe's public test cards.
- **Your plan.** Paid accounts see how the plan is billed, what each payment costs after discounts and when it renews or ends. The page asks the billing function (`action: "status"`), which reads the subscription from Stripe each time (`planView` in `_shared/billing-core.ts`). The restricted key can't read coupons, so a founding coupon known only by its id counts as $10 off Pro ($20 off Consultant). A plan given by hand, with no subscription, shows as "at no charge".
- **Yearly.** The page sends `interval: "year"` (or the pricing page links `?upgrade=pro&interval=year`) and the function looks up the `_yearly` key instead of `_monthly`. Yearly checkouts take no promotion codes: the founding coupon is $10 off every invoice, which makes monthly $29 but would only take $10 off a year. The founding price is monthly only. Subscribers switch between monthly and yearly in the portal (see Live mode). A founding subscriber who switches to yearly keeps the $10 coupon, so pays $380 a year.
- **Modes never mix.** The webhook ignores test events when the key is live, and live events when the key is a test key.
- **Each event once.** Webhook events are recorded in `billing_events` and a repeat is skipped. A failure returns 500 so Stripe retries.
- **Paid means** plan `pro` or `consultant` with status `active`, `trialing` or `past_due` (Stripe is still retrying). After the last failed retry Stripe cancels the subscription and the account goes back to Free.
- **The email jobs** authenticate with a token the database makes for itself (`private.job_tokens`). It is read at call time and never written anywhere.
- **Unsubscribe** needs a POST: the email's link opens the page, which asks for one press, so mail scanners that open links can't turn it off. Mail apps' one-click unsubscribe POSTs straight to the function.

## Stripe setup (sandbox, done)

This is how the sandbox was first set up. Where it differs from Live mode below, Live mode is the current state.

- Products: Grant Matcher Pro ($39 a month, lookup key `gm_pro_monthly`; $390 a year, lookup key `gm_pro_yearly`) and Grant Matcher Consultant ($89 a month, lookup key `gm_consultant_monthly`, price switched off until its features exist). Tax behavior exclusive.
- Founding price: coupon `FOUNDING_PRO`, $10 off forever, 50 uses, Pro only. Promotion code `FOUNDING29`, new customers only. The Consultant founding coupon came later; see Live mode.
- Billing portal: update card, invoices, name and address, cancel at period end with a reason. Plan switching was off while one plan was for sale; in Live mode it has been on since November 20, 2026. Links to the Terms and Privacy pages.
- Webhook destination: `https://lthfecwgvpekrjjqszof.supabase.co/functions/v1/stripe-webhook` with the 9 events in `HANDLED_EVENTS`.
- Billing settings: Smart Retries (8 tries in 2 weeks), cancel after the last retry, emails for expiring cards, failed card payments and payments that need confirmation, receipts for payments and refunds.

## Live mode (done, November 19, 2026)

Real payments are on. Stripe account: Solutions by Rich LLC (live, activated with the LLC's EIN). The sandbox stays as it was for testing.

- Products copied from the sandbox with Stripe's copy tool, same product IDs. The Pro price keeps lookup key `gm_pro_monthly`. Yearly Pro ($390, lookup key `gm_pro_yearly`) added November 20, 2026. Consultant ($89 a month, lookup key `gm_consultant_monthly`, `price_1UdztBIQhluXffqO6GZVMjSa`) added November 20, 2026, when its client profiles and emails went live.
- Founding prices: coupon `FOUNDING_PRO` ($10 off Pro forever, 50 uses, Pro only) with promotion code `FOUNDING29`, and coupon `FOUNDING_CONSULTANT` ($20 off Consultant forever, 50 uses, Consultant only) with promotion code `FOUNDING69`. Both codes are for first-time customers, 50 uses each. Each coupon applies only to its own product, so neither code works on the other plan.
- Billing portal: cancel at period end with a reason, update card, invoices, name and billing address. Email and phone changes off, so the Stripe email can't drift from the Grant Matcher sign-in. Plan switching on (November 20, 2026) between Pro monthly and Pro yearly: monthly to yearly applies at once, prorated and invoiced immediately; yearly to monthly applies when the paid year ends. No promotion codes or quantity changes in the portal.
- Public details: Terms and Privacy links, support email ren@solutionsbyrich.com. The site now has its own pages, `https://grantmatcher.solutionsbyrich.com/#/terms` and `#/privacy` (the github.io copy has them too) (text in `docs/policies/`, built into the page). Before turning on `CHECKOUT_TERMS_CONSENT`, check where the dashboard links point today and switch them to these once Ren has approved the text. The phone number is not printed on receipts.
- Renewal reminders: on (November 20, 2026), 7 days before every renewal, monthly and yearly. Card-update links in all emails go to Stripe's hosted page (the legacy custom link to solutionsbyrich.com is gone and can't be restored). Emails include a link to the customer portal.
- Failed payments: retries on, the subscription cancels after the last one, failed-card and expiring-card emails with Stripe's hosted update page. Receipts for payments and refunds.
- Radar Lite (free). Stripe Tax off.
- Webhook destination `grant-matcher-supabase` (`we_1UdfHCIQhluXffqOVMC9TsGh`), same URL and the same 9 events.
- Restricted key `grant-matcher-live` (`rk_live_`), same permissions as above. Both live values are in the Supabase secrets.
- The pricing page at solutionsbyrich.com/grant-matcher sends Get Pro to `https://grantmatcher.solutionsbyrich.com/?upgrade=pro`, the main address since the switch (`docs/pricing-page-update.md`). Until that page is updated it points at `https://rendellrich.github.io/grant-matcher/?upgrade=pro`, which still works.

**Hosting move.** The billing function now allows `https://grantmatcher.solutionsbyrich.com` and sends Stripe's success, cancel and portal return links to its root (`siteFor` in `supabase/functions/_shared/billing-core.ts`): `https://grantmatcher.solutionsbyrich.com/?upgraded=1`, not `/grant-matcher/...`. GitHub Pages and local copies keep `/grant-matcher/`. The new address is first in the default list, so a request with no origin or one not on the list returns to `https://grantmatcher.solutionsbyrich.com/`. If the `ALLOWED_ORIGINS` secret is set in Supabase, add the new address to it too. After the switch, check Public details in the Stripe dashboard points at `https://grantmatcher.solutionsbyrich.com/#/terms` and `/#/privacy`.

Checked: the live key creates live customers and checkout sessions. Not yet checked: the webhook signing secret. The first real sale proves it. If an event fails, Stripe retries for up to 3 days, so fix the secret and the account catches up on the next retry.

After the first sale, run the first query under Everyday checks and confirm a `checkout.session.completed` row with `livemode = true`, then check that account is `pro` and `founding`.

Stripe sign-in uses Google Authenticator for two-step. Keep the backup code somewhere safe. Without a working method you can't create keys or reveal secrets.

### Switching back to the sandbox

Put the `rk_test_` key and the sandbox webhook secret back in Supabase. Checkout then works only for accounts with `billing_tester = true`.

## Free trial (built, off)

The code is in place and the switch is off, so nothing on the page or at checkout changes until Ren sets `TRIALS=on` (steps below).

- **The rules.** One trial per account, for Pro or Consultant, monthly or yearly: 14 days, no card needed to start. With `TRIALS=on` and `accounts.trial_used = false`, the billing function adds `payment_method_collection: "if_required"` and `subscription_data` with `trial_period_days: 14`, `trial_settings.end_behavior.missing_payment_method: "cancel"` and the account id (`trialParams` in `_shared/billing-core.ts`). With the switch off, or `trial_used = true`, the session is the same as before trials.
- **`trial_used`.** `accounts.trial_used` (migration `20261203120000_trial_used.sql`) is set to `true` by `stripe-webhook` the first time a subscription is seen `trialing` (or with a trial end date, so a trial that has already ended counts too). It is only ever set to true, so a repeated event changes nothing. The browser roles can read it but can't change it. While `TRIALS` is off the billing function doesn't select the column, so it works whether or not the migration has been run yet.
- **No card by the end.** Stripe cancels the subscription. The webhook then sets the account to `free` (status `canceled`, no subscription id). That update touches only the plan, status, subscription id, founding flag and `trial_used`. The saved profiles and shortlist are not touched and nothing is deleted; `END_OF_PLAN` in `plancopy.ts` still holds. The same account can't start a second trial.
- **Two trials at once.** `trial_used` only turns true when the first webhook arrives, so before making a trial session the billing function lists the customer's open Checkout sessions and expires them, and gives the new session a 31 minute life (`trialSessionExpiry`; Stripe's minimum is 30). `stripe-webhook` also ignores an ended or cancelled subscription whose id is not the account's current `stripe_subscription_id` (`shouldIgnoreEnded`), so a spare trial's no-card cancel can't flip an account to Free after a card went on the other one. Residual risk: two sessions opened within the same instant, or a session opened before `TRIALS` was on, could still both start a trial. The expiry and the ignore rule keep the plan right, but a second trial subscription may exist for a while: cancel it in the Stripe dashboard (Customers, the customer, Subscriptions).
- **A card added during the trial** (Manage plan) turns it into a paid plan when the trial ends (`customer.subscription.updated`, `trialing` to `active`, counted as `paid`).
- **Your plan** shows "Free trial: until (date). Add a card in Manage plan before then to keep Pro." while the status is `trialing` (text only; `trialEnd` in `planView`, `trialLine` in `plancopy.ts`). It says to add a card even when one has already been added, because the restricted key can't tell the function whether a card is on file.
- **Funnel.** `trial_started` is counted when `checkout.session.completed` arrives with a trialing subscription; `paid` when the trial turns into a paid plan; `cancelled` if it ends without one.
- **Consultant yearly.** The lookup key `gm_consultant_yearly` is known to the function, the webhook and the tests, but the page still sells Consultant monthly only (`PRICES` in `plancopy.ts`, `PLANS_NOTE_CONSULTANT`). Until the price exists in Stripe, a yearly Consultant checkout answers "That plan isn't for sale yet." The page changes when Ren has chosen the yearly price (step b below).

## Steps for Ren: Free trial, Consultant yearly and plan switching

Nothing here has been done. Test mode first, then live. Do them in this order.

**a. Run the migration** (Supabase, SQL editor, once):

```sql
alter table public.accounts add column if not exists trial_used boolean not null default false;
update public.accounts set trial_used = true where status <> 'none' or stripe_subscription_id is not null;
```

Check: `select column_name, data_type, column_default from information_schema.columns where table_schema = 'public' and table_name = 'accounts' and column_name = 'trial_used';` returns one row with default `false`. The second statement marks every account that has ever had a subscription as having used its trial, so earlier customers don't get a free one. The same SQL is in `supabase/migrations/20261203120000_trial_used.sql`; if you apply migrations with the Supabase CLI instead, don't also paste it. Deploy the `billing` and `stripe-webhook` functions after this.

**b. Create the Consultant yearly price** in Stripe. Sandbox first, then live:

1. Dashboard, Product catalog, open Grant Matcher Consultant, Add another price.
2. Recurring, billing period Yearly, price **$______ a year (blank on purpose: Ren decides).** No yearly Consultant price is written in `PRODUCT.md` or `plancopy.ts`. For reference only, Pro's yearly price is 10 times its monthly price ($390 and $39); the same rule would give $890 for Consultant ($89 a month).
3. Tax behavior: Exclusive.
4. More options, Lookup key: `gm_consultant_yearly`. It must match exactly, or the function says the plan isn't for sale.
5. Save. Don't attach a founding coupon: yearly checkouts take no promotion codes.
6. Tell the worker the amount so the page can list it (`PRICES` and `PLANS_NOTE_CONSULTANT` in `plancopy.ts`). Until then the page doesn't offer it.

**c. Billing portal: switching plans** (sandbox first, then live; each has its own portal settings):

1. Dashboard, Settings, Billing, Customer portal.
2. Subscriptions, Customers can switch plans: on.
3. Add products: Grant Matcher Pro with its monthly and yearly prices, and Grant Matcher Consultant with its monthly price (and its yearly price once step b is done).
4. Proration: leave as today (monthly to yearly applies at once, prorated and invoiced immediately; yearly to monthly applies when the paid year ends). Promotion codes and quantity changes stay off.
5. Save. With a tester account, check that Manage plan offers Pro and Consultant, monthly and yearly.

**d. Turn the trial on (later: Ren's checkpoint M5, not now).** Gates first, all of them before step 1:

- G1: the scrub is clean (W1 merged, and the bucket, bundle and Pages grep come back clean).
- W4 merged and G5 cleared.
- M2 merged.
- Recommended: M3 reminders merged too, and the meter switch-on date is the latest of these.

Then, only after steps a and c in the sandbox and a test trial with a tester account (with a test key only `billing_tester` accounts can check out):

1. Supabase, Edge Functions, Secrets: add `TRIALS` = `on`. Only the `billing` function reads it.
2. Start a checkout with a tester account. It should offer a free trial and ask for no card. Then check that `select a.plan, a.status, a.trial_used from public.accounts a join auth.users u on u.id = a.owner where u.email = '<tester email>'` shows `pro`, `trialing`, `true`, and that Your plan shows the trial end date. The migration's backfill marks every account that ever checked out as having used its trial, so for a sandbox tester that should get a trial, first run `update public.accounts set trial_used = false where id = '<tester account id>';` (sandbox testers only, never a real customer).
2b. On a sandbox trialing account (use a second tester account, so step 3 still has one with no card), add test card `4242 4242 4242 4242` in Manage plan, then confirm the status goes to `active` at trial end (Stripe test clock).
3. End the trial with no card (Stripe test clock, or end it on the sandbox subscription). The account goes to `free` with status `canceled`, `trial_used` stays `true`, and the saved profile and shortlist are still there. A second checkout from that account has no trial.
4. To turn it off again, delete the `TRIALS` secret or set it to anything but `on`. Trials already started keep running.

## The meter (built, off)

With `METER` unset the search function never reads or writes `free_opens`, and the page is unchanged.

With `METER=on`, for a signed-in free account only (a paid, trial, `past_due` or Exceed the Odds account gets full results as before and is never counted; visitors keep their preview of 3):

- **What shows.** The top 10 of each list stays. A closed card has the title, funder, tier, deadline, "Can we apply?", "Check first", the cautions and the source link. Why it fits, how to apply, full eligibility, the list of past grants, the in-state summary line and the grants-per-year chart are not sent to the page until the card is opened. The facts line keeps its grant count and total.
- **Opening.** Only the card's own button opens it: "Show full grant (uses 1 of 5)", or "Uses your last full grant this month" for the last one. Showing the details, Enter or Space on them, searching again and a second device never use one. The page sends the same search with the grant's cluster key; the function takes the account from the verified token, checks the plan, ranks again, accepts only a key it is offering that account, and counts it in `free_opens_month()` (month in US Eastern time, 5 places, one open at a time).
- **Never counted.** A link that didn't open, a date that has passed, by invitation only, not taking requests, no round open now (between rounds, not open yet, forecast, or an open call that lists no open window), no dates listed ("Dates not posted", and state catalog programs, "Ask when it funds"), or no way to apply listed ("No process listed"). The button says which, and stays when none are left. Opening one stores nothing: it stays open until the next search or reload, and opening it again costs nothing.
- **Free anyway.** Posted calls, community foundation cycles, your own county's programs and licence-only noncommercial stubs. Funders to approach sit outside the meter: a free account gets the "Can we apply?" checks on every one plus 1 full sample that uses no slot, and full detail with proof and peers is Pro.
- **Counted grants stay open** for the rest of the month, even if they drop out of the top 10 (while they still match the profile). A grant listed twice has one cluster key, so it counts once.
- **Meter full.** An ordinary section after the list: "You've used this month's 5 full grants", the date more arrive, and Compare plans (the in-app Plans view).
- **Retention.** This month and the one before; the `free-opens-retention` job deletes older rows nightly. Deleting an account deletes its rows.
- **Funnel.** `meter_full` once per account per month, when it uses its fifth.
- **If the meter can't be reached** (`free_opens_month` fails, on a search or on an open), that search is answered as with the meter off: full cards, no meter line, nothing counted. The function logs "meter unavailable" with a status or an error's kind, never the account or the key.

Limits: an entry from a data file with no `cluster` key is shown in full and not counted. A free account that signs out sees the visitor's 3 full cards. Opening a card ranks the profile again, so it takes about as long as a search.

## The notice before the meter (built, off)

With `METER_NOTICE` unset the search reply is as before and the page draws nothing.

- **Who gets it.** A signed-in free account's search reply carries the start day (`METER_START`) while `METER_NOTICE=on`, `METER` is not `on` and the day is still ahead in US Eastern time. Visitors, paid, trial, `past_due` and Exceed the Odds accounts never get it, and it is not drawn inside Exceed the Odds' page.
- **What it says.** An ordinary section above the results (no pop-up, no email): the limit, the day, what stays free, and Compare plans (the in-app Plans view). The words are in `web/src/plancopy.ts`.
- **The Plans line.** While the notice is switched on, the Plans view (`#/plans`) also says "From (day), free accounts can open 5 full grants each month." Only a signed-in free account sees it, once a search has answered on that visit (the matcher searches underneath the Plans view, so a direct link works). Signed-out visitors, paid and trial accounts and Exceed the Odds don't. Hiding the notice does not remove it: it stays until the switch is off, the start day arrives or the person signs out.
- **Hiding it.** "Hide this notice" saves the start day on the account (`meter_notice_hidden` in the sign-in service's `user_metadata`; no migration), so it stays hidden on every device (the search reply then says `noticeHidden`). A new `METER_START` shows it again. If the save fails it shows again on a later visit.
- **When it shows.** On a search, so an account sees it the next time it uses Grant Matcher. An account that doesn't open the site in the 14 days won't have seen it.

## Steps for Ren: switching the meter on

Ren approved the Privacy wording on December 3, 2026 (gate G5). Merging publishes it, even with the switch off. None of the steps below has been done.

Ren's checkpoint: do not switch it on without him. Gates first: the accuracy gate passes (`docs/accuracy-gate.md`), and the paid plan's gates for M4 are met, including the in-app notice to existing free accounts at least 14 days before (steps below), and the A9 access walk with the meter in it (axe, screen readers, forced colors, 200% zoom). Switch on at the start of a month (January 1 if the gates clear by December 18, otherwise February 1), never mid-month. Ren chose January 1 (December 3, 2026), so the notice must be merged and switched on by December 18. The date comes from the `METER_START` secret, never from code.

**The notice comes first (Ren's checkpoint).** It must have been showing for at least 14 days before step 5.

- **a. Publish the Privacy line.** Ren approved it on December 3, 2026, and it is written but not published: `docs/policies/privacy.md`, under "With an account", now lists "and, if you hide the notice about the monthly limit, that limit's start date". **Merging publishes it.** It goes in the same pull request as the notice. The page says its date changes when what we collect changes: it reads December 3, 2026, so if the merge is later than that, set it to the merge day first.
- **b. Turn it on, by December 18.** Check that the site and the `search` function deployed from main both include the notice, then add two secrets (Supabase, Edge Functions, Secrets): `METER_START` = `2027-01-01` and `METER_NOTICE` = `on`.
- **c. Check it.** A tester free account that searches sees the notice with the right day, and the same day in one line on the Plans view. A tester Pro account and a signed-out visitor see neither. Write down the date you turned it on.
- **d. If the start moves to February 1,** change `METER_START` to `2027-02-01`, and have it showing by January 18 at the latest. The new day shows again to accounts that hid the old one. Once `METER_START` has passed the notice stops by itself, so change it before then.
- **e. Wait at least 14 days,** then do the steps below, on the start day.
- **To turn it off,** delete the `METER_NOTICE` secret. The notice and the Plans line are gone on each account's next search. After the meter is on it is no longer sent, so delete both secrets whenever you like.

Then do these in this order:

1. **Apply the migration** (Supabase, SQL editor, once): the whole of `supabase/migrations/20261205120000_free_opens.sql`. If you apply migrations with the Supabase CLI instead, don't also paste it. Check: `select relrowsecurity from pg_class where oid = 'public.free_opens'::regclass;` returns `true`, and `select jobname from cron.job where jobname = 'free-opens-retention';` returns one row.
2. **Deploy the functions.** Merging to main already deploys `search` (the Deploy functions workflow), and that is safe before step 1 because the switch is off. Check that its last run on main succeeded and includes the meter code; if not, ask for a run (it costs Actions minutes).
3. **Check the data has keys:** the live export's records carry `cluster` (`meta.json` has `dedup`). Without it nothing is counted.
4. **Update the words that change at switch-on**, in the same release as step 5 or just before it: what a free account shows, in `web/src/plancopy.ts` (`FREE_SHOWS`, `SIGNIN_NOTE`, `VISITOR_LOCK`, `FREE_PLAN_LINE`, `META_DESCRIPTION`, the Free account row in `planRows`), `web/index.html`'s description, the "free accounts the 10 best" sentences in `README.md`, `PRODUCT.md` and `DESIGN.md`, and in `docs/policies/privacy.md` change "A monthly limit on full grants for free accounts is built but not switched on. When it is on, we record" to "Free accounts have a monthly limit on full grants. We record", drop "(once the monthly limit is on)" and change the effective date. Also the notice's one line on the Plans view (`noticeLimit`, shown by `web/src/plansview.tsx`): it goes by itself once `METER` is `on` or the start day arrives, because the search reply stops carrying the day, so check it is gone and that the table now says what a free account gets.
5. **Set the secret** (Supabase, Edge Functions, Secrets): add `METER` = `on`.
6. **Check with a tester free account:** the line reads "5 of 5 full grants left this month. More on (date)." Open one card whose button says "uses 1 of 5": it reads 4. Reload and search again: still 4, and the card is still open. A tester Pro account sees no meter. If the tester free account sees no meter line either, the meter isn't being reached: search goes through unmetered, so look for "meter unavailable" in the function's logs. Then `select month, count(*) from public.free_opens group by month;`.
7. **To turn it off,** delete the `METER` secret. On their next search, free accounts get full cards again, as before. The rows age out by themselves.

While it is on, the retention check is: `select count(*) from public.free_opens where month < date_trunc('month', now() - interval '2 days') - interval '1 month';` returns 0. Reaching the limit: `select day, count from public.funnel_daily where event = 'meter_full' order by day desc;`.

## Everyday checks

- Recent webhook events: `select type, note, livemode, received_at from public.billing_events order by received_at desc limit 20;`
- Events that need a person (refunds, disputes, fraud warnings): `... where note = 'needs review'`.
- An account's plan: `select a.plan, a.status, a.founding, a.digest_on from public.accounts a join auth.users u on u.id = a.owner where u.email = '...';`
- Weekly email runs (every 10 minutes): `select status_code, content, created from net._http_response order by id desc limit 10;`
  - `not set up`: `RESEND_API_KEY` is missing.
  - `none due`: nobody is due this run.
  - `seeded`: someone just turned the email on; the first email comes a week later.
  - `sent N`: an email went out with N new matches.
  - `failed`: see the function's logs.
- Deadline reminder runs (every 10 minutes, 12:00 to 15:50 UTC): the same table. `none due` most of the time; `sent N` when N accounts got a reminder email.
- What an account has saved for reminders: `select key, due, stage, sent14, sent3 from public.reminders where account_id = '...';`
- Trials: `select a.plan, a.status, a.trial_used from public.accounts a join auth.users u on u.id = a.owner where u.email = '...';`. For how many started and converted: `select day, event, count from public.funnel_daily where event in ('trial_started', 'paid', 'cancelled') order by day desc;`. Status `trialing` means a free trial is running; `trial_used = true` means that account can't start another.
- Give a free comp: set `plan = 'consultant', status = 'active'` on the account.
- Funnel counts, the last two weeks: `select day, event, count from public.funnel_daily where day > current_date - 14 order by day desc, event;`
- Retention (the nightly `apply-retention` job): this returns no rows. Each cap has one day's grace for the schedule.

  ```sql
  select 'search_log' as past_cap, count(*) from public.search_log where ran_at < now() - interval '13 months 1 day' having count(*) > 0
  union all select 'unreviewed submissions', count(*) from public.submissions where status = 'pending' and created_at < now() - interval '61 days' having count(*) > 0
  union all select 'rejected submissions', count(*) from public.submissions where status = 'rejected' and coalesce(reviewer_note, '') not like 'removed:%' and reviewed_at < now() - interval '1 day' having count(*) > 0
  union all select 'submissions ip_hash', count(*) from public.submissions where ip_hash <> '' and created_at < now() - interval '91 days' having count(*) > 0
  union all select 'removal_requests ip_hash', count(*) from public.removal_requests where ip_hash <> '' and created_at < now() - interval '91 days' having count(*) > 0
  union all select 'submissions contact_email', count(*) from public.submissions where contact_email is not null and reviewed_at < now() - interval '91 days' having count(*) > 0
  union all select 'removal_requests contact_email', count(*) from public.removal_requests where contact_email is not null and reviewed_at < now() - interval '91 days' having count(*) > 0
  union all select 'card request reason', count(*) from public.removal_requests where request_type <> 'posting' and reason <> '' and reviewed_at < now() - interval '91 days' having count(*) > 0;
  ```
- A `stripe_customer_id` saved while testing in the sandbox breaks checkout and the portal in live mode. Set it to null and the next checkout makes a live one.

## Limits to know

- The weekly email sends one account per run, so about 1,000 a week. Process more per run before passing that.
- The first weekly email arrives a week after the email is turned on, and only if something new matched.
- An account whose plan ends keeps its weekly email profile saved but gets no weekly email until it pays again. Its deadline reminders carry on as a free account's do (up to 3 grants at a time), if it turned them on.
- Deadline reminders go out once each: the two-week one any morning from 14 days out to 4 days out, the three-day one from 3 days out to the day itself. A changed deadline starts both over. Submitted grants drop off.
- Reminders send up to 25 accounts per run, about 600 a morning.
