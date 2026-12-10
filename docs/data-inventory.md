# Data inventory

What Grant Matcher holds about the people who use it, where, and for how long. The Privacy draft (`docs/policies/privacy.md`) must agree with this file. Change both in the same pull request as any new table, processor or browser key.

## Database tables (Supabase)

| Table | What it holds about a person | Who can read it | Kept |
| --- | --- | --- | --- |
| `auth.users` (Supabase sign-in) | Email address, sign-in times; for Google sign-in, also the Google account id and the name and picture address Google sends; if the person hid the notice about the coming monthly limit, the limit's start date (`meter_notice_hidden` in `user_metadata`, set by the page and so by the person; nothing else is stored for it) | The server; the person's own session | Until the account is deleted on request |
| `accounts` | Name the person gave the account, plan, status, Stripe customer and subscription ids, founding and tester flags, a free account's one "Funders to approach" sample (`sample_prospect`: a state code and a funder's EIN, set by the search function), email and saving switches (weekly email, reminders and monthly note, each off by default), the weekly email's saved profile, mission vector and already-sent keys, the grant changes the weekly email has already told (keys and kinds), the monthly note's saved profile, mission vector, already-counted keys, the month it was last handled and when it was last sent, unsubscribe tokens (one link token shared by the weekly email and the reminders, and a separate one for the monthly note), when a plan ended | The owner (read; may rename); the server | Until deleted on request. The weekly email profile and its sent keys, and the monthly note's profile and keys, are deleted when that email is turned off (the monthly note's also when the account moves to a paid plan), and the weekly email's one year after a paid plan ends |
| `profiles` | Saved profiles (mission, key words, state, cities and the other form answers), mission vector, label. On Consultant, one per client, named by the consultant | The owner; the server | Until deleted by the owner, or one year after a paid plan ends |
| `shortlist_items` | Saved grants: key, stage, the person's own deadline, a copy of the title, funder, deadline and link | The owner; the server | With its profile |
| `reminders` | Title, link, due date and stage of grants with deadline reminders on, whether the date is the person's or a required step's, and which step (such as a letter of intent); client label on Consultant. A free account has at most 3 | The server | Until reminders are turned off, or one year after a paid plan ends |
| `search_log` | Account id, time, a one-way hash of the search (not its text) | The owner; the server | 13 months |
| `billing_events` | Stripe event ids, types, object ids and what the webhook did | The server | No cap yet |
| `eto_jti` | A one-time sign-in token's id | The server | Cleared at the next Exceed the Odds sign-in once it is an hour old, so it can stay longer |
| `eto_access` | Which account has Exceed the Odds access, and until when | The server | Renewed each sign-in; access lasts 12 hours; the row stays until the account is deleted |
| `submissions` (funder postings) | Contact email, a keyed hash of the sender's network address, the public posting | The server; the owner of the service through the review script | Hash 90 days. Contact email 90 days after approval or rejection. Rejected rows are deleted by the nightly job (a posting taken down after approval stays); unreviewed rows after 60 days |
| `removal_requests` | Contact email, keyed address hash, the request type and reason; for a posting, the program and its links; for a correction or removal asked from a funder's card, the organization's name, EIN, and who checked it and how (`verified_by`, `verified_note`) | The server; the review script | Hash 90 days (nightly job). Contact email 90 days after it is answered (nightly job). A card request's reason (the free text typed) 90 days after it is answered (nightly job); a posting request's reason goes with its row. `prune` deletes closed posting requests and dismissed card requests 60 days after they are closed, and unanswered ones 60 days after they are sent. An acted-on card request stays with no end date as the record of the check: request type, organization name, EIN, `verified_by`, `verified_note` (free text), status and dates |
| `funnel_daily` | Nothing about a person: a day, an event name and a count | The server | No cap |
| `match_runs`, `email_log` | Made for later features; nothing writes to them | The server | Empty |
| `private.job_tokens` | No personal data (the email jobs' own tokens) | The database | Not applicable |
| `free_opens` (the meter, M4; built and switched off, so empty) | Account id, month, grant key (the export's cluster key), nothing else. A row only for an open that counts toward the limit; an open that doesn't count stores none | The owner; the server | This month and the one before, deleted nightly (job set in its own migration); with the account |

Download my data (M9) is not built, so account data is exported by hand on request (email to ren@solutionsbyrich.com); when it is built it must include the monthly note's saved profile, the reminder step labels, the `free_opens` rows and the `meter_notice_hidden` date (a manual export includes them too). An opt-in for funder email does not exist yet (Decision 2b is not decided and was not built with the account emails). The change that adds it must keep an opted-in funder's address until 90 days after the listing closes or after they unsubscribe.

Client profiles (Consultant) are details about another organization, entered by the consultant. The consultant is responsible for having permission to enter them.

### Funnel events

`search_run:model`, `search_run:keywords`, `preview_shown` (counted by the search function; an account's repeat of the same search in a month is not counted again, a visitor's is), `save_first`, `signup_started`, `code_verified`, `card_opened`, `upgrade_shown:lock`, `plans_view`, `email_optin`, `client_added` (sent by the page as the name only), `checkout_started:<trigger>` (billing function), `paid`, `trial_started`, `cancelled` (Stripe webhook, live events only). `signup_started` and `code_verified` count every sign-in code sent and accepted, returning people included. `upgrade_shown:lock` counts the lock card a free account sees. `meter_full` is counted by the search function, once, when a free account uses its last full grant of a month; the page can't send it, and it stays at nothing while the meter is off. `report_printed` (M7) is added with that feature.

## Processors

| Processor | What it does | What it receives |
| --- | --- | --- |
| Supabase | Database, sign-in, server functions, private file storage | Everything in the tables above; each request's network address in its platform logs; the profile sent with a search (used to rank, not saved there) |
| Stripe | Payments and billing | Email address, payment and billing details (entered on Stripe's own pages; Grant Matcher never sees card numbers), an account id |
| Resend | Sends the weekly email, the monthly note and deadline reminders | The account's email address and the email's content (saved-profile summary, grant titles, links, deadlines, client labels; the monthly note holds only a count and a link) |
| Cloudflare (Pages and R2) | Hosts the site and its public files at grantmatcher.solutionsbyrich.com, and the matching model and its runtime at models.solutionsbyrich.com | Each visitor's network address and browser details in Cloudflare's server logs |
| GitHub Pages | Serves a notice that sends the old address to the new one (until then, also hosts the old copy of the site) | Each visitor's network address and browser details in GitHub's server logs |
| Google | Handles Sign in with Google, for people who choose it | The sign-in itself, at Google. It sends Supabase the email address (and the name and picture address, if it sends them) |

**Sign in with Google** (`web/src/access.ts`, `signInWithGoogle`): offered beside the email code when the Google provider is on in Supabase; not inside Exceed the Odds.

**Sign-in code email: sender not verified.** Supabase's sign-in service sends it. The repository does not record whether it goes through Resend (a custom mail sender) or Supabase's built-in sender; the Resend key it names is for the weekly email, the monthly note and reminders. Check Authentication, SMTP settings in the Supabase dashboard before the Privacy page ships.

Also reached from the browser by the old GitHub Pages copy, without account data, though it sees the visitor's network address: jsDelivr (`cdn.jsdelivr.net`) serves the code that runs the matching model (the model itself comes from the site, and Hugging Face is not contacted). The new copy reaches neither: it loads the model and that code from models.solutionsbyrich.com. Links to funders, Grants.gov and ProPublica open their own sites.

When the matcher is open inside Exceed the Odds, it sends the strong matches, anything the person sends to the pipeline and a profile they save to that page.

## On the device (the visitor's browser)

| Where | Key | Holds |
| --- | --- | --- |
| localStorage | `gm-auth` | The sign-in session |
| localStorage | `gm-shortlist` | The shortlist |
| localStorage | `gm-taste` | "More like this" and "Not for us" marks |
| localStorage | `gm-seen` | Which listings were there at the last visit |
| localStorage | `gm-sync`, `gm-client`, `gm-own-profile` | What was last saved to the account, the client open now, the person's own profile and mission vector |
| localStorage, and a cookie for solutionsbyrich.com | `gm-theme` | The light or dark choice, only after the visitor presses the theme button. The cookie lets the Solutions by Rich site show the same theme |
| sessionStorage | `gm-seen-base`, `gm-upgrade` | This tab's starting snapshot; a plan picked before signing in |
| Cache Storage | `gm-data` and the model library's cache | Data files and the matching model (about 67 MB) |
| Not built yet | "Prepared by" on the print view (M7) | Stays on the device and is never shared |

To clear it: sign out, then use the browser's "clear site data" for grantmatcher.solutionsbyrich.com (and for rendellrich.github.io if you used the old address). That removes all of the above, including the cached model.

No third-party analytics, advertising or tracking cookies are used.
