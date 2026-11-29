# Discovery crawler (grantmatch/discover.py)

Finds **candidate** county government and community foundation grant pages for counties that have no source, or only funders to ask. A candidate is a page for a person to check. It is not a source: the program never writes `data/local-*.json`, refuses an `--out` folder inside `data/`, and nothing it finds goes on the site without the usual hand check.

## Run

```
python -m grantmatch.discover --state MI --limit 5 --out build/discover/MI --persist-refusals
python -m grantmatch.discover --state MI --limit 5 --out build/discover/MI --census gov_units_2026.zip
```

`--limit` (hosts to visit) is required. Without `--census` or `--download`, only community foundations are seeded, and the summary says so. `--download` fetches the Census zip into `--out`. `--persist-refusals` adds the hosts this folder turned down to `data/refused-hosts.json`.

Written to `--out`: `candidates.json` (state, counties, host, address, title, grant words, what `cycles.classify` read about dates, verdict, policy addresses), `refused.json` (hosts refused or skipped, with the reason), `evidence.json` (every request per host, in order, with status and cache file) and `cache/` (the answers). A host's verdict and policy addresses are written to `evidence.json` as soon as there is a verdict, before its first grant page is asked for. An unexpected error on a host records it as UNREAD and the run goes on.

## How it works

Seeds are county governments' own websites in the Census Government Units listing and community foundations' websites in the `community-<ST>` release files, each with its gap counties (from `data/county-sources.json.gz`). Foundations are placed in counties by the same rules as the coverage report.

Not visited at all: hosts in `cycles.BLOCKED_HOSTS` (holds included), paused hosts, hosts in `data/check-by-hand.json`, hosts in `data/refused-hosts.json` (subdomains included), hosts an earlier run in the same `--out` folder turned down, and pages on another company's platform.

`data/refused-hosts.json` is the tracked list of hosts a read was refused, barred or unreadable on. It was seeded from the refusals recorded in the docs and the first pilot. A run adds to it only with `--persist-refusals`.

Every request names itself `grant-matcher/1.0 (+https://github.com/RendellRich/grant-matcher; discovery check of public grant pages)`. robots.txt rules for `grant-matcher` apply to it. The scheduled jobs keep `cycles.AGENT`.

Per host, enforced in code:

1. robots.txt. Unreadable, redirected off site, or keeping out this crawler or an Anthropic agent: refused.
2. The site root, whatever path the listing gave.
3. Every link on it whose words or path name a terms, privacy, use, legal, copyright, disclaimer, rules of use, user or website agreement page (or a site, web, county or agency policies page, or just "Policies"), and any such link on those pages. Other "policy" matches ("illegal dumping", "legal aid", "board policies") are not asked for. A policy link, or a home or policy redirect, whose words or path read as a grants link (`cycles.GRANT_LINK`) is not asked for either, and stops the host.
4. Verdict.
5. Only after **NO-POLICY** or **ALLOWED**: the home page's best grants page, then that page's best.

| Verdict | Meaning | Next |
|---|---|---|
| NO-POLICY | No policy link, and the home page names none | grant pages |
| ALLOWED | Every linked policy was read, with no bar found | grant pages |
| BAR | Wording on automated reading, reuse or reproduction, commercial, personal or non-commercial use, or linking | nothing more |
| UNREAD | A file, a script-only or near-empty page, a footer filled by script, a dead or off-site link, a policy that defers to another, a policy page that links a file or has a "here" link to another site (unless the home page carries the same link), a policy link that reads as a grants link, a bot check (home, policy or grant page), too many policies for the cap | nothing more |
| REFUSED | robots.txt, 401, 403, 429, or a crawl delay over 120 seconds | nothing more |

Requests: at most 8 per host (robots.txt not counted), one at a time, at least 2.5 seconds apart, longer if robots.txt or `cycles.CRAWL_DELAYS` asks, shared by a host and its `www.` twin. Redirects are checked one at a time and never followed off the seed's site. Files are not requested. An address already in `cache/` is not asked again for 30 days (robots.txt: one day), so no verdict rests on an older policy.

## Limits

- A program cannot judge terms as a person does. It only refuses. **Every allowed host is still hand-checked, policies included, before anything is entered.**
- It reads the HTML as sent. A policy link added by script is invisible, so NO-POLICY can be wrong. A script-filled footer is only noticed when the HTML holds an empty `<footer>`, `role="contentinfo"` or `id="footer"` element. A footer notice that never says site, content, material or copyright can be missed on a home page.
- Links worded "Rules of Use", "Website Agreement" or "T&Cs" are not recognised as policy links, nor is a policy shown only in a frame or embed. A generic page such as "Policies and Procedures" or "Board Policies" is not read.
- The grants-link check is broad: it counts "apply", "guidelines", "nonprofit" and "opportunity", so an "Equal Opportunity Policy" link stops the host.
- The bot check is a list of phrases. "One moment, please" and "Pardon Our Interruption" are not on it, so such a page is only caught when it is too short or fails another rule.
- The wording rules are a list. A bar worded another way gets through ("All rights reserved", "solely for your own information", "may be used with prior written permission", "any unauthorised use is a violation"), and ordinary sentences are sometimes read as bars. In the first pilot, "does not sell, rent or lease its customer lists" was read as a bar.
- The deferral rule is blunt: "subject to the following terms" counts.
- Grant pages are only found through the home page's links and one step further. No candidate does not mean no program.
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
- **`sd.gov`, `mn.gov` and `tn.gov` are listed whole, subdomains included.** **Recommended:** keep them until Data's audit, then narrow to the hosts that refused if a county site falls under one.
- **When to run at scale.** **Recommended:** only after Data audits this code and Ren approves, then one state at a time with `--limit 25`, reading `refused.json` and a sample of the NO-POLICY home pages before the next state. County government seeds have not been tried live, so make their first run a 5-host pilot.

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
