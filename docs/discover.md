# Discovery crawler (grantmatch/discover.py)

Finds **candidate** county government and community foundation grant pages for counties that have no source, or only funders to ask. A candidate is a page for a person to check. It is not a source: the program never writes `data/local-*.json`, refuses an `--out` folder inside `data/`, and nothing it finds goes on the site without the usual hand check.

## Run

```
python -m grantmatch.discover --state MI --limit 5 --out build/discover/MI --cache build/discover/cache --persist-refusals
python -m grantmatch.discover --state MI --limit 5 --out build/discover/MI --cache build/discover/cache --census gov_units_2026.zip --persist-refusals
```

`--limit` (hosts to visit) is required. Without `--census` or `--download`, only community foundations are seeded, and the summary says so. `--download` fetches the Census zip into `--out`. `--persist-refusals` adds the hosts this folder turned down to `data/refused-hosts.json`. `--cache` is one cache folder for every state's run, so an address is not asked again just because `--out` changed (without it, `cache/` in `--out`).

**Run budget.** A run sends at most `--max-requests` uncached requests (default 400) across all hosts, robots.txt and redirects included. At the budget it stops, writes the three files and prints that it stopped; the other seeds are not asked. The host it was on is not counted as turned down: it keeps a verdict already reached, with any candidate found, and is recorded as STOPPED otherwise. Running the same command again picks up from the cache. A `--limit` above 50 is rejected unless `--i-know-this-is-large` is given. The `--download` Census request and the community foundation file from this project's GitHub release are outside the budget.

Written to `--out`: `candidates.json` (state, counties, host, address, title, grant words, what `cycles.classify` read about dates, verdict, policy addresses), `refused.json` (hosts refused or skipped, with the reason), `evidence.json` (every request per host, in order, with status and cache file); the answers go in the cache folder. A host's verdict and policy addresses are written to `evidence.json` as soon as there is a verdict, before its first grant page is asked for. An unexpected error on a host records it as UNREAD and the run goes on.

## How it works

Seeds are county governments' own websites in the Census Government Units listing and community foundations' and United Ways' websites in the `community-<ST>` release files, each with its gap counties (from `data/county-sources.json.gz`). Foundations are placed in counties by the same rules as the coverage report.

Not visited at all: hosts a hand-kept entry in `data/local-*.json` already points at, hosts in `cycles.BLOCKED_HOSTS` or `data/held-hosts.json` (holds included), paused hosts, hosts in `data/check-by-hand.json`, hosts in `data/refused-hosts.json` (subdomains included), hosts only part of which may be read (`cycles.ONLY_UNDER`: the crawl starts at the site root, which is outside that part, so not even robots.txt is asked), hosts an earlier run in the same `--out` folder turned down, and pages on another company's platform.

`data/refused-hosts.json` is the tracked list of hosts a read was refused, barred or unreadable on. It was seeded from the refusals recorded in the docs and the first pilot. A run adds to it only with `--persist-refusals`.

Every request names itself `grant-matcher/1.0 (+https://github.com/RendellRich/grant-matcher; discovery check of public grant pages)`. robots.txt rules for `grant-matcher` apply to it. The scheduled jobs keep `cycles.AGENT`.

Per host, enforced in code:

1. robots.txt. Unreadable, redirected off site, or keeping out this crawler or an Anthropic agent: refused.
2. The site root, whatever path the listing gave.
3. Every link on it whose words or path name a terms, privacy, use, legal, copyright, disclaimer, rules of use, user or website agreement page (or a site, web, county or agency policies page, or just "Policies"), and any such link on those pages. If a policy page's own text names a Terms of Use (or Terms of Service, Terms and Conditions, Conditions of Use), a User Agreement or Acceptable Use, and no policy page read is linked by words or a path that cover it, the host is UNREAD. Other "policy" matches ("illegal dumping", "legal aid", "board policies") are not asked for. A policy link, or a home or policy redirect, whose words or path read as a grants link (`cycles.GRANT_LINK`) is not asked for either, and stops the host.
4. Verdict.
5. Only after **NO-POLICY** or **ALLOWED**: the home page's best grants page, then that page's best.

| Verdict | Meaning | Next |
|---|---|---|
| NO-POLICY | No policy link, and the home page names none | grant pages |
| ALLOWED | Every linked policy was read, with no bar found | grant pages |
| BAR | Wording on automated reading, reuse or reproduction, commercial, personal or non-commercial use, or linking | nothing more |
| UNREAD | A file, a script-only or near-empty page, a footer filled by script, a dead or off-site link, a policy that defers to another, a policy page that links a file or has a "here" link to another site (unless the home page carries the same link), a policy page with a frame, frameset or embedded file the home page doesn't have, a policy page that names terms no page read covers, a policy link that reads as a grants link, a bot check (home, policy or grant page), too many policies for the cap | nothing more |
| REFUSED | robots.txt, 401, 403, 429, or a crawl delay over 120 seconds | nothing more |

