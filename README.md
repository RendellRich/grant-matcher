# Grant Matcher for small nonprofits

Finding grants you can actually win is hard when you are a small nonprofit. Grants.gov lists over a thousand open and upcoming federal opportunities at any time, and most of them are research programs, multimillion-dollar awards, or grants that require matching funds a young organization does not have. Foundation money is spread across tens of thousands of private funders whose interests are buried in tax returns.

Grant Matcher reads your mission and ranks three kinds of funding against it, telling you in plain words why each one is or is not a fit:

- **Federal grants:** every open and forecasted opportunity on Grants.gov that nonprofits can apply for
- **Foundations:** private foundations (IRS Form 990-PF) plus community foundations, public foundations, and United Ways (Form 990 Schedule I) that give in your state, with who they funded, typical grant size, and how to apply
- **Foundations accepting applications:** private foundations whose own IRS Form 990-PF says how to apply or gives a deadline, and does not say it gives only to preselected groups, takes no unsolicited requests, is closed or dissolved, or is a fund for staff, students or people in need. These are **not open calls**: the foundation announced none, so they have their own tab, after the tabs of real open calls, and are never counted with calls that have real deadlines. The foundation files refresh monthly (`refresh-foundations.yml`, the 22nd at 10:23 UTC, after the IRS posts its monthly e-file batch; each run also keeps its own schedule from being switched off) and the site rebuilds when a run succeeds; each card's "IRS data last checked" shows the date of the run that built its file. As of the 2026-11-13 data release (the tidied copies of its files, as the site reads them), 8,919 of 27,241 private foundations qualify (US-wide, each counted once). A foundation is listed only on what its card can show: its scrubbed "what to send" text, a website, or a deadline read from the filing. Each card says "From the foundation's IRS filing for tax year YYYY. Confirm on their website before applying.", links its website when the filing gives one and its ProPublica filing page, and shows no phone, email, mailing address or contact name, and no list of named grantees (only the grants-per-year chart). Free text from the filing is shown only when every word is an ordinary word of such filings ([web/src/vocabulary.ts](web/src/vocabulary.ts)), so a name, a town or a PO box never appears; when text is held back the card says so. A deadline becomes a date only when the filing's text is plain ("March 1 of each year"; a range is text): 1,494 are, 1,422 say there is no set deadline or take applications any time, and 6,003 give no date we can read (832 with text kept, 5,171 stating none), so none is shown. That date never goes to the shortlist's due dates, reminders or ETO. Scored once by the same foundation scorer as the Foundations tab, so a foundation's score is the same wherever it appears. The filter is rule-based, so some false positives and misses remain (final critic samples: 0 to 2.5% false positives, 5 to 10% with doubtful ones). Rules only: [web/src/accepting.ts](web/src/accepting.ts); counts by state: `npm run count-accepting` in web/
- **Funders to approach:** most foundations never post an open call, so under the foundation matches a second list (foundations that publish how to apply are in the accepting-applications tab instead, so each foundation is listed once) shows foundations that likely give to groups like yours anyway, in every state the refresh covers. Each has its giving history from its latest IRS return (number of grants, typical and range, where and what it funded, tax year), "Why it fits" and "Check first" lines, and how to approach it: its website, or a letter of inquiry. A foundation that says it gives only to preselected organizations stays on the list with that flagged first. No email, phone, mailing address or contact name is shown at all (the website and its ProPublica filing page are linked), and free text from a return passes the same word check as the accepting cards. Rules only, no model: [web/src/prospects.ts](web/src/prospects.ts). Each card is also a "how to get in the door" guide ([web/src/prospectproof.ts](web/src/prospectproof.ts)), all from the return's listed grants (a return lists only its largest grants, so every figure says "listed"):
  - **Proof they fund work like yours:** one sentence ("Of its 12 listed grants to organizations, 5 went to groups whose name or purpose mentions literacy, in Bradenton and Sarasota, typically $5k"), the kinds of groups funded (a keyword theme table, no NTEE in the data), the median grant, and how many grants went to your state and your cities.
  - **How to approach**, always "based on their filings", never certain. In order: *Invitation only* (preselected only, no unsolicited requests, or its website says closed); *Gave to new organizations* (return at most 2 years old and at least 30% of its latest year's grantees were new to it); *Gives to the same groups each year* (grants in each of the last 4 years, return at most 2 years old, at most 20% new); *Small and local* (gave at most $250,000 and at least 80% of its grants to its own state); otherwise *No clear pattern*. Between 20% and 30% new is deliberately neither. A funder whose listed grants mostly went to people (recipients that start with a given name, or purposes for a person; at least 2 and half of the listed grants) is "No clear pattern", never "new organizations".
  - **Peers:** up to 5 organizations it funded, ranked by your key words, then your cities, then your state, then grant size. The returns' grant lists carry no grantee EIN, so no ProPublica link is made unless a row has one.
  - **People are dropped before anything is counted or shown.** A listed grant is used only when all three hold: (1) the export vouches for the recipient (`"o": 1` on the grant, written by `grantmatch/peerorgs.py` across every state's grant lists: the name is listed by at least 3 different foundations, or every word of it appears in at least 50 different recipient names; ending in an organization word is not enough), (2) the name passes the rules in `prospectproof.ts` (an institution word, or a foundation word with a topical one; no title or suffix, comma, digits, dash tag, "FBO", middle initial, or given name other than a place or saint; every word before the institution word a common word, a state or a place of the grant itself), and (3) its purpose isn't scholarship, student, tuition, medical, hardship or an individual's need. A row without the mark is never shown, so data from before this change shows no peers until the next refresh. About 61% of listed grants pass; the cost is that unusual organization names are dropped. `npm run dump-prospect-cards` writes every card's fields for the privacy scan.
  - **Counts say what they count.** "N of its M listed grants went to ..." uses the real listed count M; when only K of them could be confirmed as organizations the sentence says so. The heading is "Proof they fund work like yours" only when one of your key words matched, otherwise "What it has funded". A funder whose return limits grants to graduates, residents, members or the like, or whose listed grants went mostly to people, is "No clear pattern" even when preselected; a closed website has its own label, "Not taking requests right now".
- **Florida state programs:** state programs open to nonprofits from Florida's Catalog of State Financial Assistance (about 1,294 programs), with legislative earmarks filtered out. Back on the site since 2026-12-01, after the Department of Financial Services gave permission by phone (written confirmation pending)
- **Other states' grants:** open calls from the state's own list in California, Illinois, Iowa, Ohio, West Virginia, New Jersey and New York, from the District of Columbia's grants clearinghouse, and from two Minnesota agencies' pages (health and justice programs, not a statewide list). Six states are partial, from web pages: the arts council only in Arkansas, Kentucky, Montana and Wyoming, three agencies' pages in Missouri (with the disclaimer the state requires), and a short list on one department's page in Maryland. Reading Illinois' list is paused pending the state's OK, so its calls are as last read. North Dakota's and Tennessee's sources are held and the calls read from them are removed ([docs/policy-scan.md](docs/policy-scan.md)). Since November 30, 2026, five more are read: North Carolina's NC.gov grant programs table (a catalog of programs, not dated calls), Washington's FundHubWA, one Wisconsin agency's solicitations, Michigan's MI Funding Hub (page by page, a few a week) and two Texas lists (Health and Human Services and the Texas Register); their terms bar only commercial use or ask no more than a credit, so they are allowed and flagged `noncommercial_only` where the terms say so. For every other state the page says there is no state catalog yet; [docs/state-coverage.md](docs/state-coverage.md) says why for each
- **County and city programs:** grant programs for nonprofits, such as Manatee County's children's services funding, entered by hand from each program's own page. Florida's list is the fullest; Alaska, Arizona, California, Delaware, Illinois, Maryland, Massachusetts, Nevada, New Jersey, New York, Pennsylvania, Texas and Virginia have a short list for some counties and cities, and Alabama, Alaska, Arizona, Arkansas, Colorado, Delaware, Georgia, Idaho, Indiana, Iowa, Kansas, Kentucky, Louisiana, Maryland, Massachusetts, Michigan, Minnesota, Mississippi, Montana, New Jersey, New Mexico, New York, North Carolina, North Dakota, Ohio, Oklahoma, Oregon, Pennsylvania, South Carolina, South Dakota, Tennessee, Texas, Vermont, Virginia, Washington and West Virginia have community foundation and regional funder programs for the counties each names ([docs/county-coverage.md](docs/county-coverage.md)). No free national or state catalog of county or city grants exists in what was searched, so coverage is partial

It also lists **local funders to ask**: about 1,260 counties, cities and towns that get HUD community development (CDBG) or affordable housing (HOME) money, with their websites where the Census Bureau has one. These are funders, not open grant calls, so they are never counted with your grant matches ([below](#local-funders-to-ask)). Of them, 1,249 get CDBG and are also shown as "Recurring local government programs" in a tab of their own, with a simple place and mission match and no deadline; the 15 that get only HOME are not.

**Try it:** [rendellrich.github.io/grant-matcher](https://rendellrich.github.io/grant-matcher/). Visitors see the 3 best matches, free accounts the 10 best in each list, and Pro every match. Plans and prices are at `#/plans`; every plan, quota and renewal sentence comes from `web/src/plancopy.ts`.

> This product uses the Grants.gov API but is not endorsed or certified by the U.S. Department of Health and Human Services.

![Grant Matcher on a desktop in light mode. A navy band at the top gives the answer, 30 strong matches for this profile: 18 Florida programs, 12 foundations and no strong federal grants, above the Grants.gov notice. Below, the profile form sits in a column on the left with Update matches pinned at its foot, and on the right are index tabs with counts and the first ranked Florida program.](docs/images/desktop-light.png)

![One federal grant entry in dark mode: a Possible match label, a score rule filled to 52 with marks at 35 and 60, the estimated due date set to the right, the program name, its opportunity number and agency, reasons it fits, and a Summary section to expand beside Add to shortlist.](docs/images/card-dark.png)

<table>
  <tr>
    <td width="50%" valign="top"><img src="docs/images/phone-light.png" alt="Grant Matcher on a phone in light mode with Edit your organization open: the example picker, the mission text, and Update matches pinned at the bottom of the screen."></td>
    <td width="50%" valign="top"><img src="docs/images/phone-dark.png" alt="Grant Matcher on a phone in dark mode: the result tabs as a two by two grid, the Florida tally with its 0 to 100 score key, and the first ranked program."></td>
  </tr>
</table>

## What it does

- **Ranks by meaning, not just key words.** Your mission is compared with each opportunity's title, summary, and categories using a small semantic embedding model (BAAI/bge-small-en-v1.5 through fastembed, no GPU needed), plus coverage of your key words. Rare, specific words like "dyslexia" count for more than common ones like "children".
- **Checks the things that sink small applicants:**
  - eligibility for 501(c)(3) nonprofits, or for groups still waiting on status
  - cost sharing or matching requirements
  - minimum award sizes far larger than your budget
  - research grants that need a research institution
  - programs that list nonprofits but are really for tribes, state agencies, or embassy programs abroad
  - deadlines too close to meet
- **Explains every score** with reasons and cautions, so the ranking is a starting point for your judgment, not a black box.
- **Shows forecasts**, grants that are announced but not open yet, which give you the most time to prepare.
- **Builds the search from checkboxes.** Pick focus areas (literacy, dyslexia, speech, tutoring and 12 more), ages and grades, and populations, and each adds a tested list of words to the match, so you don't have to guess key words. Words from ages and populations count half, so they lift a good match without making a weak one strong. The lists live in `web/src/terms.json`, read by both scorers.
- **Understands counties.** Type "Manatee" and grants to Bradenton, Palmetto, Ellenton and the county's other places count as local, from the Census Bureau's 2020 places-by-county file (`grantmatch/counties.py`).
- **Knows your situation:** a fiscal sponsor softens 501(c)(3) requirements, serving people online nationwide counts funders that give in five or more states, and a young organization gets a caution on large federal awards.
- **Saves your filters with your profile:** type of support (general operating, start-up, capacity building and more), the amount you want to ask for, funder types, timing (open now, or due within 30, 60 or 90 days), words to avoid, and a hide list (scholarship funds, invitation only, no unsolicited requests, research grants, matching funds required). They never change a score, and each tab says how many they hide.
- **Exports** your strong and possible matches to CSV and the deadlines to a calendar file (.ics).
- **Narrows the list** without changing any score: search words across every result and its details, award size, deadline and agency for federal grants, agency for Florida programs, and for foundations their typical grant, whether they publish how to apply, whether they refuse unsolicited requests, and whether they're based in or fund your cities.
- **Says how old each result's data is.** Cards show "Last checked <date>", the date its source was read ("IRS data last checked" on foundations, since it is the tax-return data, not their websites), and "Link didn't open when last checked" when the weekly [freshness check](docs/freshness.md) found the link dead. Neither changes a score.
- **Marks what's new.** Grants, foundations and programs that weren't in the data at your last visit carry a New tag, and "Only new since your last visit" shows just those. The record of what you've seen stays in your browser.
- **Flags eligibility while your 501(c)(3) is pending.** Foundations whose own filing asks for 501(c)(3) status or an IRS determination letter get a caution and a lower score, with a note about a fiscal sponsor, and one checkbox hides them. Federal grants that require 501(c)(3) status say the same.
- **Keeps a shortlist** of the results you mark, saved in your browser and, on Pro, to your account so it is the same on every device, with its own CSV. Each one has a stage: Saved, Applying or Submitted, with the date it moved. Submitted ones stop showing in the results and stay on the shortlist.
- **Tracks deadlines** for what is on the shortlist: set your own date for any grant (federal ones start from the Grants.gov date), see what is due in the next 30 days under Coming up, get a note on each visit when something is due within a week, and download a calendar file with reminders two weeks and three days before each deadline. If Grants.gov moves a deadline or drops a grant you saved, the shortlist says so.
- **Saves your profile** as a small JSON file you can load next time. The search server ranks it and doesn't save it; it is stored only for an account that chooses to save it.

## How it runs

The public site is a static site in `web/` (Vite, TypeScript, Preact) on GitHub Pages. Accounts, the search gate and the data live in a Supabase project.

- **Matching happens in the browser.** The first time you search with your own mission, the page downloads the same embedding model the data pipeline uses (BAAI/bge-small-en-v1.5, about 67 MB, once) and runs it on your device with [transformers.js](https://github.com/huggingface/transformers.js). The profile and that vector then go to the search function (`supabase/functions/search`), which ranks visitors and free accounts on the server with the same code and returns the top matches; Pro accounts get short-lived links to the data and rank in the browser. Search profiles are not stored; a signed-in search is logged only as a hash. The three examples are scored without the download.
- **The scoring is the Python scoring, ported.** `web/src/score.ts` is a line-by-line TypeScript port of `grantmatch/match.py` and `grantmatch/rank_more.py`. A parity test scores 18 example profiles in both, including the checkbox groups, fiscal sponsor, online nationwide and young organization cases, and requires the same results, reasons and cautions.
- **The data lives in a private bucket.** After each refresh, `grantmatch/export_web.py` writes the records and their embeddings (as float16), the deploy workflow uploads them to the Supabase bucket `data` through the ingest function (`grantmatch/server_data.py`), and only the small public files (meta, examples, coverage, changes, counties, local funders) ship with the site. The site rebuilds after every successful refresh (federal, Florida, California, Illinois, foundations, funder websites) and whenever the site code or a hand-kept list (`data/corporate.json`, `data/local-*.json`, `data/skip-review.csv`) changes on main.
- **Functions deploy themselves.** The search gate, the weekly email and the deadline reminders each run from one bundled file built in `web/`. When the code they bundle changes on main, the Deploy functions workflow tests it, rebuilds the three bundles, deploys them with the Supabase command-line tool (settings in `supabase/config.toml`) and checks that search answers a visitor. The billing and Stripe webhook functions deploy from source in the same run, with a check that each refuses a caller with no sign-in or signature. It needs the repository secret `SUPABASE_ACCESS_TOKEN`. The ingest and eto-signin functions are deployed by hand (see "Signing in").
- **Paid plans and the weekly email** run through Stripe Checkout, a signed Stripe webhook and a scheduled email job. Profiles are saved only for an account that turns the weekly email on. See [docs/billing.md](docs/billing.md) for how it fits together and the go-live steps.

## What is never shipped

`grantmatch/privacy.py` is the one scrub. Every refresh job writes its release files through it (`write_release`; `tests/test_release_scrub.py` fails when an upload goes around it, and the foundation refresh downloads the IRS master file for it), and `grantmatch/export_web.py` scrubs every record again before it is written: no foundation contact name, phone, email or mailing address, no state contact field, no email or phone number in listing text, and no text that names a person to reach. A grant recipient is named only when an organization in the IRS Exempt Organizations Business Master File bears the name, so the export downloads that file (about 330 MB; `--bmf <folder>` reads a copy on disk, and `--local` without it names no one). `data/suppressed.json` holds EINs and record ids to leave out, never names. Listings from sources that bar commercial use ship only as facts-only stubs in `nc-ST.json` (`grantmatch/noncommercial.py`, register `data/noncommercial-hosts.json`). `tests/test_pii.py` and `web/test/pii.test.ts` check the output.

## Post your grant (funders)

Funders and companies can post a grant, sponsorship or in-kind support at `#/post-grant` (linked from the footer, with the posting rules at `#/posting-rules`). Posting is free and the site sends no email of any kind. The form goes to the `post-grant` Edge Function (`supabase/functions/post-grant`), which checks length limits, personal data (the same scrub the foundation cards use, plus spelled-out emails and phone numbers and web addresses), the apply link's host, a honeypot and a rate limit (2 an hour and 5 a day per caller, 300 a day for the site, and a separate 300 a day for removal requests), then stores the row as pending in `public.submissions`. That table is server-only: row level security on, nothing granted to the browser roles, and the contact email is for the team only. The limit is checked again inside `public.insert_submission`, which counts and inserts under one lock.

- **Who is a caller.** An IPv4 address, or an IPv6 address by its /64, hashed with the secret `POST_IP_SALT` (required: set it as a function secret; the service key is only a logged fallback). The function expects `cf-connecting-ip`, else the last `x-forwarded-for` entry, which is the one Supabase's proxy adds. Which of the two Supabase sends could not be checked live. With neither, the request is refused with a log line instead of pooling everyone under one key. Origins default to the live site only; add local ones through the `ALLOWED_ORIGINS` secret.
- **Review** is a command-line script (the site has no admin role): `npm run review-posted -- list | approve <id> | reject <id> | list-approved | remove <id> | list-removals | removal-done <id> | prune | export` in `web/`, with the service key in your own environment, never committed. `list` prints the pending count and counts per caller before each posting. `export` writes the approved, unexpired postings that still pass the public-field rules to `data/posted.json`, which the site shows as a "Posted by funders" tab after the open-call tabs, scored by the open-call scorer on words alone (no embedding yet). Each card says "Posted by the funder. Grant Matcher has not verified every detail." Expired deadlines drop off when the page loads.
- **Takedown.** A funder asks with "Request removal of a posting" (`#/remove-posting`), which goes through the same function into `public.removal_requests`, no email. `list-removals` shows the requests; `list-approved` finds the posting; `remove <id>` takes it down (export and commit to publish); `removal-done <id>` closes the request. Anyone can send a request, so `list-removals` says whether the contact email's domain matches the posting's site; check before you remove. A removed posting keeps a "removed:" note, so the database refuses the same program again and `prune` keeps the row. A removed posting also stays in the git history of `data/posted.json`, which is public.
- **Retention.** `prune` deletes rejected rows and pending ones older than 60 days, clears the contact email and caller hash on postings approved over 12 months ago, and deletes closed removal requests and ones nobody read in 60 days. The rules page says so.

Rules: [web/src/posting.ts](web/src/posting.ts).

## Design and accessibility

The people using this are often one-person development teams at small nonprofits, working late, on a phone as often as a laptop, and some use a screen reader. The design follows from that.

- **It reads like a funding directory.** The look is modelled on the printed grant catalogs nonprofits used to find at the library: a navy band with one teal accent, Atkinson Hyperlegible Next (made by the Braille Institute for low-vision readers) for working text, a serif for funder names and the answer's count, IBM Plex Mono for figures, and ruled entries with each score in a ledger margin beside one fixed 0 to 100 rule. Filter chips apply at once with their counts, and a county map shows where the listed foundations gave (outlines from the Census Bureau's 2020 cartographic boundary file, built by `grantmatch/countymap.py`).
- **The answer comes first.** The first line on the page says how many strong matches there are and where. Each tab carries its count, and each entry leads with a Strong, Possible or Long shot label and its score on the same 0 to 100 scale, with the 35 and 60 marks drawn in, so entries compare at a glance. Deadlines sit right-aligned.
- **Every entry explains itself** in the same order: what fits your work, then cautions, then plain facts such as typical grant size, in a quieter color. If none of your key words appear in a funder's past grants, that is the first caution.
- **Nothing changes until you ask.** Edits to the profile stay a draft until you press Update matches. The button stays pinned at the bottom of the form, and a line under it confirms the update or says your changes are not applied yet.
- **One accent color.** Blue is the only accent. Amber marks cautions and red marks errors; neither is used for decoration. Light and dark follow the visitor's system setting, and text meets WCAG AA contrast in both.
- **Works by keyboard and on small screens.** Focus is always visible, controls have 44 pixel targets, each long list has a link to skip past it, and the layout works down to 320 pixels wide with no sideways scrolling.
- **Tested with a screen reader.** I ran the main tasks with NVDA 2026.3 in Microsoft Edge and fixed what it found. Pressing Update matches is now announced. Show more keeps focus in place instead of sending NVDA back to the top. Each card's title is read before its score, and the button that opens a card's details names that card.

The colors, type, components and rules are written down in [DESIGN.md](DESIGN.md).

## Inside Exceed the Odds' admin page

With `?embed=eto`, and only when framed by an allowed site (`ALLOWED_PARENTS` in `web/src/parent.ts`), the matcher runs inside ETO's admin page:

- ETO sends its saved profile, and the matcher applies it. "Keep this profile" becomes "Save profile to ETO".
- "Add to shortlist" becomes "Send to funding pipeline". ETO adds the funder and the opportunity at Prospect and answers; the card then reads "In pipeline: Prospect". If ETO doesn't answer within 15 seconds, the page says so.
- The browser shortlist is off, and the hide list gains "Already in our pipeline" and "Declined or closed before", from what ETO reports.
- It signs in by itself with the ETO account (an Owner or Admin), because Google sign-in can't run inside a frame. The Google button is left out of the sign-in dialog here; the email code stays. See "Signing in" for how, and for what it opens.
- Opened any other way, `?embed=eto` changes nothing.

The two pages talk with `postMessage`. The matcher listens only to its parent window at an allowed origin, posts only to that origin, cleans every incoming message, and sends back only the profile and public facts about a grant. The messages:

| Message | From | Carries |
|---|---|---|
| `gm:ready` | Matcher | `protocol` version |
| `eto:profile` | ETO | the saved profile |
| `eto:in-pipeline` | ETO | `items`: match `key`, `stage`, `closed` |
| `gm:send` | Matcher | `item`: key, source, title, funder, EIN, website, link, deadline, amounts, catalog number, summary, reasons, cautions, website quote, score, tier |
| `eto:sent` | ETO | `key`, `ok`, `status` (saved, exists, error), `stage`, `message` |
| `gm:save-profile` | Matcher | the profile |
| `eto:profile-saved` | ETO | `ok`, `message` |
| `eto:assertion` | ETO | `assertion`: ETO's signed sign-in handoff, a compact JWS of at most 4096 characters. ETO sends it only after `gm:ready`, only to `https://rendellrich.github.io`. Anything else in that field is dropped. |

[`docs/embed-harness.html`](docs/embed-harness.html) stands in for ETO to try it by hand; the steps are at the top of the file.

### Background scoring for ETO

After each data refresh, the deploy workflow scores ETO's saved profile so ETO's count of new strong matches stays current without anyone opening the matcher.

- **How it ranks:** `web/scripts/score-eto.ts` uses the page's own ranking (`web/src/rank.ts`) and the same meaning model, on the data just exported.
- **What it sends:** it reads the saved profile from ETO with a key made in ETO's CRM, and sends back only the strong grants (key, name, funder, deadline).
- **What it keeps:** nothing about ETO is written to disk or to the site, and the log shows counts only.
- **When it runs:** only on `main` in this repository, and only when these repository secrets are set: `ETO_SUPABASE_URL`, `ETO_PUBLISHABLE_KEY` and `ETO_GRANT_MATCHER_KEY`. A failure never stops the deploy.

To check a profile locally without ETO, run `npm run score-eto -- --profile <file>` in `web/`. It prints the number of strong grants and records nothing.

## Private workspace (optional)

The Streamlit app (`app.py`, at [grant-matcher.streamlit.app](https://grant-matcher.streamlit.app)) still runs and has a signed-in workspace for an organization's own team. It is off unless the deployment has the secrets in `.streamlit/secrets.toml.example`. With them, people on the allowed list can sign in with Google and get:

- **Pipeline:** save any grant, foundation, or state program, then track status, deadlines, next steps, and notes
- **Organization:** the facts every draft draws on (mission, programs, budget, outcomes, board)
- **Write:** a letter of inquiry drafted for a saved funder from what it funded last year, or an uploaded application form with every question drafted, editable, and exported to Word (for a Word form, the answers are placed into a copy of the funder's own file)
- **Answer library:** every answer you approve is saved and reused in the next draft, so drafts sound more like you over time

Saved work lives in a separate private GitHub repository, not in this public one. Drafting uses the Claude API; drafts use only saved facts and approved answers, and missing facts become [bracketed placeholders] rather than guesses.

## How the federal score works

| Part | Effect |
|---|---|
| Mission similarity | Up to 70 points, by how far a grant sits above your mission's typical similarity to all grants |
| Key word coverage | Up to 30 points, weighted toward your rarest key words |
| "Other" eligibility only | minus 5, with a note to read the eligibility text |
| Requires 501(c)(3) and you do not have it | minus 40 |
| Requires cost sharing you cannot provide | minus 20 |
| Smallest award over 3 times your annual budget | minus 15 |
| Research grant (NIH or NSF announcement, or "research" in the title) | minus 35 |
| Aimed at tribes, state agencies, or overseas embassy programs | minus 20 to 25 |
| Research and development only | minus 8 |

Scores of 60 and up are labeled Strong, 35 to 59 Possible, and below 35 Long shot.

**The Possible cap.** Some items are held at 59, the top of Possible, whatever their points: a research grant (NIH research number, a research or fellowship title, NSF); a notice aimed at state agencies, tribes, embassies or insurance; a foundation that says it takes no unsolicited requests or gives only to preselected groups; a hand-kept or company program for other counties than the ones the profile names; a hand-kept program open by invitation only; and anything whose source has gone unread past its limit. Public Strong counts will fall when this ships, because items that used to be Strong can no longer be. The card then says "Not updated since <date>" for the last. The limits are the ones the weekly freshness check flags old at (`grantmatch/freshness.py`, `MAX_DAYS`): federal 3 days, foundations 45, hand-kept programs 90, a state's list 3, 10 or 14 days by its refresh job. An export with no read date (the Streamlit app's live data) is never capped for age. `grantmatch/match.py` and `web/src/score.ts` do the same, `web/test/caps.test.ts` and the parity test keep them in step, and [docs/accuracy-gate.md](docs/accuracy-gate.md) says how the hand-labelled gate checks it.

**Synonyms.** Key words count when the text has them exactly. A group of key words the text lacks also earns half credit (`SYNONYM_WEIGHT`, 0.5) when the text has another word from the group in `web/src/synonyms.json`, a reviewed list of about 120 groups of words nonprofits use for the same thing (dyslexia, literacy and reading; seniors, older adults and aging). A group counts once per record, at the weight of its best key word, however many of its key words the profile lists, and not at all when one of them is already an exact hit. Group words match as whole words (with an optional plural s), so a short term never matches inside a longer word. The card says "Uses related words for ..." so the credit is never hidden. The same file feeds `grantmatch/synonyms.py` and `web/src/score.ts`, for federal grants, foundations and state programs alike. `tests/fixtures/synonyms.json` holds cases both languages must answer the same way, including generic texts that must not match. To add a group, add it to the file with at least three terms, none already used in another group, then run the tests.

## How foundations are scored

| Part | Effect |
|---|---|
| Past grant purposes match your mission | Up to 60 points |
| Your key words in its past grants | Up to 15 points |
| Share of its grants that went to your state | Up to 20 points |
| Funded groups in the cities you list | plus 5, or plus 10 for three or more |
| Based in one of your cities | plus 5 |
| Community foundation serving your area | plus 15 |
| Community foundation in another state | minus 25 |
| Gives mostly outside your state (under 10% of grants) or not at all | minus 15 to 20 |
| Fewer than three grants last year | minus 20, and never rated Strong |
| Typical grant larger than your annual budget | minus 10 |
| Says it does not accept unsolicited requests | minus 30 |
| Mostly scholarships for individuals | minus 15 |

Foundations that check the box saying they only fund preselected organizations are hidden unless you ask to see them.

## Florida state programs

**The state catalog is back on the site (2026-12-01).** Its terms bar copying and republishing; it was paused on 2026-11-29 and off the site on 2026-11-30, and Ren restored it on 2026-12-01 after the Department of Financial Services gave permission by phone (written confirmation pending). [docs/state-coverage.md](docs/state-coverage.md) section (q) has the details, including how to hold it again. The export needs `florida.json.gz` on the `data-latest` release.

Florida's Department of Financial Services keeps the Catalog of State Financial Assistance, a list of every state program that pays money to local governments, nonprofits, and businesses. Many entries are money the Legislature set aside for a named organization; those are flagged and hidden by default. An entry counts as set aside when its award or application steps say so: a proviso or line item, a named recipient, "direct appropriation" or "sole source award", and similar wording. The catalog lists programs rather than open calls, so each result links to the agency for its next application window.

## California state grants

California's agencies post every grant and loan opportunity to the [California Grants Portal](https://www.grants.ca.gov/), which the State Library publishes as public-domain open data, updated daily. `grantmatch/california.py` reads that file and keeps the open and forecasted calls, in the same fields as Florida's programs so the same scorer reads them. Unlike Florida's catalog these are open calls, so each record also carries its open date, deadline, required match, whether it is a loan, and how the money is paid (most pay by reimbursement).

The data is refreshed daily and published with the release. On the site, the state tab follows the profile's state: a Florida profile sees Florida programs, an Arkansas, California, Illinois, Iowa, Kentucky, Maryland, Minnesota, Missouri, Montana, New Jersey, New York, Ohio, West Virginia, Wyoming or District of Columbia profile sees that state's (or the District's) grants, and a profile in any other state sees a plain note above the tabs: "No Alabama state catalog yet," the reason when the research established one, and that federal grants and foundations still cover the state. Such a state has no state tab unless it has hand-kept programs, county and city or state ones (below), and then the note says that is all the tab holds.

A call whose list or notice doesn't say who may apply is kept, and its card says "Who may apply isn't listed; read the notice" instead of "Open to nonprofits".

When the portal's applicant categories leave nonprofits out but the agency's own notes name them ("non-profit corporations", "all public and private entities"), the call is shown with a note to check the notice first.

## Illinois state grants

**Reading is paused pending the state's written OK (2026-11-25).** Nothing is asked of omb.illinois.gov or il.amplifund.com; the daily job republishes the last data unchanged, and the Illinois tab says so with the data's date. What follows is how the list is read when it isn't paused. [docs/state-coverage.md](docs/state-coverage.md) section (f) has the details, including that the pause takes effect once it is on main.

Under Illinois' Grant Accountability and Transparency Act, every state agency posts its Notices of Funding Opportunity to one public list kept by the Governor's Office of Management and Budget ([CSFA opportunity list](https://omb.illinois.gov/PUBLIC/GATA/CSFA/OpportunityList.aspx)): the title, agency, application window and award range. Notices run in the state's grants system link to a public AmpliFund page with the description, who may apply, award size and match; the rest link to the catalog's own notice and program pages. `grantmatch/illinois.py` reads the list and each page, daily, into the same record fields as California's. Who may apply comes from the state's own applicant categories ("Nonprofit Organizations"); only when a notice says "Others" or gives no categories does it read the eligibility text. A notice that says nothing either way (blank, "N/A" or "SEE NOFO") is kept, and its card says so. A notice whose funding restrictions or eligibility say "by invitation only" is left out (listed in the skipped grants review), since nobody can apply to it on their own; most are Natural Resources pass-through money for wildlife and fisheries. Community action agencies count as nonprofits. Programs that don't post a notice to the list are kept by hand in `data/local-IL.json`: the Illinois Arts Council's General Operating Support and Creative Projects grants (the Council posts only its public radio and TV grant as a notice), Illinois Humanities' Project, Collaborative Project, General Operating and Envisioning Justice grants, and the Attorney General's Violent Crime Victims Assistance, Domestic Violence Fund and Violence Prevention Special Project grants (crime victim money from ICJIA, such as VOCA, is posted to the list and isn't kept by hand).

Open calls are scored like Florida's programs, with three checks of their own:

| Part | Effect |
|---|---|
| Requires matching funds you cannot provide | minus 20 |
| A loan, not a grant | minus 25 |
| Pays by reimbursement only | a caution, no points off |

## Ohio state grants

**Reading is paused (2026-11-29): the list's robots.txt could not be read (certificate error).** Nothing is asked of api.obm.ohio.gov, grants.ohio.gov or grantsportal.ohio.gov; the daily job republishes the last data unchanged, and the Ohio tab says so with the data's date. What follows is how the list is read when it isn't paused. [docs/state-coverage.md](docs/state-coverage.md) section (q) has the details.

Ohio's grants policy (Office of Budget and Management, under ORC 126.22) requires every state agency that offers a state or federal funding opportunity to post it on the Ohio Grants Partnership site. Its [current opportunities](https://grants.ohio.gov/funding-opportunities/find-current-opportunities) table is filled from a public JSON list (`api.obm.ohio.gov/grants/getfundingopportunities`), and `grantmatch/ohio.py` reads that list daily: title, number, agency, application window, award floor and ceiling, total funding, match, the description, and the state's own eligible applicant types. Who may apply comes from those types: "Non-Profit" and "Faith-based Associations/Organizations" count; "Houses of Worship" alone does not. A listing with no types is kept with a note on its card. Each record links to the opportunity's public page on the Ohio Grants Portal. The list is short (about 15 open at a time), since many Ohio agencies also run calls on their own sites. Programs that don't post to the list are kept by hand in `data/local-OH.json`: the OneOhio Recovery Foundation's regional opioid settlement grants. The Ohio Arts Council and Children's Trust Fund post their calls to the state list, so they aren't kept by hand.

## Iowa state grants

Iowa agencies post their funding opportunities on [IowaGrants.gov](https://www.iowagrants.gov/storefrontFOList.do), the state grants system. `grantmatch/iowa.py` reads its public list daily (ID, agency, program, title, posted date, final deadline) and each opportunity's page (award range, project dates, whether it recurs, program officer, description). Iowa's listing has no field for who may apply, so it is read from the description: one that names nonprofits as applicants keeps the grant; one that limits it to cities, counties, school districts or employers, or says nonprofits can't apply, leaves nonprofits out (the skipped report quotes the sentence); and one that says neither is kept with a note to read the notice. Department of Education grants that don't name nonprofits are taken as school and district grants. A nonprofit named only as a vendor ("can outsource the website to a non-profit") doesn't count. The program officer's email is left out: the site hides addresses from scripts, and the name and phone are kept. Use `show` in `data/skip-review.csv` when the description reads wrong. About 18 are posted at a time, about 8 of them open to nonprofits. A list that starts "Eligible borrowers: businesses" isn't read as a limit (it often goes on to name nonprofits), and neither is "only an eligible taxpayer" (a nonprofit that owns the building is one). Programs that apply outside IowaGrants are kept by hand in `data/local-IA.json`: the Iowa Arts Council's Art Project and Cultural Capacity Building grants (applied for in SlideRoom), and the State Historical Society's Historical Resource Development Program. Iowa's youth grants (Workforce Development internships, Volunteer Iowa's AmeriCorps) go through IowaGrants, so they aren't kept by hand.

## Washington state grants

[FundHubWA](https://fundhub.wa.gov/funding/) is the Washington Department of Commerce's funding portal, and `grantmatch/washington.py` reads its public JSON API daily: each state-funded listing's status, window, agency, award range, cost share, eligibility and the portal's own audience tags (the federal listings are on Grants.gov already). It was held from November 29 to November 30, 2026, because the Department's conditions of use bar exploiting its information "for commercial purposes". Under Ren's policy of November 30, 2026, made while Grant Matcher charged nothing, that bar alone no longer held a source: fundhub.wa.gov is released, flagged `noncommercial_only` with the clause quoted in [data/noncommercial-hosts.json](data/noncommercial-hosts.json), and every record's note says so. robots.txt disallows nothing and the privacy policy has no bar. The portal's contact lines (names, email addresses, phone numbers) are not kept; each card says to see the program page. 12 state listings are open now, 10 of them to nonprofits (a listing that names 501(c)(3) organizations in its "Who is eligible" text counts even without the portal's Nonprofits tag). The four programs kept by hand in `data/local-WA.json` still show beside them: the Department of Health's youth cannabis and tobacco prevention grant, the Gorge Community Foundation's grants for Klickitat and Skamania counties, the Innovia Foundation's community grants for 10 eastern Washington counties and The Health Care Foundation's grants for Cowlitz and Wahkiakum counties.

## North Carolina state grants

The [Grant Opportunities table on NC.gov](https://www.nc.gov/your-government/all-nc-state-services/grant-opportunities) lists about 85 rows (category, program, agency, description) that link to each agency's own program page. `grantmatch/northcarolina.py` reads it weekly. It is a catalog of standing programs like Florida's, not a list of dated calls: no row has a deadline, award size or eligibility field, so each record says to open the program page for the current round and none claims a date. One record is kept per program page (many appear under several categories). Who may apply is read from the row's description only: a description that names organizations, nonprofits or the like keeps the program; one that names only local governments, businesses, farmers or schools leaves nonprofits out (the skipped report says why); one that says nothing, as the umbrella pages do, is kept with a note to read the program page (47 programs are kept: 6 name organizations or nonprofits, and 41 say nothing, so each is marked eligibility unknown and is not counted as open to nonprofits; 26 more rows, plainly for governments, marinas, businesses or schools, are left out). Wisconsin and Texas rows whose page names no kind of applicant are marked the same way. The terms (nc.gov/disclaimer-terms-use) grant permission to copy and distribute information "for non-commercial use, provided they are copied and distributed without alteration and appropriately cite to the source", so the table's wording is copied as written, every record names its source, and the source is flagged `noncommercial_only`. The privacy policy's copyright paragraph adds that permission "to use content beyond fair use" is asked of the webmaster; the terms already grant this use, but whether to keep this reading is Ren's call ([data/noncommercial-hosts.json](data/noncommercial-hosts.json)).

## Wisconsin state grants

`grantmatch/wisconsin.py` reads the Department of Health Services' [list of current grant solicitations](https://www.dhs.wisconsin.gov/business/solicitations-list.htm) weekly: the rows that are requests for applications (a request for bids is a purchase), each with its overview and eligibility from the Department's own page. This is one agency, not a statewide list; the Department of Natural Resources' grant program list (about 60 programs, mostly for local governments, no dates) and other agencies' pages were not built. Wisconsin.gov's policy says "the material is for the noncommercial use of the general public" and asks permission only for use "outside of the fair use provisions", so the source is flagged `noncommercial_only`; whether to keep this reading is Ren's call. Staff contact lines are not kept.

## Michigan state grants

The [MI Funding Hub](https://mifundinghub.org) is run by the Michigan Municipal League with the Michigan Department of Labor and Economic Opportunity. Its list fills from a script and its robots.txt keeps out every address with a query (`Disallow: /*?`) except `?grant=` pages, so `grantmatch/michigan.py` never asks for the list: it reads the grant sitemap (about 1,500 pages, each with the day it last changed) and then single grant pages, at least 3 seconds apart (the robots.txt Crawl-delay), at most 150 a week. It reads the pages the sitemap says changed since the last run, newest first, and keeps what each page decided in the data file's own `crawl` section, so the list fills in over several weeks and a later run reads only what changed. Kept: pages whose Source is not Federal (those are copies of Grants.gov notices), whose Status is open or forecasted and whose deadline has not passed. Eligible applicants are the Hub's own list. The Hub's contact lines are not kept. Only a privacy policy is linked from the site, and it bars nothing about reading the grant pages.

## Texas state grants

`grantmatch/texas.py` reads two public lists weekly: the Health and Human Services Commission's [Request for Applications table](https://resources.hhs.texas.gov/rfa) (its open grants only, with each summary) and the grant notices in the Texas Register's "In Addition" section (the newest eight weekly issues; a notice is kept when it is a funding availability notice, request for applications or request for proposals that says it funds grants, and its deadline is still ahead). HHSC's policy grants permission to copy and distribute its information "for noncommercial and nonprofit use" on conditions, so those records are flagged `noncommercial_only` and each says it is not endorsed by the State of Texas and names HHSC as the source with its address and the date copied. The Secretary of State's policies bar nothing. This is not a statewide list. The state's eGrants funding schedule was left out: its newest dates are in 2023 and 2024.

## West Virginia state grants

[grants.wv.gov](https://grants.wv.gov/) is a SharePoint site whose AvailableGrants list holds each agency's grant listings, and the site's own public REST API returns the list as JSON with no login. `grantmatch/westvirginia.py` reads it: title, agency, type of grant, who may apply (the state's EntityEligible text), posted and due dates, a forecast note, the details, guidelines and how to apply, links and the first contact's name and phone. Email addresses are taken out of every field: an address in the text ("respond by email to ...") reads "the contact on the state's page" instead. The list is never pruned (124 rows, most past due or last touched in 2023), so a row whose due date has passed is dropped, and so is one with no due date unless its forecast says it is ongoing or rolling; both are listed in the skipped grants review. Who may apply is the state's own wording: one that names nonprofits, 501(c)(3) groups, community action agencies or "any legal entity" keeps the grant; one that names only governments, districts or businesses leaves nonprofits out; nonprofits named only as reviewers don't count; and a blank one is kept with a note to read the notice. Only a plain exclusion ("nonprofits are not eligible", "not open to nonprofits") closes a grant; unclear wording, a limit ("may not receive more than") or a partner route ("cannot apply directly") keeps it open with the state's words on the card. About 7 listings are current at a time.

## New Jersey state grants

The Treasury Grants Office's [State Grant Opportunities](https://www.nj.gov/treasury/grants-management/opportunities/state) page is read from a plain CSV beside it, one row per call: category, title, a link to the notice, the agency and the deadline (a date, or "Rolling"). `grantmatch/newjersey.py` reads it. The file has no description and no field for who may apply, so every call is kept with a note to read the notice, as Iowa's are when the description says neither way, except one whose title plainly says it is for municipalities or counties ("... Municipal Grants", "County Environmental Health Act Grants"), which is marked as not open to nonprofits unless the title also names nonprofits or a county college. Each call is keyed by its whole title, so "Round 1" and "Round 2" stay apart. A call whose deadline has passed is dropped. About 30 are open at a time, most of them Environmental Protection programs, and the page says the list isn't complete.

West Virginia and New Jersey refresh weekly in one job, `.github/workflows/refresh-states.yml` (Mondays at 13:17 UTC), which runs `grantmatch/refresh_states.py` over every state in the registry that has no daily job: West Virginia, New Jersey, New York, the District of Columbia and Minnesota, and, once this is on main, Arkansas, Kentucky, Maryland, Missouri, Montana and Wyoming. The workflow estimates 2 to 3 billed minutes a run, 8 to 15 a month, for the first five; the other six (an estimate made while North Dakota and Tennessee were still read), were estimated at 4 to 6 more a run ([docs/state-coverage.md](docs/state-coverage.md) section (d)). Until a run publishes a state's file, that state ships from its snapshot in `data/`, which the export reads when the release has no copy. The export leaves out any call whose deadline has passed since the snapshot was made (for every open-call state, not Florida's catalog or the hand-kept lists), and the state tab says when its data was updated. Weekly means a call a state opens mid-week can show up to a week late, while closed calls still drop out at every site export. The job doesn't start a deploy itself (it isn't in `deploy-site.yml`'s `workflow_run` list); the next deploy, which the federal refresh triggers twice a day, picks the new files up. `skipped-report.yml` downloads the skipped lists and data files of the first five, but their registry entries still say `"in_skip_report": False`, so a missing file isn't reported. A `deploy-site.yml` push-path change is still not made ([docs/state-coverage.md](docs/state-coverage.md)).

## New York state grants

The Statewide Financial System's public [Search for Grant Opportunities](https://esupplier.sfs.ny.gov/psp/fscm/SUPPLIER/ERP/c/NY_SUPPUB_FL.AUC_RESP_INQ_AUC.GBL) page needs no login. `grantmatch/newyork.py` reads its grid with one request: Event ID, agency code, title, status, who is eligible and the due date. The state's list has no link to a single opportunity, no description and no award amount, and cuts titles at 50 characters, so every card links the search page, gives the Event ID and says so; and because only titles can be matched, New York calls rank on less than other states'. Agencies show as codes, except DOL01, which the list itself spells out. A call whose eligibility leaves out Not-For-Profit isn't shown as open to nonprofits. The run stops, keeping the last file, if the page says it has more rows than were read. 36 calls were open on November 25, 2026, 32 of them to nonprofits. Whether the state's online terms reach an anonymous reader is a judgment call: they bind people who enroll for an account and say nothing about anyone else, and this project reads them as not covering it. See [docs/state-coverage.md](docs/state-coverage.md) section (e).

## District of Columbia grants

The [District Grants Clearinghouse](https://communityaffairs.dc.gov/node/26) is a table of District agencies' grant notices, with a short table of the Mayor's community grants. `grantmatch/districtofcolumbia.py` reads both with one request (robots.txt asks for 10 seconds between requests). The listings are DC.gov content, licensed [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) and reformatted here; the site names the source and the license. The tables don't say who may apply, so every call says to read the notice, except a grant whose title says it is for local education agencies. A row whose deadline has no year is left out. 10 calls were open on November 25, 2026.

## Minnesota state grants (two agencies)

This isn't a statewide list: the state's Find a Grant page answers scripts with a bot check. `grantmatch/minnesota.py` reads two agencies' own pages, the [Department of Health's open grants](https://www.health.state.mn.us/about/grants/index.html) and the [Office of Justice Programs' funding page](https://dps.mn.gov/divisions/ojp/ojp-grants/funding-opportunities), and the site says "two agencies, not a statewide list" wherever it names the source. Each call carries the agency's own eligibility list; one that names no nonprofits, community or faith-based groups, or that limits the call to a kind of hospital, isn't shown as open to nonprofits. Intent-to-apply dates are on the card. Request for proposals PDFs are linked, not read. 13 calls were open on November 25, 2026, 7 of them to nonprofits.

New York, DC and Minnesota are read by the same weekly job (`refresh-states.yml`). Until a run publishes their files, they ship from snapshots in `data/` made November 25, 2026; closed calls drop out at each export and the state tab shows the date.

## Arkansas, Kentucky, Maryland, Missouri, Montana and Wyoming (partial)

None of these is a statewide list, and the site says so wherever it names the source. Each is read from web pages through `grantmatch/webpages.py`, which asks for every page under the crawling rule (`cycles.fetch_page`: the project's user agent, robots.txt and the terms blocklist first).

- **Arkansas** (`grantmatch/arkansas.py`): the [Arkansas Arts Council's art grants page](https://www.arkansasheritage.com/funding/art-grants), one agency. General Operating Support, the Arts in Education major grants and Arts on Tour (3 calls). Mini grants and artist grants aren't read.
- **Kentucky** (`grantmatch/kentucky.py`): the [Kentucky Arts Council's grant pages](https://artscouncil.ky.gov/grants/), one agency: Kentucky Arts Partnership and Kentucky Arts Rising (2 calls). Nothing outside `/grants/` on that host is asked for.
- **Maryland** (`grantmatch/maryland.py`): the State Grants table on the [Department of Commerce's nonprofit page](https://business.maryland.gov/nonprofit-opportunities/), a short list (4 calls). It doesn't say who may apply, so every card says to read the notice.
- **Missouri** (`grantmatch/missouri.py`): the Department of Natural Resources' [grant notices](https://dnr.mo.gov/public-notices-comments?field_pub_notice_topic_name_value=grant), the [Missouri Arts Council's grant pages](https://missouriartscouncil.org/grants/) and [ServMO's grant page](https://serv.mo.gov/grant-opportunities/) (8 calls, some of them loans). [mo.gov's data policy](https://mo.gov/data-policy) requires its disclaimer where the data is used: the words are in `web/src/disclaimers.json`, and the result lists, the shortlist, the CSV, summary and calendar downloads, both emails, what is sent to ETO and the skipped report add them to anything that lists a Missouri call. A new place that lists state calls has to add them too.
- **Montana** (`grantmatch/montana.py`): the [Montana Arts Council's grant pages](https://art.mt.gov/artsed), one agency: Arts Education Experiences, Arts in Health and the monthly Strategic Investment Grants (3 calls). The apprenticeship for individual artists isn't read.
- **Wyoming** (`grantmatch/wyoming.py`): the [Wyoming Arts Council's grant pages](https://wyoarts.state.wy.us/grants/), one agency (4 calls, 3 open to nonprofits; some open in 2027).

North Dakota and Tennessee are held since November 29 ([docs/policy-scan.md](docs/policy-scan.md)): the calls read from their arts agencies' pages are removed, and their adapters (`northdakota.py`, `tennessee.py`) are kept but run by no job.

Counts are as read on November 26, 2026 (Kentucky and Missouri November 27). A page that changes shape stops that state's run and keeps its last file; because these are hand-written pages, that is expected now and then. They ship from snapshots in `data/`. The weekly state refresh takes its list from the registry, so it reads them too once this is on main; they join the Friday skipped grants report only once `skipped-report.yml` downloads their files. A rolling or undated call from these pages is listed only while its page says it is taking applications and none of a list of known closed, paused or out-of-money phrases appears; a closure worded another way could be missed until a person checks ([docs/state-coverage.md](docs/state-coverage.md) section (g)).

The other 10 web-page states weren't built. Oklahoma and South Dakota were skipped by Ren's decision on 2026-11-27 ([docs/state-coverage.md](docs/state-coverage.md) section (g)). Virginia's Governor's grants directory and Criminal Justice Services pages are read on permission (verbal, by phone to Ren, 2026-11-27, not yet in writing, and given again by phone on 2026-11-28), but gave no call that could be entered (sections (l) and (m)). Oklahoma has one statewide program entered by hand from another funder (section (p)); Virginia's was removed when its site's policy turned out to rest on one that was never read ([docs/policy-scan.md](docs/policy-scan.md)). Idaho, South Carolina and Utah gave no list to build from on the pages read. Nor did Connecticut (its pages are held since the November 28 policy scan: [docs/policy-scan.md](docs/policy-scan.md)), Georgia (no call ahead that a nonprofit can apply to), Kansas (one open call) or Michigan (about 1,500 grant pages, not practical to read), checked further on 2026-11-27 (section (j)). Each state's reason is in section (b), and the pages read and left unread are listed in sections (h) and (j). Not every page was read elsewhere either: no grant page was read for South Dakota.

## Adding a state

Every state and DC has one entry in `grantmatch/states.py`: its status (built, next, decide, html, blocked, none or unchecked) and its source. `blocked` is for a state whose key grant pages we may not or cannot read (robots.txt, terms that bar automated or commercial use, or a site that turns scripts away); nothing is read from them. `unchecked` is for a state the research couldn't establish; the site's note for it claims nothing beyond "not read in yet". `STATE_PROGRAMS`, which the export reads, comes from the built entries, and the export publishes every state's status in `meta.json` so the site can say when a state has no catalog. A source whose terms bar commercial use is flagged `noncommercial_only` and registered in `data/noncommercial-hosts.json` with the clause quoted and its `bar_type`. Since December 1, 2026 (paid plans), a commercial-use bar means hold; the sources released before then ship as facts-only stubs outside every paid file until Ren rules (`grantmatch/noncommercial.py`); robots.txt disallows, bars on automated reading or copying, logins, bot checks, permission-required clauses and unreadable policies still hold a source. To add a state, write an adapter that produces the same record fields as `ohio.py` (with `--out`, `--skipped` and past-deadline rows dropped), set its entry to `built` with its file, source, catalog label, module, `pages` (the public pages the list is read from, which the freshness check opens), `report` (its heading in the skipped grants review) and `refresh` (`None` until a refresh job has run it). The weekly `refresh-states.yml` job takes every built state whose `refresh` is weekly or `None` from the registry, so no workflow change is needed to read it. Set `"who_listed": False` when the list never says who may apply. Set `"in_skip_report": False` until `skipped-report.yml` downloads its skipped file. The state tab, the exports and `grantmatch/skipped.py` need no change (the site's "For <state> state grants" note and footer sentence in `web/src/app.tsx` are written by hand): the report's sources, headings, arguments (`--<file>`) and expected files come from the registry (an adapter for web pages can build on `grantmatch/webpages.py`), though `skipped-report.yml` still has to download the state's skipped file and pass its data file. Florida is in the registry too but keeps its own export, and `tests/test_florida_unchanged.py` checks that its records and scores stay the same.

## County and city programs

No public catalog lists county and city grants, community foundation and United Way grant cycles, children's services council calls, or the state agency calls Florida's catalog leaves out (federal money the state passes through, such as AmeriCorps, and statewide councils such as Florida Humanities), so they are kept by hand in `data/local-FL.json`, one entry per program, from the program's own page: the counties it serves, who can apply, whether it requires 501(c)(3) status, the application window when there is one, and the date the page was checked. `grantmatch/local.py` checks every entry (a bad date, an unknown county or a repeated name stops the export) and adds them to the Florida tab, keyed `fl:local-<slug>`. Each entry's `level` is `State`, `County`, `City`, `Children's services council` (a property-tax children's board; none is listed now), `Community foundation`, `United Way` or `Regional funder` (a private or electric cooperative foundation); a statewide entry lists its counties as `["Statewide"]` and gets no place rule. They score like state programs, with two more rules: points off when your cities are outside the county, and when the program requires 501(c)(3) status you don't have yet. Word rarity and the similarity median are still measured on the state programs alone, so adding or editing an entry never changes a state program's score. The weekly website check reads each program's page, and its closing date goes into `changes.json` like a federal deadline.

Other states can have the same kind of list: `data/local-<ST>.json`, keyed `local-<st>-<slug>` so keys never clash with Florida's. Illinois, Iowa and Ohio have lists of state calls their adapter can't see; Alaska, Arizona, California, Delaware, Illinois, Maryland, Nevada, New Jersey, New York, Pennsylvania and Texas have county and city programs. A first batch, entered November 25, 2026, also put 6 Miami-Dade programs in Florida's list. A state with a state catalog shows them in its tab. A state without one whose list holds only county and city programs gets a "local programs" tab, with a note above the tabs saying so; no state is in that case now. Massachusetts has no catalog, only state programs entered by hand: its tab is named "programs" and the note says it is not a statewide list. Kansas was the same until the county pass of November 29 added community foundation and cooperative programs; its tab is now named "Kansas programs" with the partial-list note. A city program, or one that leaves part of a county out, names the places it serves (`places` or `exclude_places`, with the `area` the card shows), and `source_note` records something the program's page gets wrong or that couldn't be checked. A required `match` takes points off as a state call's does, and `requires_501c3` is left `null` when a fiscal sponsor or another route will do or the page doesn't say: no points come off, and a profile without 501(c)(3) status sees "Check tax status" on the card and in its summary. Alabama, Georgia, Louisiana, Oklahoma, South Carolina and Texas have no catalog either: since November 28, 2026 each has one statewide program and some community foundation or regional funder programs, entered by hand (Texas keeps its county and city programs too), and Mississippi's state calls are joined by community foundation programs. Their tab is named "<state> programs" and the note says it has only programs entered by hand, state or local, as a partial list. Delaware and Pennsylvania have no catalog and hold statewide and local programs too (Pennsylvania keeps its Philadelphia entries), so their tab is named "<state> programs" with the same note. Alaska, Arizona, Colorado, Hawaii and Idaho have no catalog either: since November 29, 2026 each has a statewide program (a foundation's or a humanities council's; Alaska has two foundations' and one council's) and, except Hawaii, some local programs, under the same tab and note. Indiana, Maine, Michigan, Nebraska and Nevada have no catalog and one statewide funder each (Maine's has two programs): Michigan, Nevada and Indiana (a private foundation) use the same tab and note, and Maine and Nebraska (a humanities council's calls) use Massachusetts's. New Hampshire, New Mexico, Oregon, Rhode Island and South Dakota have no catalog either: since November 29, 2026 each has at least one statewide funder's program, and New Mexico, Oregon and South Dakota local ones too, under the same tab and note. Washington's list, with one state call and community foundation and regional funder programs, has had that tab and note since the same day. Connecticut, North Carolina, North Dakota, Tennessee, Utah, Vermont, Virginia and Wisconsin have no catalog either: since November 29, 2026 each has at least one statewide funder's program (some narrow or between rounds), and North Carolina, North Dakota, Tennessee, Vermont and Virginia local ones too. Those five use the same "<state> programs" tab and note; Connecticut (one preservation grant), Utah and Wisconsin, with statewide programs only, use Massachusetts's. Arkansas, Kentucky, Maryland, New Jersey, New York and West Virginia have community foundation, regional funder or county government programs in their state tabs. A scan on November 28 removed 17 entries whose site's policy was not read, or not read in time, and held those sites ([docs/policy-scan.md](docs/policy-scan.md)); on November 29 the sites with no record either way were read, 51 more entries were removed and their sites held. Pages that may not be read automatically are listed for a person in `data/check-by-hand.json`, and counties looked for with nothing to enter in `data/county-notes.json`; neither is a source. Deploys, the website check and the page watch pick up every state's file. [docs/county-coverage.md](docs/county-coverage.md) has the entry format, the coverage by county, what was left out and why, and the plan.

A program that takes applications any time gets `"rolling": true` (and no `closes`). One that is between rounds (no window open or announced, not rolling, and its website not saying applications are open at the last weekly check) loses 15 points and gets a "Between rounds" caution, so programs a nonprofit can apply to now or soon rank first; `score.ts` and `rank_more.py` apply the same rule.

To add or change one, check that the site's robots.txt and terms allow it (docs/county-coverage.md), edit the file from the official page, update `checked`, and run `python -m grantmatch.local` to check every state's file.

## Local funders to ask

Below the results, a folded section lists the local governments in the profile's state that get HUD formula money, for states with a catalog and without one. It shows the ones near the profile's counties or cities, with a button for the whole state.

**What it is not.** These are funders to ask, not open grant calls. HUD money going to a government doesn't mean it funds nonprofits now, and CDBG money for public services is limited and varies. Nothing in the list is scored, ranked, given a deadline or said to be open to nonprofits. It stays out of the results, the counts, the shortlist and the downloads, and neither scorer reads it.

`grantmatch/funders.py` builds `data/funders.json.gz` from two free U.S. government files: HUD's FY 2026 formula program allocations (CDBG and HOME amounts) and the Census Bureau's 2026 Government Units listing (ids and the websites governments reported). No key, account or paid source. It keeps no street address, person's name or email address, and a website is only ever the Census file's: none is guessed, opened or checked. The export writes one small public file per state (`funders-<ST>.json`). [docs/county-coverage.md](docs/county-coverage.md#local-funder-directory) has the license evidence, the matching rules, what didn't match and the counts per state. It is remade by hand once a year:

```bash
python -m grantmatch.funders --out data/funders.json.gz
```

### Recurring local government programs

A tab after the open-call tabs (and before the Shortlist) lists each HUD CDBG entitlement grantee in the profile's state once: 1,249 of the directory's 1,264 governments (the 50 states, DC and Puerto Rico: HUD's four insular areas, AS, GU, MP and VI, get CDBG but are not in the directory). Public services are an eligible use of CDBG, capped at 15% of the grant plus 15% of the prior year's program income, and plenty of grantees spend CDBG only on their own projects; some open a yearly application for nonprofits. Whether and when a given government does is not known here. The 15 HOME-only governments are left out, since HOME mostly funds housing developers; they stay in "Local funders to ask" above. Each card shows the government, its county or counties, the FY 2026 CDBG amount, "up to 15% for public services" labelled as an estimate and a ceiling, the Census website (never guessed or checked) and the HUD source, under this label on every card: "Recurring local program. Some cities and counties that get CDBG open a yearly application for nonprofits (often called subrecipient or public services funding); others spend it on their own projects. Check their community development page for this year's round."

**What it is not.** No deadline, countdown or "open" status. A listing is Strong with a place match (a typed city or county the government covers) and a mission match on community development, housing, youth, seniors or social services wording, and Possible with a place match alone. Governments with no place match are still shown, one card each, under "Elsewhere in your state", and are not counted. These counts are the tab's own: they are not added to the headline strong matches, ETO's count, the shortlist or the downloads, and neither scorer reads them (`web/src/localprograms.ts`). No new file is exported and no person's data is read.

## Skipped grants review

Every refresh leaves some grants and funders out on purpose, and each one now says who and why, so the reasons can be checked rather than trusted:

| Source | Left out or hidden | Written by |
|---|---|---|
| Grants.gov | Open and forecasted opportunities nonprofits can't apply for, with who can (flagged when the eligibility notes mention nonprofits after all), and any whose details couldn't be read | `grantmatch/fetch.py --skipped` |
| California portal, Illinois notices, IowaGrants, Ohio list, grants.wv.gov, New Jersey list, New York search, District clearinghouse, Minnesota agency pages, Arkansas, Kentucky, Maryland, Missouri, Montana and Wyoming pages | Rows dropped (deadline passed, no title, no due date and not rolling, listed twice), and calls the state says nonprofits can't apply for. `skipped-report.yml` downloads the West Virginia, New Jersey, New York, DC and Minnesota files; Arkansas, Kentucky, Maryland, Missouri, Montana and Wyoming join the weekly report only once it downloads theirs | `california.py`, `illinois.py`, `iowa.py`, `ohio.py`, `westvirginia.py`, `newjersey.py`, `newyork.py`, `districtofcolumbia.py`, `minnesota.py`, `arkansas.py`, `kentucky.py`, `maryland.py`, `missouri.py`, `montana.py`, `wyoming.py` |
| Florida catalog | Programs not open to nonprofits, and money set aside for a named organization | read from `florida.json.gz` (back on 2026-12-01) |
| Private foundations, community foundations | Every return read but not listed: no grants to organizations, funds only charities it picks with no way to apply, or no return in the two newest filing years | `foundations.py`, `community.py` (`skipped.jsonl.gz`) |

Each Friday `grantmatch/skipped.py` (workflow `skipped-report.yml`) joins them into `skipped-grants.csv` on the data-latest release, one row per grant or funder with a plain reason and the date it was first seen, and replaces the body of the open `skip-review` issue with counts by source and reason, what is new since last week, every federal and state row, and the largest foundations left out. A comment marks weeks with new entries. To record a decision, add a row to `data/skip-review.csv` (source, id, decision, note); every later report shows it. Decisions use `justified` (the skip is right), `check` (it may be wrong; read the notice), `fixed` (a filter rule was wrong and has been changed, so the grant now shows) `show` (a one-off the filter can't tell apart: the site build puts that state program back, with the note at the front of who can apply) and `hide` (the opposite: a state program listed as open to nonprofits that they can't really use, such as a student scholarship with no application; the site build takes it off and the report lists it as hidden after review). A shown state program whose eligibility was a guess ("read the notice") can be marked `confirmed`: the note, from the notice itself, replaces the guess on the card. Federal grants and foundations aren't affected by `show`, `hide` or `confirmed`.

## Sources researched and not added yet

- **Blocked.** 11 states have grant pages this project may not or cannot read: robots.txt keeps the crawler out, the terms bar automated reading or copying, or the site turns scripts away (Alabama, Colorado, Indiana, Louisiana, Maine, Nebraska, Nevada, New Hampshire, New Mexico, Rhode Island, Vermont). Nothing is read from them (all 11 have programs entered by hand from other sites that allow it). Massachusetts is no longer among them: 9 calls posted on mass.gov are entered by hand on permission (verbal, by phone to Ren, 2026-11-27, not yet in writing, and given again by phone on 2026-11-28), beside two Technology Collaborative calls, 11 in all; some are between rounds, and this is not every Massachusetts call. The Department of Elementary and Secondary Education's site is still left out ([docs/state-coverage.md](docs/state-coverage.md) sections (k), (l) and (m)).
- **Other states, surveyed November 2026.** [docs/state-coverage.md](docs/state-coverage.md) has what was recorded for each. **Alaska**, **Hawaii** and **Pennsylvania** have machine-readable lists that aren't built: on 2026-11-25 Ren decided to leave them out (Pennsylvania left out; Hawaii and Alaska left out for now). Alaska's is an all-notices RSS feed with about one grant a week in the one snapshot taken, Hawaii's an undocumented procurement API where 6 posted titles contained "grant", with no eligibility field, Pennsylvania's the site's own search proxy. For 12 states the grant pages checked are web pages, a bid board or a dashboard, not a data file: they gave no list to build from or no call to enter, were skipped, or have calls entered by hand and no list built (Mississippi and Massachusetts), and 3 had no current list anywhere the research looked (Arizona's is behind a login, Delaware has past awards only, and Oregon's lists are empty). Massachusetts and Mississippi, the last two unchecked, were closed out on 2026-11-27 (section (k)).
- **Florida's state ad portal (MyFloridaMarketPlace).** Since March 2022 state agencies post solicitations in the Vendor Information Portal, which has a public search and an Excel export button but no published data feed. Its "Grant Opportunities" ad type had 71 ads from 2022 to November 2026 (mostly Children and Families and Health). The portal stopped answering scripted requests after a few searches, and an ad marked OPEN can be past its application deadline (the deadline is inside the RFA), so it isn't read automatically. Agencies' own funding pages are better sources: the Department of Health posts every RFA with its deadline on its Grant Funding Opportunities page.
- **Company programs.** `data/corporate.json` names 35 company foundations, as labels only. The 10 programs once written up there (Walmart, Publix, Truist, TD Bank, Albertsons, Kroger, Mosaic, Duke Energy, Target, Bank of America) were removed on 2026-11-29: each company's terms bar this use or a linked policy couldn't be read, and the sites are held ([docs/policy-scan.md](docs/policy-scan.md)).

## Profile and shortlist on any device

On a paid plan the page saves the profile you last searched with (and the mission vector your browser made, so another device doesn't download the model) and the whole shortlist to the account, in the `profiles` and `shortlist_items` tables (`supabase/migrations/20261120140000_saved_workspace.sql`, `web/src/sync.ts`, `web/src/accountsync.tsx`). Another device that signs in loads them: the saved profile replaces the example unless you already searched this visit, and the shortlist follows the rules below.

- The browser keeps its own copy as before, and remembers which account and version it came from and whether it changed since.
- On sign-in a clean copy takes the account's; a changed one, or one never linked to an account, is merged with the account's and saved. A copy from a different account is replaced, never mixed in.
- A save names the version it started from. If another device saved in between, the server returns its copy, the page merges the two (every item on either list, the newer copy of each) and saves again. A grant removed on one device while another changed the list can come back; removing it again sticks.
- The "On any device" box shows the last save time, or says when a save or load failed. A failed save stays marked as changed in the browser and is tried again after 30 seconds, when the connection comes back, or on the next visit.
- "Stop saving and delete the account copy" turns it off and deletes the saved profile and shortlist. Free accounts keep everything in the browser only.

## Consultant client profiles

A Consultant account keeps up to 10 client profiles (`supabase/migrations/20261120180000_client_profiles.sql`, `web/src/clients.tsx`). A Client menu above the profile opens a client: the page saves anything not yet saved for the one on screen, then loads the other's profile and shortlist. A new client starts blank. Rename and Delete act on the client that's open; the last one can't be deleted. Each device remembers the client it last had open. Pro keeps a single profile and sees no menu.

**Emails** (`supabase/migrations/20261120200000_client_emails.sql`). The weekly email is turned on per client and uses that client's saved profile; each client remembers which matches it was already sent. The account picks one email per client or one combined email with a section for each client. Deadline reminders cover every client's shortlist: turning them on sends each client's open deadlines, and after that the open client's set follows its shortlist. Each reminder says which client the grant is for. A Consultant account that had the weekly email before clients keeps it for its first client.

## Signing in

People sign in with a code sent by email, or with Google; there are no passwords (`web/src/signin.tsx`). The Google button shows only once the Google provider is switched on in Supabase (the page reads Supabase's public auth settings). Google sends people back to the page, which finishes the sign-in itself (PKCE). Someone who used the email code before and then picks Google with the same address gets the same account.

**Inside ETO's admin page** the matcher signs in with ETO's own account, with no click (Google refuses to run in a frame, so the button is hidden there). It is a signed handoff, built to the contract ETO shares:

1. After the matcher posts `gm:ready`, ETO posts `eto:assertion` with a compact JWS: ES256, header `kid` `gm-eto-2026-11`, claims `iss` `exceed-the-odds`, `aud` `grant-matcher`, `sub`, `email` (lowercase), `role` (`owner` or `admin`), `iat`, `exp` (`iat` + 60 seconds) and `jti` (a uuid).
2. The page sends it to the `eto-signin` function (`supabase/functions/eto-signin`, with the check in `supabase/functions/_shared/eto-assertion.ts` and ETO's public key in the same file). The function accepts only ES256 with that `kid`, the right issuer and audience, an `exp` not more than 60 seconds after `iat` (5 seconds of clock difference allowed), an Owner or Admin role and a sane email. It burns the `jti` in `public.eto_jti`, so an assertion works once. It finds or makes the matcher account for that email, and returns only `{ email, token_hash }`: no link, and no token in any address.
3. The page calls `verifyOtp` with the token hash, unless it is already signed in as that email, then asks the search again. If any step fails it says so in one line and the email-code sign-in is still there.

What it opens: **full search results for 12 hours**, for that email, granted in the matcher (`public.eto_access`, read by `record_search`). It does not change the account's plan, so the saved workspace, the weekly email, billing and Consultant stay what the account has paid for (and none of them shows inside ETO's page anyway). The access is account-wide for the email: the same account opened outside ETO's page, in the same browser, also gets full results until it ends. Each new handoff renews it. An existing matcher account with the same email is reused. Only an ETO Owner or Admin can get one; nothing about families, students or donors is sent.

Deploying `eto-signin` (by hand, like ingest; it is not in the Deploy functions workflow). Apply the migration `20261129120000_eto_signin.sql` first, then:

```
supabase functions deploy eto-signin --project-ref lthfecwgvpekrjjqszof
```

It uses the function environment's own `SUPABASE_URL` and service role key, and `ALLOWED_ORIGINS` as the search function does. To rotate ETO's signing key, replace the key (and its `kid`) in `_shared/eto-assertion.ts` in step with ETO, then redeploy. Guard ETO's private key closely: anyone holding it could sign in as any matcher account, paid ones included.

Google setup (done Nov 2026): the Google Cloud project "Grant Matcher" (`grant-matcher-515400`) belongs to ren@solutionsbyrich.com, a free Cloud Identity account on the verified solutionsbyrich.com domain. Its web OAuth client "Grant Matcher web" has one redirect URI, `https://lthfecwgvpekrjjqszof.supabase.co/auth/v1/callback`, and no JavaScript origins, since sign-in goes through Supabase. The client ID and secret live only in Supabase (Authentication, Sign In / Providers, Google). Supabase's Site URL is `https://rendellrich.github.io/grant-matcher/` and `https://rendellrich.github.io/grant-matcher/**` is its only redirect URL.

Google's sign-in screen shows "Grant Matcher" because the branding is verified. That depends on the branding page listing only domains we own: solutionsbyrich.com is the one authorized domain, and the home page, privacy policy and terms links all point to solutionsbyrich.com/grant-matcher. Google adds a domain to that list whenever a client URI uses it, so after editing the client, check that the Supabase and github.io domains have not come back. If they have, remove them and save, or the screen falls back to showing the Supabase address.

Rotating the secret: Google shows a new secret only once. Add a secret on the client, paste it into Supabase's Google provider and save, check that Google sign-in still works, then disable the old secret.

## When a paid plan ends

When Stripe ends a subscription, the webhook moves the account to Free and the database dates it (`plan_ended_at`, `supabase/migrations/20261120220000_lapsed_cleanup.sql`). What the account saved (profiles and shortlists, Consultant clients, the weekly email's profile, deadline reminders) is kept for a year in case the person comes back, then a daily job deletes it. The account itself stays, so the person can still sign in on Free. Paying again clears the date.

## Can we apply?

Every card ends with a short checklist of what usually stops a small nonprofit, checked against the profile (`web/src/ready.ts`): whether 501(c)(3) status is required, whether SAM.gov registration is needed (every federal grant; others when their text says so), whether a match is required, whether it pays by reimbursement or is a loan, and whether it is taking applications now (open, not open yet, between rounds, invitation only, not taking requests). Each source says different things, so each gets its own reader, and a check is left out when the record doesn't say. Matching funds are the exception: a card says "No match required" only when the list's match field or the program's own words say none is needed, and "Match not stated" (something to check) when it can't tell. A "none needed" line is not read as one when it is followed by "(", "unless", "except", "for", "if", "when", "during", "from", "to apply" or "at the time", or when the program also asks for a match in one of the listed wordings (such as "must be matched", "required to match", "match of 25%", "match is needed", "1:1 match" or "provides matching funds", though not "encouraged to provide matching funds"; the full list is `ASKS` in the code). Only those wordings are caught; a requirement put another way can still be missed. The reading of those words is in `web/src/ready.ts`, with the same in `grantmatch/match_words.py` and shared test cases; it never changes a score. A hand-kept program open only by invitation (`by_invitation`) shows that as something to check too. State calls read before a list's adapter recorded its "no" show "Match not stated" until that list is read again. The profile's registrations ("SAM.gov and a UEI") turn the SAM.gov check green. It never changes a score; the caution and status lines it repeats stay off the card but still drive the filters and the CSV.

## Why it fits and Check first

Each card groups its reasons under two short headings (`web/src/fit.ts`). "Why it fits" says what the record backs up: the program lists nonprofits (Grants.gov codes 12 and 99 for a 501(c)(3), 13 for a group without it), it funds an area you picked, it serves your county or city or gives mostly in your state, the deadline is at least 30 days off, and the award or typical grant is a size your budget band can ask for. "Check first" says what may rule you out or isn't known: government agencies only, tribal groups only, eligibility not listed, a title that names other states, a program that serves only other counties, a deadline within 30 days, no close date, an award far above your budget, and no grants to your state on a foundation's latest return. Every rule reads fields the records and profile already have, with no outside lookup, and none changes a score. The scorer's own lines that say the same thing stay on the entry for the filters and the CSV but are left off the card, as with "Can we apply?". The one-page summary uses the same two headings.

Not built, because the data doesn't have it: a county or place field on federal notices (only a state named in the title is read), award amounts on state and county programs (the text is free-form), focus areas on state programs and foundations (only federal funding areas are matched to the ones you pick), who may apply on a foundation (its return has no such field), and the "amount you want to ask for" range, which the profile keeps for filters and not for scoring.

## Search, "More like this" and "Not for us"

Above each tab's results, **Search these matches** filters the matches on screen by typed words (every word must appear in the title, funder, description or reasons) and puts the best answers first, title above funder above description. It shows a count, has a clear button (Escape clears too), and never touches the saved profile (`web/src/search.ts`).

Each card has **More like this** and **Not for us**. Liked cards pull the records nearest to them (by the same embeddings) up the list; hidden cards leave the lists and their counts. Neither changes a score, a tier or what is sent to ETO, so the numbers still say how well each grant fits the profile. The picks are kept in this browser only (`localStorage`, key `gm-taste`), with an "n liked, n hidden" note, Undo for the last card hidden, and **Reset** (`web/src/taste.ts`).

## One-page summaries

Every card's details end with "Copy one-page summary" and "Download as text", and the shortlist downloads them all in one file (`web/src/summary.ts`). A summary is plain text a grant writer can paste into a document or another tool: the name, the funder and link, the deadline or typical size, the "Can we apply?" checks as sentences, why it fits, the cautions, how to apply and the contact, the summary and largest grants, and the date it was made. It is built only from what the card shows.

## Company foundations

The IRS data can't tell a company's foundation from a family's. `data/corporate.json` names company foundations by EIN, the company behind each, and, where the company's own giving page says so, the local program a small nonprofit can apply to: who can apply, the amount, when and how. `grantmatch/corporate.py` checks the file, and the foundation cards show the company and its program, with a filter for company foundations. Only one part changes a score: when the company's page limits its grants to named counties (`"counties": {"FL": [...]}`; none does since 2026-11-29), the foundation is scored like a county program. Work in those counties gets a reason, work elsewhere loses 40 points with a caution, and a profile with no cities gets a smaller penalty and a prompt to add them. County names are checked against `data/counties.json.gz`. Markets the company names only loosely (Bank of America's "Tampa Bay") stay as text, since the counties they cover aren't stated.

Both hand-kept lists go stale when a program changes after it was entered. Every Thursday `grantmatch/watch.py` (workflow `watch-pages.yml`) reads each page the two files point to, HTML, PDF or Word, and compares it with last week's reading, kept as `watch-state.json.gz` on the data-latest release. It opens or adds to a `page-watch` issue listing new status wording ("on hold", "now accepting", "applications are closed"), sentences added or removed, blank pages, pages it could not reach and entries checked more than 90 days ago. It never edits an entry: a person reads the page, updates the entry and sets its `checked` date. Some government sites turn away automated readers; those show as "could not reach" and need a look in a browser. A page that is off limits (robots.txt or terms) shows as blocked; it is not read and its entry is not deleted.

The same weekly run then does the freshness check (`grantmatch/freshness.py`): it flags sources whose data is older than their refresh schedule allows, dead links, hand-kept programs whose closing date has passed with no next round, and hand-kept programs a person has to check by hand because their pages can't be read, in a second section of the same issue. [docs/freshness.md](docs/freshness.md) has what is checked, the limits, what to do with the report and the Actions minutes. The states with no daily job are refreshed by one weekly job (`refresh-states.yml`, through `grantmatch/refresh_states.py`).

A national program run through local stores is listed in every state it serves, even when the foundation's IRS return names other states among the top 12 it gave to. No program is written up at present (see Company programs above).

## Giving over several years

The foundation refresh reads six IRS filing years, enough for five tax years per foundation, and `grantmatch/history.py` keeps a short summary of each foundation's giving across them: grants per year, whether it gave in each of the last four years, the share of its latest year's grantees it hadn't funded before (grantee names are matched loosely, so "Reading Club, Inc." and "The Reading Club" are the same), and, for each state's file, the cities there it has funded with the first year it did. The foundation cards show "Gave every year from 2021 to 2024", "39% of its 2024 grantees were new to it" and "Its first grants to Palmetto came in 2024", a grants-by-year row, and a filter for each. None of this changes a score.

## Coverage

Federal grants cover the whole country, and foundations cover every state and DC. State grant lists cover 20 states and the District of Columbia (Florida's state catalog is back on the site from 2026-12-01, by phone permission with written confirmation pending; North Carolina's is a catalog of programs, Wisconsin's one agency, Michigan's the grant pages read so far and Texas's two lists; Minnesota's is two agencies only; Arkansas, Kentucky, Montana and Wyoming are their arts councils only, Missouri is three agencies' pages, and Maryland's is a short list), statewide programs are entered by hand for every other state (Alabama, Alaska, Arizona, Colorado, Connecticut, Delaware, Georgia, Hawaii, Idaho, Indiana, Kansas, Louisiana, Maine, Massachusetts, Mississippi, Nebraska, Nevada, New Hampshire, New Mexico, North Dakota, Oklahoma, Oregon, Pennsylvania, Rhode Island, South Carolina, South Dakota, Tennessee, Utah, Vermont and Virginia; many are one funder or a narrow program) (Delaware's include one private foundation open statewide), and hand-kept county, city, community foundation and regional funder programs cover some counties and cities in 37 states ([docs/county-coverage.md](docs/county-coverage.md)); [docs/state-coverage.md](docs/state-coverage.md) audits every source and every state. "What the data covers" in the site's footer shows the foundation numbers state by state.

`grantmatch/coverage.py` compares the IRS Exempt Organizations Business Master File with the state files after each foundation refresh:

- **Registered:** private foundations based in the state (those required to file Form 990-PF).
- **E-filed:** of those, a return in the IRS e-file index for the two newest filing years, which is what the refresh can read.
- **Listed:** foundations in the state's file. A foundation is listed only when its latest return shows grants to organizations and it doesn't say it only funds preselected charities, so this is never meant to reach 100%.
- **Giving here:** every listed funder based in the state or with grants there.

Each refresh also writes `parsed.json` beside the state files: per state, how many returns it read and how many were listed, paid no grants, or fund only preselected charities. The report carries those counts once a refresh has run with them. `data/coverage.json` is the snapshot the site falls back to.

## Data

A GitHub Action runs twice a day and pulls every posted and forecasted opportunity open to nonprofits (eligibility codes 12, 13, 25 and 99) from the public [Grants.gov API](https://www.grants.gov/api/api-guide) using `search2` and `fetchOpportunity`. No API key is needed. The cleaned file and the opportunity embeddings are published as `data-latest` release assets, and the app reads them from there. A snapshot in `data/` is the fallback. If the embedding model cannot load, the app falls back to TF-IDF similarity.

| Source | Refresh | Job |
|---|---|---|
| Grants.gov (`search2`, `fetchOpportunity`) | twice a day | `refresh-data.yml` |
| IRS Form 990-PF e-file XML ([Form 990 series downloads](https://www.irs.gov/charities-non-profits/form-990-series-downloads)), latest return per foundation, split by state, every state | monthly | `refresh-foundations.yml` |
| IRS Form 990 Schedule I for organizations the [Exempt Organizations Business Master File](https://www.irs.gov/charities-non-profits/exempt-organizations-business-master-file-extract-eo-bmf) codes T31 (community foundations), T30 (public foundations), and T70 (United Ways and federated funds) | monthly | `refresh-foundations.yml` |
| [California Grants Portal](https://data.ca.gov/dataset/california-grants-portal) open data, open and forecasted calls | daily | `refresh-california.yml` |
| Illinois [CSFA list of open funding notices](https://omb.illinois.gov/PUBLIC/GATA/CSFA/OpportunityList.aspx) and each notice's page | paused pending the state's OK: the daily job republishes the last data | `refresh-illinois.yml` |
| [IowaGrants.gov](https://www.iowagrants.gov/storefrontFOList.do) posted opportunities and each one's page | daily | `refresh-iowa.yml` |
| [Ohio Grants Partnership](https://grants.ohio.gov/funding-opportunities/find-current-opportunities) current opportunities (JSON) | paused, robots.txt unread: the daily job republishes the last data | `refresh-ohio.yml` |
| [grants.wv.gov](https://grants.wv.gov/) AvailableGrants list (SharePoint REST, JSON) | weekly; until a run publishes the file, the snapshot in `data/`, made November 25, 2026 | `refresh-states.yml` |
| New Jersey Treasury [State Grant Opportunities](https://www.nj.gov/treasury/grants-management/opportunities/state) (CSV) | weekly; until a run publishes the file, the snapshot in `data/`, made November 25, 2026 | `refresh-states.yml` |
| New York [Search for Grant Opportunities](https://esupplier.sfs.ny.gov/psp/fscm/SUPPLIER/ERP/c/NY_SUPPUB_FL.AUC_RESP_INQ_AUC.GBL) (web page) | weekly; until a run publishes the file, the snapshot in `data/`, made November 25, 2026 | `refresh-states.yml` |
| [District Grants Clearinghouse](https://communityaffairs.dc.gov/node/26) (web page, CC BY 3.0) | weekly; until a run publishes the file, the snapshot in `data/`, made November 25, 2026 | `refresh-states.yml` |
| [NC.gov Grant Opportunities](https://www.nc.gov/your-government/all-nc-state-services/grant-opportunities) table, Wisconsin DHS [solicitations](https://www.dhs.wisconsin.gov/business/solicitations-list.htm), Texas [HHS requests for applications](https://resources.hhs.texas.gov/rfa) and [Texas Register](https://www.sos.texas.gov/texreg/archive/index.shtml) grant notices (web pages, flagged or credited as their terms say) | weekly; until a run publishes the file, the snapshot in `data/`, made November 30, 2026 | `refresh-states.yml` |
| [MI Funding Hub](https://mifundinghub.org) grant pages, read from its sitemap (at most 150 pages a run, 3 seconds apart) | weekly; until a run publishes the file, the snapshot in `data/`, made November 30, 2026 | `refresh-states.yml` |
| [FundHubWA](https://fundhub.wa.gov/funding/) state-funded listings (JSON) | daily | `refresh-washington.yml` |
| Minnesota [Health](https://www.health.state.mn.us/about/grants/index.html) and [Justice Programs](https://dps.mn.gov/divisions/ojp/ojp-grants/funding-opportunities) grant pages (two agencies) | weekly; until a run publishes the file, the snapshot in `data/`, made November 25, 2026 | `refresh-states.yml` |
| [Arkansas Arts Council](https://www.arkansasheritage.com/funding/art-grants), [Kentucky Arts Council](https://artscouncil.ky.gov/grants/), [Missouri DNR](https://dnr.mo.gov/public-notices-comments?field_pub_notice_topic_name_value=grant), [Arts Council](https://missouriartscouncil.org/grants/) and [ServMO](https://serv.mo.gov/grant-opportunities/), [Maryland Commerce](https://business.maryland.gov/nonprofit-opportunities/), [Montana Arts Council](https://art.mt.gov/artsed) and [Wyoming Arts Council](https://wyoarts.state.wy.us/grants/) pages (partial) | weekly once on main (`refresh-states.yml` reads the registry); until its first run, the snapshots in `data/`, made November 26 and 27, 2026 | `refresh-states.yml` |
| [HUD formula allocations](https://www.hud.gov/hud-partners/community-budget-26) and the [Census Government Units listing](https://www2.census.gov/programs-surveys/gus/datasets/) (local funders to ask, `data/funders.json.gz`) | once a year, by hand | none |
| Pages behind the hand-kept lists (`local-<ST>.json`, `corporate.json`) | weekly | `watch-pages.yml` |
| [Freshness check](docs/freshness.md): how old the data is, and whether source pages and state call links still open | weekly | `watch-pages.yml` (the same run) |
| Skipped grants review (`skipped-grants.csv` and the `skip-review` issue) | weekly | `skipped-report.yml` |
| Florida [Catalog of State Financial Assistance](https://apps.fldfs.com/fsaa/catalog.aspx), current fiscal year | weekly again from 2026-12-01 (paused 2026-11-29, held 2026-11-30) | `refresh-florida.yml` |
| Each foundation's own website (the home page and the grants or apply page it links to), for an open cycle, a deadline ahead, an application link, or a note that it isn't taking requests | weekly | `refresh-websites.yml` |

The website check (`grantmatch/cycles.py`) honors robots.txt, identifies itself, reads at most two pages per site, leaves at least 3 seconds between requests to one host (redirects included), treats a site that keeps out ClaudeBot or another Anthropic agent as off limits, reads nothing from a site whose robots.txt it can't read (anything but 404, 410, or a 200 that isn't a web page), never requests a host whose terms forbid automation or reuse (a hand-kept blocklist; for the sources whose only bar is on commercial use, see the register: [data/noncommercial-hosts.json](data/noncommercial-hosts.json), [docs/policy-scan.md](docs/policy-scan.md)), and visits a site shared by several funders once. The site quotes the sentence it found, with the page and the date checked, since a page can change after it was read. It never changes a score.

## Run it yourself

```bash
pip install -r requirements.txt
python -m grantmatch.fetch --out data/opportunities.json.gz   # about 20 minutes; add --limit 50 for a quick test
python -m grantmatch.embed federal data/opportunities.json.gz data/embeddings.npz
pip install -r requirements-data.txt
python -m grantmatch.foundations --years 2025,2026 --out data/foundations      # about 15 minutes, 7 GB of downloads
python -m grantmatch.embed foundations data/foundations/FL.json.gz data/foundations/FL.npz
python -m grantmatch.community --years 2025,2026 --out data/community          # about 5 minutes
python -m grantmatch.embed foundations data/community/FL.json.gz data/community/FL.npz
python -m grantmatch.florida --out data/florida.json.gz                        # about 25 minutes
python -m grantmatch.embed florida data/florida.json.gz data/florida.npz
python -m pytest -q

# the public site
python -m grantmatch.export_web web/public/data   # add --local to use only the snapshot in data/
cd web
npm ci
npm run model    # puts the matching model beside the site
npm run dev

# the parity test: Python's scores for the examples, then the same profiles in TypeScript
python -m grantmatch.export_web web/test-data --local --golden web/test-data/golden.json
cd web && npm test

# the Streamlit app and workspace
streamlit run app.py
```

## Project layout

```
web/                    the public site: Preact app, TypeScript scoring, parity test
grantmatch/export_web.py  data and embeddings for the site, and Python's scores for the parity test
app.py                  Streamlit app (public search and the signed-in workspace)
grantmatch/fetch.py     Grants.gov pull and cleanup
grantmatch/embed.py     semantic embeddings (twice a day for grants, on demand for a mission)
grantmatch/embed_states.py  foundation embeddings for every state: each foundation once, reused between runs
grantmatch/match.py     federal scoring, reasons, calendar export
grantmatch/foundations.py  IRS 990-PF parsing, split by state
grantmatch/community.py IRS 990 Schedule I for community foundations and United Ways
grantmatch/florida.py   Florida Catalog of State Financial Assistance
grantmatch/california.py  California Grants Portal open calls
grantmatch/illinois.py  Illinois open funding notices (GATA/CSFA)
grantmatch/iowa.py     IowaGrants.gov posted opportunities
grantmatch/ohio.py     Ohio Grants Partnership current opportunities
grantmatch/washington.py  FundHubWA open state-funded listings (held: writes an empty list)
grantmatch/westvirginia.py  grants.wv.gov available grants
grantmatch/newjersey.py  New Jersey Treasury state grant opportunities
grantmatch/newyork.py  New York Statewide Financial System grant opportunities
grantmatch/districtofcolumbia.py  District Grants Clearinghouse
grantmatch/minnesota.py  Minnesota Health and Justice Programs grant pages (two agencies)
grantmatch/webpages.py  what the web-page adapters share: the crawling rule, record fields, dropped rows
grantmatch/arkansas.py  Arkansas Arts Council art grants page (one agency)
grantmatch/maryland.py  Maryland Commerce State Grants table (a short list)
grantmatch/kentucky.py  Kentucky Arts Council grant pages (one agency)
grantmatch/missouri.py  Missouri Natural Resources notices, Arts Council and ServMO grant pages
grantmatch/montana.py   Montana Arts Council grant pages (one agency)
grantmatch/northdakota.py  North Dakota Council on the Arts grant pages (held, run by no job)
grantmatch/tennessee.py  Tennessee Arts Commission grant pages (held, run by no job)
grantmatch/wyoming.py   Wyoming Arts Council grant pages (one agency)
grantmatch/states.py   every state's catalog status and source; STATE_PROGRAMS comes from it
grantmatch/local.py     programs entered by hand: state calls, county and city grants, community foundation cycles
web/src/fit.ts          "Why it fits" and "Check first" rules (web only; read by the cards and summaries)
grantmatch/match_words.py  what a program's words say about matching funds (the Python side of web/src/ready.ts)
grantmatch/skipped.py   the weekly list of grants left out, and why
grantmatch/corporate.py company foundations and their local programs (data/corporate.json)
web/src/localprograms.ts   recurring local government programs tab (CDBG grantees; not grants)
grantmatch/funders.py   local funders to ask, from HUD allocations and Census government units (not grants)
grantmatch/watch.py     weekly check of the pages behind both hand-kept lists
grantmatch/freshness.py   weekly check of data age, source pages and state call links, run with the page watch
grantmatch/refresh_states.py  one driver for the weekly state adapters, run by refresh-states.yml
grantmatch/history.py   each foundation's giving across five tax years
grantmatch/coverage.py  registered foundations per state against what the state files hold
grantmatch/rank_more.py foundation and Florida scoring
grantmatch/store.py     private workspace storage (GitHub repo or local folder)
grantmatch/workspace.py pipeline, organization facts, answer library, documents
grantmatch/writer.py    Claude drafting, Word export, and form filling
grantmatch/ui_workspace.py  workspace screens
tests/                  unit tests for scoring and parsing
PRODUCT.md              who it's for and the product's rules
DESIGN.md               design system: colors, type, components, and accessibility rules
docs/images/            README screenshots
docs/state-coverage.md  what each source covers, state by state, and the next states to add
docs/county-coverage.md county and city programs: entry format, coverage, what was left out and why, the plan
docs/freshness.md       the freshness check, and proposed workflows in docs/proposed-workflows/
.github/workflows/      data refreshes, tests, and the site deploy
```

## Roadmap

- More states' grant catalogs: for 12 states the grant pages checked are web pages, a bid board or a dashboard with no list built from them (Virginia gave permission by phone but no call met the entry rule, Oklahoma and South Dakota were skipped, Connecticut's pages are held, and South Carolina could follow: docs/state-coverage.md sections (c), (g), (h), (j), (l) and (m)), and 14 are blocked and would need written permission or a published file. Alaska, Hawaii and Pennsylvania were left out by decision on 2026-11-25
- County and city grants: more counties, using the local funder directory to pick them ([docs/county-coverage.md](docs/county-coverage.md))

## Why I built it

I'm a data scientist and the CTO of Exceed the Odds, a founding-stage nonprofit that provides literacy, speech, and tutoring support to children at no cost or on a sliding scale. We fund that work with grants, and I wanted a faster way to find the ones worth our time.

Built by [Rendell Rich](https://rendellrich.github.io). MIT License.
