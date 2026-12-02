# Freshness check

One weekly check of how old the data behind the master list is, and whether the links it can check still open (see [what isn't link-checked](#not-link-checked)). It runs at the end of the page watch (`.github/workflows/watch-pages.yml`, Thursdays at 11:41 UTC), through the command that job already runs (`python -m grantmatch.watch`), so there is no new job and no workflow change. The code is `grantmatch/freshness.py`.

Three more things happen on the refresh side, with no new job and no workflow change: each refresh keeps the HTTP status its requests already got ([Link and API status](#link-and-api-status)), the export merges the same grant listed twice into one record with one stable key ([One dedup pass and the cluster key](#one-dedup-pass-and-the-cluster-key)), and the site build writes a dated diff of what changed ([The dated diff](#the-dated-diff)).

The page watch writes its own report and readings first. If the freshness check then fails, those are kept, the report says the check did not finish, and last week's freshness results stay as they were.

## What is checked

**How old the data is.**

| Source | Date read from | Refreshed by | Old after |
|---|---|---|---|
| Federal grants | `opportunities.json.gz` `fetched_at` | `refresh-data.yml`, twice a day | 3 days |
| California, Illinois, Iowa, Ohio | each state file's `fetched_at` | its own daily job | 3 days |
| Florida catalog | `florida.json.gz` `fetched_at` | `refresh-florida.yml`, weekly | 10 days |
| West Virginia, New Jersey | each state file's `fetched_at` | `refresh-states.yml`, weekly | 10 days |
| New York, District of Columbia, Minnesota | each state file's `fetched_at` | `refresh-states.yml`, weekly, as on main since November 25 (the registry still says no refresh job; the committed snapshots ship until a run publishes their files) | 14 days |
| Arkansas, Kentucky, Maryland, Missouri, Montana, Wyoming | each state file's `fetched_at` | `refresh-states.yml` once on main (the registry says no refresh job until its first run) | 14 days |
| Funder website check | `cycles.json.gz` `checked_at` | `refresh-websites.yml`, weekly | 10 days |
| Private and community foundations | the oldest state file's `fetched_at` | `refresh-foundations.yml`, monthly | 45 days |
| Foundation coverage numbers | `coverage.json` `made_at` | `refresh-foundations.yml`, monthly | 45 days |
| Hand-kept files and company programs | the oldest `checked` date | a person | 90 days |
| Local funder directory (HUD and Census) | `data/funders.json.gz` `fetched_at` | a person, once a year (`python -m grantmatch.funders`) | 400 days |
| County and place names | the 2020 census file | a person, once a census | 4,018 days (about 11 years) |

Illinois is paused (grantmatch/states.py, "paused"): its daily job keeps republishing the last files unchanged, so its date stops moving and it is flagged as old after 3 days. The report says the pause is why. See [state-coverage.md](state-coverage.md) section (f).

Ohio is paused the same way ([state-coverage.md](state-coverage.md) section (q)) and is flagged as old after 3 days; Florida's pause was lifted on 2026-12-01, and its catalog is flagged as old after 10.

A source with no readable date counts as old. A release file whose read failed, or was skipped because the 90 seconds for reading the release ran out, is reported as "could not read": it is not counted as old, and the older copy in `data/` is not read in its place. The built states and their limits come from the registry (`grantmatch/states.py`), so a new state joins with no change here.

**Whether links open.** The public pages the sources are read from (each built state's `pages` in the registry; Grants.gov, the two IRS pages, the Census county file and the funder directory's HUD and Census pages for the others), the links on state calls, and the pages behind the hand-kept and company programs. The hand-kept pages are the ones the page watch has just read, so they aren't asked for twice.

| Result | When | Counted as dead |
|---|---|---|
| ok | the page answers 2xx | no |
| dead | 404 or 410, or unreachable (a timeout, a refused connection, a 5xx) on two checks in a row, on separate days. It stays dead until it answers 2xx | yes |
| unreachable | unreachable once | not yet; it is asked for first next week |
| blocked | robots.txt keeps this crawler or an Anthropic agent out, robots.txt couldn't be read, the host's terms forbid automation, or the host's state is paused (omb.illinois.gov, il.amplifund.com, apps.fldfs.com, myfloridacfo.com, api.obm.ohio.gov, grants.ohio.gov and grantsportal.ohio.gov; not even robots.txt is asked for) | never; not asked for |
| refused | any other answer that isn't 2xx, 404, 410 or 5xx (400, 401, 403, 405, 406, 429, 451 and so on) | never, unless it was already dead |

Every request goes through the project's crawling rule (`off_limits` in `grantmatch/cycles.py`), redirects included, with the project's own user agent. Only the status is read, not the page. Requests to one host (and its `www.` twin) are at least 3 seconds apart, redirect follow-ups included, 10 for communityaffairs.dc.gov, and longer when robots.txt asks. One run asks for at most 150 pages, 20 from one host, and starts no request after 150 seconds of link checking. What doesn't fit waits for a later week, longest unchecked first. With the links in `data/` and the release on November 25, the links it may open come round about every two to three weeks (estimate).

**Stale records.** A hand-kept program whose closing date has passed, with no later window entered, not rolling, and whose page didn't say applications are open at the last website check. Old `checked` dates are listed entry by entry in the page watch's own part of the report. State calls past their deadline are counted in the source table; the export already leaves them out. When the website check's file (`cycles.json.gz`) can't be read, no new past closing date is listed that run, and the ones already reported are kept.

**Check by hand.** Every hand-kept program and company program with a page that is blocked or refused is named, with its list, its slug and why, in a "Check by hand" section. It is listed in full the first time. After that it is counted with the other open findings, and the section still names it every week until its page can be read or the entry changes. The entries that were already like this on November 25 are in [county-coverage.md](county-coverage.md#watched-pages-that-are-now-off-limits).

### Not link-checked

- **Federal grant links.** No job opens them: the Grants.gov refresh reads the API, not the grant pages. The API's own answers are recorded ([Link and API status](#link-and-api-status)).
- **Florida catalog links.** No card gets a link result. The weekly Florida refresh reads the catalog pages (paused 2026-11-29, resumed 2026-12-01) and records the status of each page it read, as counts.
- **Foundation websites.** The weekly website check reads them and records the status each answered with. A site that answers 404 or 410 reads as "link failed" in the dated diff at once. One that gives no answer or a server error reads as failed only when a later check, on another day, finds it down again (the same two-checks rule as above). No card shows it.
- **Local funder directory websites.** About 1,200 government sites. Nothing opens them: checking them every week would lengthen the paid weekly job. Only the directory's two source pages are checked, which adds 2 pages to a run.
- **Off-limits hosts**, and pages that turn scripts away.

## "Last checked" on the cards

The export stamps each record with when its source was read: a hand-kept entry's `checked` date, otherwise its data file's `fetched_at` (see below for foundations). Where the published watch state has a result for the record's link, the record carries `ok` or `dead` and that date. Cards show "Last checked <date>", and "Link didn't open when last checked" when the link is dead.

A foundation's "Last checked" is the date the IRS data was read, not a look at the foundation's website, so its card says "IRS data last checked <date>".

A company program's page that didn't open is noted in the card's details. The fields start with `_`, are display only and never change a score, and Florida's catalog data and scores are as before. In a local export of the data in `data/` (8,187 records), the stamps added 11 KB of gzipped JSON (0.12%).

## Link and API status

The jobs that already ask for a page keep the HTTP status they got. They make no extra request, and nothing here is a new job.

| Job | Where the status goes | Shape |
|---|---|---|
| Funder website check (`refresh-websites.yml`, `grantmatch/cycles.py`) | `cycles.json.gz`, each site's result | `"h": 404`. `0` means nothing answered; no `h` when the site was off limits and not asked. It is the home page's status, not the second page's |
| Florida refresh (`refresh-florida.yml`, `grantmatch/florida.py`) | `florida.json.gz` | `"http": {"list": 200, "detail": {"200": 1290, "404": 3}}` |
| Grants.gov refresh (`refresh-data.yml`, `grantmatch/fetch.py`) | `opportunities.json.gz` | `"api_status": {"search2": {"200": 14}, "fetchOpportunity": {"200": 1362, "429": 2}}`, every attempt counted, `"0"` for no answer |

The export copies them into `meta.json` under `"http"` as counts (`federal`, `florida`, and `websites` by class: `2xx`, `4xx`, `5xx`, `none`), and `changes.json` carries the same under `"sources"`. A funder whose site answered 404, 410, 5xx or nothing gets `_site_http` on its record (display never reads it; `grantmatch/changes.py` does). `changes.json` keeps a down-once site as `"u": "<date of that check>"` and turns it into `"l": 1` only when a check on a later date finds it down again; the same weekly file read by two runs is one check. 401, 403, 429 and the like are a site turning the check away, so they are not counted as a failed link.

## The dated diff

`grantmatch/changes.py` runs after the export in the site build (`deploy-site.yml`, the step that already runs it, after every refresh) and writes `changes.json`. Besides the deadline and status events it always had, each run now adds, with their dates:

| Event | When |
|---|---|
| `added` | a federal notice, state program or county or city program that was not in the data before |
| `removed` | a state or county program that left the data and stayed out for 2 days (a federal notice is `gone`, as before) |
| `moved` | its closing date changed (also `set` and `cleared`) |
| `link_failed` | its link was found dead by the weekly freshness check (`_link: "dead"`), or its funder's website answered 404 or 410, or was down (no answer, 5xx) at two checks on different days |
| `invitation_only` | it now says it takes invited applicants only: a hand-kept program marked `by_invitation`, or a funder whose return says preselected only or no unsolicited requests, or whose website says so |
| `merged` | the export's dedup folded it into another record; `to` is that record's key. It is a merge, not a removal |

`"diffs"` is one line per day for the last 60 days: `{"at": "2026-12-02", "added": 3, "removed": 0, "moved": 2, "link_failed": 1, "invitation_only": 0, "dedup": {"removed": 5, "by_rule": {"fed": 5}}}`. `"dedup"` is the last export's removals by rule with their record keys (at most 200). Everything in it is a date, a count or a record key such as `fed:356975` or `st:ca-1044`: no title, name, email, phone or address, so it needs no scrub beyond what the export already did (`tests/test_dedup.py` plants contacts and checks).

Limits:

- A source with nothing in the earlier file is a baseline, not "all new". The first run after the flags existed sets `l` and `i` on every record without events (`"flags": true` in the file marks it).
- Foundations are followed only when their website has been read or has failed. A foundation's IRS "preselected only" flag changes with the monthly filings, and about a seventh of funders carry it, so it is not listed one by one.
- A record that drops out for a day and comes back makes no event, as before.
- `added`, `removed` and `merged` are new kinds in `events`. ETO's CRM reads this file; it should ignore kinds it does not know.

## One dedup pass and the cluster key

`grantmatch/dedup.py`, called from `grantmatch/export_web.py` once, after every file is read and before any is written. Every exported record carries `cluster`; a record that absorbed others carries `_also`, the "Also listed under" line (the card shows it as one more fact: "Also listed under Grants.gov forecast").

| Records | Rule | Key | Kept |
|---|---|---|---|
| Funders (every foundation, community and public foundation, company program) | the same EIN twice in one state's files; "12-3456789" and "123456789" are one EIN | `ein:<nine digits>` | the last, as the vectors already do |
| A funder with no nine-digit EIN (missing, empty or malformed) | none: it is never merged | `rec:<12 hex of its name, city and state>` | |
| Grants.gov notices | one posting and its forecast(s): same agency code, same ALN list, same cleaned title, and the forecast was opened on or before the posting (a forecast opened after it is a later notice and stays, as does any notice with no open date) | a posting: `fed:<12 hex>.<opportunity number>`; the merged forecast takes it; a forecast on its own: `fed:<12 hex>` | the posting |
| Everything else (state and hand-kept programs) | same cleaned link, cleaned title and cleaned agency, in one list | `lnk:<12 hex>` | the one with a closing date, then the fuller one, then the lower id |
| A record with no link | none | `rec:<id>` | |

The cleaned title is lower case with `&` read as "and" and everything but letters and digits dropped. The cleaned link drops the scheme, `www.`, a trailing slash and the fragment, and keeps the query, because the Florida catalog's `?id=` is what tells its programs apart. The agency is a guard, not a match: on November 30 two Michigan community foundations shared a page and the title "Community Impact Grants", and they are different funders.

**The key contract for the meter (M4, `free_opens(account_id, month, grant_key)`).**

- It is the string in `cluster`, on every record of every exported file, produced by the one function in `grantmatch/dedup.py`. Nothing else makes a key.
- It does not depend on the order of the files or records, on the day, or on the scorer. The same grant gives the same key each run.
- A forecast that was merged into its posting shares the posting's key, so opening one counts as opening both. A funder keeps its key across the state files it is in.
- **A posting's key is always `fed:<12 hex>.<opportunity number>`**, so it does not change when a sibling notice appears, with or without a forecast. Postings that share a title but are different competitions (the same agency, ALN and title, different opportunity numbers: service areas or rounds) stay separate records. `-<id>` is added to the key when two notices of the digest carry the same number. A forecast on its own is `fed:<12 hex>`, or `fed:<12 hex>.<number>` beside other forecasts of the digest. The only keys that change are a forecast's, in two cases: a lone forecast `fed:<12 hex>` becomes the posting's key when its posting arrives and it is merged, and becomes `fed:<12 hex>.<number>` when another forecast of the digest appears. A posting's key never changes. The meter's two-month cap bounds what that can cost.
- The same program listed in two states' files (the Gorge Community Foundation's "GCF Community Grants" is in Oregon's and Washington's) keeps **both records and one key**, with no `_also`. A profile sees one state's list, so merging would take the grant away from one of the two states; the shared key is what makes the meter count it once. "Zero duplicates in a top 15" is a claim about the lists one profile sees (Grants.gov, its state's programs, its state's funders), not about the files taken together.
- Keys are public. They hold no name, number or address (the digits are a hash), and an `ein:` key is made only from a nine-digit EIN.
- A key is not an id: the record's `id` still names the record in the page, the shortlist and `changes.json` (`fed:<id>`, `st:<id>`, `fdn:<EIN>`).

The log: each run prints `dedup: removed N duplicate records {...}`, writes the counts and removed record keys to `meta.json` (`"dedup"`) and puts the counts in that day's line of `changes.json`. Public counts that follow the data (the top line, the state tabs) are generated from `meta.json`, which is written after the pass, so they already count what ships. Foundation counts in the Plans view come from `coverage.json`, which the monthly foundation job writes before this pass; they are not recounted here.

## For the email guard (M2): `foundation-states.json`, `files` in `meta.json` and `_old_after`

- `foundation-states.json`, written by `grantmatch/export_web.py` into the export folder (it is in the bucket upload, which sends every file in the folder, and is deliberately **not** in `server_data.PUBLIC`, so it is never copied to `web/public/data` or put on the Pages site): `{"591234567": ["FL"], "888888888": ["FL", "GA"]}`. Each EIN maps to the state codes of the `foundations-<ST>.json.gz` files that hold a record for it, sorted. It is the file's state, not the funder's own: a Texas foundation that gives in Florida is in `foundations-FL`, so it reads `["FL"]` (the files are built by the state the funder gives in, and about two thirds of Florida's local file is funders from elsewhere). A funder shipped in several files, such as a company program shown in many states, lists them all. Only a nine-digit EIN (the same rule as the cluster key) and two-letter codes are written, so it can hold no name, contact or address. A record folded into another by the dedup is not counted: only shipped records are.
- `meta.json` `"files"`: `{"federal.json.gz": {"records": 1359}, "foundations-FL.json.gz": {"records": 5197}, "programs-OH.json.gz": {...}, "funders-FL.json": {...}, "nc-NC.json": {...}}`. One entry for every data file the export wrote (the record files, the local funder directory's `funders-<ST>.json` and the facts-only `nc-<ST>.json`), by file name, with the number of records in it after the dedup pass. Names and counts only. A reader that finds a file missing, or one whose records do not add up to its entry, has a partly published export. The `.slim.json.gz` copies and the `.f16` vector files are **not** in `files` (about 170 files go unlisted in a local export: 50 `.f16` files, the slim copies once made, and the other public JSONs), so a guard that checks only `files` could pass an export with one of them missing. The guard must also check that these exist: for every `foundations-<ST>.json.gz` in `files`, `foundations-<ST>.slim.json.gz` (made later by `python -m grantmatch.server_data slim`) and `foundations-<ST>.f16`; and for every other `.json.gz` in `files` (`federal`, `florida`, `programs-<ST>`), the `.f16` of the same name. A slim file holds the same records as its foundations file. `meta.json` is already a public file.
- `_old_after` on every exported record (a company foundation's record counts as a funder, 45 days: it is the IRS data. The program text entered by hand in `data/corporate.json` has its own `checked` date and the 90-day limit, which is not stamped on the record): the days after which its source counts as old, from the limits in the first table of this page (`freshness.MAX_DAYS`, read by `export_web.old_after`): Grants.gov 3, a state's list by its refresh job (daily 3, weekly 10, no job yet 14), Florida's catalog 10, a funder 45, a hand-kept entry 90. It is display only, like `_checked`; no score reads it.

## What the dedup changes in the counts (before and after)

Run on the snapshot in `data/` (Grants.gov read Nov 13, the Florida catalog, Florida's foundations, every state's file), once with the pass switched off and once with it on:

| List | Before | After |
|---|---|---|
| Federal grants (forecast 552, posted 812) | 1,364 | 1,361 (forecast 549) |
| Florida catalog and hand-kept (`florida_count`, the top line's number) | 247 | 247 |
| State programs files, `meta.programs` counts added up (46 states) | 414 | 414 |
| Foundations, Florida's file | 5,197 | 5,197 |
| Plans view, "programs in N states" | 46 | 46 |
| Plans view, foundations listed (`coverage.json`) | 27,112 private, 3,820 community | unchanged: the monthly job writes it before this pass |

The three federal records removed are forecasts that were opened on or before their posting:

| Forecast (id, number) | Merged into the posting (id, number) | |
|---|---|---|
| 351252, FOR-FD-24-013 | 354573, PAR-24-216 | |
| 356975, FOR-FD-25-014 | 360006, PAR-25-014 | |
| 363324, HRSA-27-084 | 363111, HRSA-27-017 | doubtful: different HRSA numbers, the same Teaching Health Center title; it merges because the forecast was opened first (Jul 27, the posting Oct 29) |

Two pairs the first version merged are different grants and are no longer merged, because the forecast was opened after the posting: 363557 (RFA-AG-28-009) beside 357529 (PAR-25-297), and 361439 (PAR-26-149) beside 360918 (PAR-25-444, whose later reissue is a real upcoming competition).

**This is the November 13 snapshot, not the release.** The release holds every state's foundations and the current Grants.gov pull, so the real drops will differ. How many it will be is unknown until the release run. To get the real table, run `python -m grantmatch.export_web out` (it reads the release) and read `dedup` in `out/meta.json` for the counts removed by rule and file; for the before column, run it once with `dedup.federal`, `dedup.funders` and `dedup.programs` replaced by functions that return `[]`. If the release holds one EIN in both the private and the community file, the Plans view's foundation number (from `coverage.json`) will read slightly higher than the number shown. Counts that follow the data (the top line, the state tabs, the Plans view's programs line) are generated from `meta.json`; none was edited by hand.

## What to do with the report

The report is the second part of the weekly `page-watch` issue. A finding is listed in full the first time it appears; after that it is only counted under "Still open from earlier reports" (old sources are also named there), and of the freshness findings only new ones count toward posting a comment. So work from the report that first listed it. The keys of what has been reported are in `watch-state.json.gz` under `_freshness`. The source table shows only sources that are new or changed.

1. **Data that is old or missing:** open that source's refresh job and see why it didn't run or publish. For New York, DC and Minnesota, check that "Refresh state lists" has run and published their files (a snapshot can be remade with `python -m grantmatch.newyork --out data/newyork.json.gz`, and the same for the others). For Arkansas, Kentucky, Maryland, Missouri, Montana and Wyoming, a run that fails usually means the page changed shape: read the page, update the adapter.
2. **Dead links:** open the page in a browser. If it moved, update the entry's `url` in `data/local-<ST>.json` or `data/corporate.json`, or the adapter and the registry's `pages` for a state. If a program is gone, remove its entry. A state call with a dead link is the state's list to fix; `hide` it in `data/skip-review.csv` if it shouldn't show.
3. **Closing date passed, no next round entered:** read the program's page. Enter the next window, mark it `rolling`, leave it (it ranks as "Between rounds" when it comes round each year), or remove it. It is listed once, then counted until its dates change.
4. **Didn't open once:** nothing yet.
5. **Check by hand:** open each page in a browser, update the entry from it and set its `checked` date. An off-limits page is not an error in the data, and the entry stays.
6. **Other off-limits or turned-away pages** (source pages and state call links): these need a person with a browser, or permission.

The check never edits an entry.

## One weekly job for the state lists

`grantmatch/refresh_states.py` runs every built state but Florida that has no daily job. Each state's addresses are checked against the crawling rule first. A state that fails, or comes back with no open calls, keeps its previous file, the others are still written, the written states are listed in `build/refreshed.txt`, and the exit code is 1.

The job is in use for West Virginia, New Jersey, New York, DC and Minnesota: on November 25 `.github/workflows/refresh-states.yml` was changed on main to run the driver, and `skipped-report.yml` to download those five states' skipped lists (commit 672e8a5). Whether a run has published their files since wasn't checked here. What is left, once one has:

1. Set `"refresh": "weekly"` for NY, DC and MN in `grantmatch/states.py`.
2. Remove `"in_skip_report": False` from WV, NJ, NY, DC and MN in `grantmatch/states.py`.
3. Update the rows in this page, the README and [state-coverage.md](state-coverage.md) that say the registry has no refresh job for them.

## Web-page states added November 26 and 27

`grantmatch/refresh_states.py` also runs Arkansas, Kentucky, Maryland, Missouri, Montana and Wyoming (their registry entries have no refresh set, which the driver includes), so the job on main starts reading them once this code is merged, with no workflow change. After their first successful run on main, set `"refresh": "weekly"` for them. The proposed [skipped-report.yml.txt](proposed-workflows/skipped-report.yml.txt) adds their skipped lists to the Friday report and is not in use; copying it over `.github/workflows/skipped-report.yml` is Ren's call, and after it their `"in_skip_report": False` can be removed. [proposed-workflows/refresh-states.yml.txt](proposed-workflows/refresh-states.yml.txt) differs from the file in use only in its comments. The minutes they add are estimated in [state-coverage.md](state-coverage.md) section (d): about 8 to 20 billed minutes a month for the six of November 26 and about 9 to 15 more for Kentucky and Missouri, mostly on the weekly refresh. The table below does not include them. North Dakota, Tennessee and Washington are held since November 29 ([policy-scan.md](policy-scan.md)) and are not watched. `refresh-washington.yml` still runs daily and now publishes an empty list; turning it off is Ren's call.

## Actions minutes

Billed per job, rounded up to the minute. A month has 4 or 5 weekly runs.

| Job | Now, a run | Now, a month | After, a run | After, a month | New a month |
|---|---|---|---|---|---|
| `watch-pages.yml` | 1 min (measured once: job 41 s on November 20) | 4 to 5 | 4 min (estimate, range 3 to 5) | 16 to 20 (estimate) | about 12 to 15 (estimate) |
| `refresh-states.yml`, with the driver (in use since November 25) | 1 to 2 min (estimate; not measured) | 4 to 10 (estimate) | 2 to 3 min (estimate) | 8 to 15 (estimate) | about 4 to 5 (estimate) |
| `skipped-report.yml`, with the five states (in use since November 25) | 1 min (measured twice: 46 and 50 s on November 22) | 4 to 5 | 1 min (estimate) | 4 to 5 | 0 (estimate) |
| **Total new** | | | | | **about 16 to 20 (estimate)** |

How the watch estimate was made:

- The one measured run predates the county and city entries, so the page watch itself will take somewhat longer once they are on main, with or without this change.
- One local run of the freshness check on November 25 took 150 s in all: 133 s of link checks (29 sources, 451 links, 150 planned) and the rest reading the release. It has not run on a GitHub runner. After that run, off-limits pages stopped being waited for, so the time should be a little lower; this was not measured.
- At its caps the check adds at most about 4 to 5 minutes (90 s of release reading, 150 s of link checks, and a request already started). If every run hit that, the watch would add up to about 25 minutes a month and the total about 30.

No other job changes. `deploy-site.yml` is not triggered by the check.

## Limits

- A page that answers 200 with a "not found" message reads as ok.
- A whole host that disappears shows as "robots.txt could not be read", not as dead; the report counts how many checks in a row that has happened (for the pages the page watch doesn't read).
- On November 25, robots.txt on omb.illinois.gov and il.amplifund.com answered with a web page, and www.grants.gov's couldn't be read, so under the crawling rule those pages are not opened.
- Illinois reads are paused in the code. The daily Illinois job runs from main, so it keeps reading omb.illinois.gov until the pause is merged there.
- A card's link result is as old as the last weekly check, and the export picks it up at the next site build.