Requests: at most 8 per host (robots.txt not counted), one at a time, at least 3 seconds apart, longer if robots.txt or `cycles.CRAWL_DELAYS` asks, shared by a host and its `www.` twin. Redirects are checked one at a time and never followed off the seed's site. Files are not requested. An address already in the cache is not asked again for 30 days (robots.txt: one day), so no verdict rests on an older policy.

## Limits

- A program cannot judge terms as a person does. It only refuses. **Every allowed host is still hand-checked, policies included, before anything is entered.**
- It reads the HTML as sent. A policy link added by script is invisible, so NO-POLICY can be wrong. A script-filled footer is only noticed when the HTML holds an empty `<footer>`, `role="contentinfo"` or `id="footer"` element. A footer notice that never says site, content, material or copyright can be missed on a home page.
- A link worded only "Agreement", or "Read this" pointing to a terms address such as /tcs, is not read, nor is a "Board Policies" page.
- The grants-link check is broad: it counts "apply", "guidelines", "nonprofit" and "opportunity", so an "Equal Opportunity Policy" link stops the host.
- The bot check is a list of phrases; a new challenge page is only caught when it is too short or fails another rule.
- The wording rules are a list. A bar worded another way gets through; "All rights reserved" on its own is not treated as a bar, and ordinary sentences are sometimes read as bars. In the first pilot, "does not sell, rent or lease its customer lists" was read as a bar.
- The deferral rule is blunt: "subject to the following terms" counts.
- Grant pages are only found through the home page's links and one step further. No candidate does not mean no program.
- A `Disallow` on only a grants path (say `Disallow: /grants`) currently refuses the whole host, not just that page, and with `--persist-refusals` that refusal is permanent until the entry is deleted by hand.
- The terms-name rule is blunt: a terms page that calls itself by one of those names but is linked as, say, "Legal" stops the host, and so does a section of that name on a privacy page. "Terms" in a link covers a User Agreement and Acceptable Use. A terms document called anything else (rules, agreement alone) is not noticed.
- A candidate is any page that mentions grants. County pages about grants the county itself receives will appear.
- A refusal is remembered in its own `--out` folder. Another folder knows it only after `--persist-refusals`. To try a host again, delete its entry from `refused.json` (and from `data/refused-hosts.json`, which is Ren's call).
- Nothing adds a host to `data/check-by-hand.json` on its own.

## Judgment calls

- **Strict wording rules, false bars included.** **Recommended:** keep them, because a false bar costs one candidate and a missed bar breaks a site's terms. After Data's audit, consider one narrow exception for sentences about customer or mailing lists, a common privacy template.
- **On home and grant pages, only sentences about the site or its content can bar.** **Recommended:** keep it, because "Commercial vehicles only" is county news, not terms. Policy pages are read in full.
- **A third party's policy linked as a policy (Google's, say) makes the host UNREAD.** **Recommended:** keep it, because the program can't tell a third party's notice from a policy the site follows.
- **Only links that name a site policy are read; investment, board and spending policies are not.** **Recommended:** keep it, because a looser match fetched grant, legal aid and illegal dumping pages before any verdict. A site that keeps its terms under a name not listed here would be read as having none; the hand check of each candidate must look for it before anything is entered.
- **No policy linked allows grant pages, even on a script-heavy home page.** **Recommended:** keep it, because it matches the policy scan's PASS-NONE and nearly every site runs scripts. Only an empty footer counts as script-filled, and the hand check covers the rest.
- **A crawl delay over 120 seconds refuses the host.** **Recommended:** keep it, because waiting that long stalls a run and asking sooner would ignore the site.
- **Cached pages are asked again after 30 days.** **Recommended:** keep it, because a month spares sites repeat requests while no verdict rests on an old policy for long.
- **Refused hosts reach the tracked list only with `--persist-refusals`.** **Recommended:** run it after reading the reasons, because some refusals are false or passing (a timeout, a server error).
- **Louisiana is listed as all of `louisiana.gov` and `la.gov`, and Santa Clara County and the Idaho Arts Commission by their likely host names.** The docs record those refusals without naming every host. **Recommended:** keep them, because the list can only refuse.
- **`sd.gov`, `mn.gov` and `tn.gov` are listed whole, subdomains included.** **Recommended:** keep them whole; the whole-domain refusals stay after Data's audit.
- **A policy that names terms nobody linked stops the host, and "Legal" or "Policies" alone doesn't cover them.** **Recommended:** keep it, because the unread document is the one most likely to hold a bar.
- **A host cut off by the run budget is not put in `refused.json`.** **Recommended:** keep it, because the site did nothing to be turned down and a persisted entry would be permanent.
- **400 requests a run.** **Recommended:** keep the default and lower it for a pilot; a `--limit 25` run asks at most 200 requests plus robots.txt reads, so 400 leaves room without being open-ended.

