# Discovery crawler (grantmatch/discover.py)

Finds **candidate** county government and community foundation grant pages for counties that have no source, or only funders to ask. A candidate is a page for a person to check. It is not a source: the program never writes `data/local-*.json`, refuses an `--out` folder inside `data/`, and nothing it finds goes on the site without the usual hand check.

## Run

```
python -m grantmatch.discover --state MI --limit 5 --out build/discover/MI
python -m grantmatch.discover --state MI --limit 5 --out build/discover/MI --census gov_units_2026.zip
```

`--limit` (hosts to visit) is required. Without `--census` or `--download`, only community foundations are seeded, and the summary says so. `--download` fetches the Census zip into `--out`.

Written to `--out`: `candidates.json` (state, counties, host, address, title, grant words, what `cycles.classify` read about dates, verdict, policy addresses), `refused.json` (hosts refused or skipped, with the reason), `evidence.json` (every request per host, in order, with status and cache file) and `cache/` (the answers).

## How it works

Seeds are county governments' own websites in the Census Government Units listing and community foundations' websites in the `community-<ST>` release files, each with its gap counties (from `data/county-sources.json.gz`). Foundations are placed in counties by the same rules as the coverage report.

Not visited at all: hosts in `cycles.BLOCKED_HOSTS` (holds included), paused hosts, hosts in `data/check-by-hand.json`, and pages on another company's platform.

Per host, enforced in code:

1. robots.txt, read with the project's agent. Unreadable, redirected off site, or keeping out this crawler or an Anthropic agent: refused.
2. Home page.
3. Every terms, privacy, use, legal, policy or disclaimer link on it, and any those pages link.
4. Verdict.
5. Only after **NO-POLICY** or **ALLOWED**: the home page's best grants page, then that page's best.

| Verdict | Meaning | Next |
|---|---|---|
| NO-POLICY | No policy link, and the home page names none | grant pages |
| ALLOWED | Every linked policy was read, with no bar found | grant pages |
| BAR | Wording on automated reading, reuse or reproduction, commercial, personal or non-commercial use, or linking | nothing more |
| UNREAD | A file, a script-only or near-empty page, a dead or off-site link, a policy that defers to another, a bot check, too many policies for the cap | nothing more |
| REFUSED | robots.txt, 401, 403, 429, or a crawl delay over 120 seconds | nothing more |

Requests: at most 8 per host (robots.txt not counted), one at a time, at least 2.5 seconds apart, longer if robots.txt or `cycles.CRAWL_DELAYS` asks, shared by a host and its `www.` twin. Redirects are checked one at a time and never followed off the seed's site. Files are not requested. An address already in `cache/` is not asked again (robots.txt is asked again after a day).

## Limits

- A program cannot judge terms as a person does. It only refuses. **Every allowed host is still hand-checked, policies included, before anything is entered.**
- It reads the HTML as sent. A policy link added by script is invisible, so NO-POLICY can be wrong. A footer notice that never says site, content, material or copyright can be missed on a home page.
- The wording rules are a list. A bar worded another way gets through, and ordinary sentences are sometimes read as bars. In the first pilot, "does not sell, rent or lease its customer lists" was read as a bar.
- The deferral rule is blunt: "subject to the following terms" counts.
- Grant pages are only found through the home page's links and one step further. No candidate does not mean no program.
- A candidate is any page that mentions grants. County pages about grants the county itself receives will appear.
- The cache never expires apart from robots.txt. Use a new `--out` folder to read sites again.
- `refused.json` is a list to review, not an instruction: nothing adds a host to `data/check-by-hand.json` on its own.

## Judgment calls

- **Strict wording rules, false bars included.** **Recommended:** keep them, because a false bar costs one candidate and a missed bar breaks a site's terms. After Data's audit, consider one narrow exception for sentences about customer or mailing lists, a common privacy template.
- **On home and grant pages, only sentences about the site or its content can bar.** **Recommended:** keep it, because "Commercial vehicles only" is county news, not terms. Policy pages are read in full.
- **A third party's policy linked as a policy (Google's, say) makes the host UNREAD.** **Recommended:** keep it, because the program can't tell a third party's notice from a policy the site follows.
- **Any linked "policy" counts, investment and spending policies included.** **Recommended:** keep it, because the labels alone don't show which ones bind a visitor.
- **No policy linked allows grant pages.** **Recommended:** keep it, because it matches the policy scan's PASS-NONE, and the hand check covers script-built footers.
- **A crawl delay over 120 seconds refuses the host.** **Recommended:** keep it, because waiting that long stalls a run and asking sooner would ignore the site.
- **Cached pages are reused with no expiry.** **Recommended:** keep it, because it means no address is asked twice, and a new folder gives a fresh read.
- **Refused hosts are not added to check-by-hand automatically.** **Recommended:** a person adds them after reading the reason, because some refusals are false.
- **When to run at scale.** **Recommended:** only after Data audits this code and Ren approves, then one state at a time with `--limit 25`, reading `refused.json` and a sample of the NO-POLICY home pages before the next state. County government seeds have not been tried live, so make their first run a 5-host pilot.

## First pilot (2026-11-29)

Michigan, community foundations only (no Census file was at hand), 5 hosts, 17 requests, 4 candidate pages.

| Host | Verdict | Hand reading of the saved pages |
|---|---|---|
| 4ccf.org | NO-POLICY | No policy link or mention on the pages read. Agrees. |
| aaacf.org | BAR | The privacy policy has no bar on automation, reuse or linking. **Wrong, in the safe direction.** |
| abouthccf.org | UNREAD | Its privacy policy is a .docx, not opened. Agrees. |
| alleganfoundation.org | REFUSED | robots.txt keeps ClaudeBot out. Agrees. |
| barrycf.org | NO-POLICY | No policy link or mention on the pages read. Agrees. |

No host was classified ALLOWED, so that verdict has not been tried on a real site.