## Run plan

Spock's calls, under Ren's "build it and run it". After this code merges:

1. A 5-host county government pilot from the Census file, with `--persist-refusals`.
2. Then one state at `--limit 25`.
3. Before the next state, a person reads a sample of 10 NO-POLICY home pages, and the result is logged.
4. Then one state at a time, run locally on Ren's PC, never scheduled in GitHub Actions, each run under `--max-requests`.

Candidates always go through the hand check. Nothing is entered automatically. The whole-domain refusals (sd.gov, mn.gov, tn.gov, louisiana.gov, la.gov) stay.

## First pilot (2026-11-29)

Michigan, community foundations only (no Census file was at hand), 5 hosts, 17 requests, 4 candidate pages. It ran on the first version of the code, before the rules above were tightened, and has not been run again. aaacf.org, abouthccf.org and alleganfoundation.org are now in `data/refused-hosts.json`.

| Host | Verdict | Hand reading of the saved pages |
|---|---|---|
| 4ccf.org | NO-POLICY | No policy link or mention on the pages read. Agrees. |
| aaacf.org | BAR | The privacy policy has no bar on automation, reuse or linking. **Wrong, in the safe direction.** |
| abouthccf.org | UNREAD | Its privacy policy is a .docx, not opened. Agrees. |
| alleganfoundation.org | REFUSED | robots.txt keeps ClaudeBot out. Agrees. |
| barrycf.org | NO-POLICY | No policy link or mention on the pages read. Agrees. |

No host was classified ALLOWED, so that verdict has not been tried on a real site.

**Before any live run:** use `--persist-refusals` and commit `data/refused-hosts.json`, or a refusal is forgotten by the next folder. **Recommended:** keep the flag in every example. The other choice is to copy refusals by hand.

## Run log

### 2026-11-29: Kentucky, run plan steps 1 and 2

Both runs used Kentucky, the Census Government Units listing, one shared cache and `--persist-refusals`. The pilot was `--limit 5 --max-requests 60`; the state run was `--limit 25 --max-requests 400`. Neither reached its budget. The crawler cannot pick seeds by kind, so the "county government" pilot was 3 county sites and 2 community foundations. KY has 91 gap counties and 59 seed sites; 29 sites have not been asked. No other state was run.

| Run | Hosts visited | Requests | NO-POLICY | ALLOWED | BAR | UNREAD | REFUSED | Candidate pages |
|---|---|---|---|---|---|---|---|---|
| Pilot | 5 | 9 | 0 | 0 | 0 | 2 | 3 | 0 |
| State | 25 (the 5 pilot hosts skipped unasked) | 68 | 2 | 2 | 2 | 7 | 12 | 2 |

Requests are the uncached ones the budget counts. The Census zip and the community foundation release file are outside it.

Each host's requests, verdict and reason are in [the pilot's evidence](discover-runs/2026-11-29-KY-pilot-evidence.json) and [the state run's evidence](discover-runs/2026-11-29-KY-evidence.json). The cache file names in them point to saved pages that are not in the repository. One `?t=` cache stamp was cut from a file address in the pilot's evidence.

By kind: 23 county government hosts, 56 requests, 0 candidate pages; 7 community foundations, 21 requests, candidate pages on 1.

- NO-POLICY: brackencounty.ky.gov, hancockky.us.
- ALLOWED: christiancountyky.gov, impact100owensboro.org (both candidate pages are on this one; one says its 2026 window is closed).
- BAR: hopkinscounty.ky.gov, horizoncfnky.org.
- UNREAD: appalachianky.org, boonecountyky.org, cflouisville.org, clarkcoky.com, flemingcountyky.org, franklincounty.ky.gov, grantcounty.ky.gov, hcky.org, jessamineco.com.
- REFUSED: adairconnections.com, bgcf.org, boyleky.com, breckinridgecoky.gov, caldwellcounty.ky.gov, campbellcountyky.org, cflouisville.com, cfwestky.org, cumberlandcounty.ky.gov, daviessky.org, garrardcounty.ky.gov, greencounty.ky.gov, harrisoncountyfiscalcourt.com, hendersoncounty.ky.gov, johnsoncountyky.com.

**Classifier check** (offline, the saved pages of the four NO-POLICY and ALLOWED hosts, by script and reading). No terms text or bar was found that it missed. Pages it never asked for were not checked.

Scope of this check: the 9 UNREAD hosts were not hand-checked, apart from Grant County's deferral sentence; the Hopkins and Horizon bar sentences were also read. Franklin County looks like a fourth false stop (legal notice news posts read as policy pages); **Recommended:** keep the refusal until a person has looked.

- Possible miss, for a person: brackencounty.ky.gov has a footer link worded "policy" (`href="#"`, class `privacy-link`). The classifier ignored it because "policy" alone is not in `SCRIPT_WORDS`. The saved HTML cannot show whether a script opens anything from it.
- Wrong label, no harm to the verdict's effect: christiancountyky.gov is ALLOWED on a "Legal Records" page, which is the county clerk's deeds office, not a policy. It should read NO-POLICY.
- False bar (safe direction): hopkinscounty.ky.gov, a no-warranty sentence read as a bar.
- False bar (safe direction): horizoncfnky.org, "does not sell, rent, trade" donor lists, the same template as in the first pilot.
- False deferral (safe direction): grantcounty.ky.gov, notice that data "becomes subject to a different Privacy Policy" after a sale.

**Refusals.** 14 of the 26 hosts turned down are in `data/refused-hosts.json`: the robots.txt rule (daviessky.org), the 403s, the bars and the unread ones, false stops included. Only Ren takes one of these out.

**Transport error, not asked.** The other 12 are not listed, because no site said no. Their robots.txt request failed, so nothing else was asked of them:

- SSL error (8): caldwellcounty.ky.gov, cflouisville.com, cumberlandcounty.ky.gov, garrardcounty.ky.gov, greencounty.ky.gov, harrisoncountyfiscalcourt.com, hendersoncounty.ky.gov, johnsoncountyky.com. The certificate failures are unchecked and may be this PC.
- Connection error (3): adairconnections.com, boyleky.com, breckinridgecoky.gov.
- A 308 redirect off the site (1): campbellcountyky.org.

Three addresses from the Census listing redirect to another host: campbellcountyky.org, hcky.org and jessamineco.com. The county sites behind them (campbellcountyky.gov, hardincountyky.gov, jessamineky.gov) were never asked. A run with `--persist-refusals` would still add a transport error to the list.

**Shelved (2026-11-29).** The crawler is shelved as built and hand batches continue: no second state and no foundation-only rerun. Step 3 of the run plan (a person reads 10 NO-POLICY home pages) is moot; only 2 hosts came out NO-POLICY (brackencounty.ky.gov, hancockky.us), and christiancountyky.gov is in effect a third.

**Next hand batch.** Check Impact 100 Owensboro with the normal flow, policy first. Enter it only if it has a current or next window.

## Run log, December 1, 2026 (community foundation and United Way cycles)

Seeds now include United Ways (kind "United Way or federated fund", placed with the public funders) and are ordered by how many gap counties a site serves, most first. A host with a hand-kept entry is skipped, because a crawl found Brazoria County's two entries again. Run plan followed: a 5-host county-government pilot (Georgia, Census file, `--persist-refusals`: 5 hosts, 15 requests, 2 NO-POLICY, 2 REFUSED, 1 UNREAD, no candidate open), then California alone at `--limit 25` (92 requests), a read of the 12 NO-POLICY home pages from the cache (none names a policy, "All Rights Reserved" only), then TX, NY, PA, IL, OH, GA, NC, MI, IN, WI, VA, MN and WA at `--limit 25` under the default 400-request budget, three states at a time (different hosts, so no host was asked faster than every 3 seconds). Each candidate page was read from the crawler's cache; a follow-up page was asked for only through `Host.page` (robots.txt, 3 seconds, the honest agent, the held list), within the 8-page cap per host: the most any host used was 7 pages. The count of 1,102 requests is the crawler's own and leaves out about 8 follow-up requests made that way. A home page that links no policy but names one in script or JSON text (a cookie banner, a footer built by script; separators required, so a setting called termsOfService doesn't count) is UNREAD. Hosts turned down went to `data/held-hosts.json` (site said no, or program could not read; false bars as "program could not read") and `docs/terms-check-results.csv`; robots.txt that could not be read is held too, as "site error" for a transport failure and "site said no" for a 406, following docs/policy-scan.md (39 hosts, with barrowga.org). Yield is low: about one or two usable entries per state per 25 hosts, because most pages are closed, name no date, or have no year.
