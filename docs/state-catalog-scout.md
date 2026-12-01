# State catalog scout (Geordi, 2026-11-30)

Read-only research. No code changed. Scope: all 50 states and DC, biggest first.

**How this was done.** `docs/state-coverage.md` and `docs/policy-scan.md` already hold a full per-state audit from Nov 25-29. I read them first, then re-checked live only where a new source or a recount could change a ranking. Live checks used the project's agent string, robots.txt first, 3 s or more between requests to a host, one to four pages per site, no logins, forms or bot checks. Rows marked **(live)** were read today. Rows marked **(prior)** repeat the repo's earlier finding and were not re-verified today.

**Policy used.** Per Ren's brief: a commercial-use bar is OK but flagged `noncommercial_only`. robots disallow, scraping bans, login, bot checks and permission-required clauses are held. **Conflict to settle:** `docs/state-coverage.md` treats commercial bars as holds, because the README says Grant Matcher has paid subscription plans. Every `OK-noncommercial` verdict below (NC, WA, WI) is held under the repo's current rule until Ren says the free-only framing applies.

**Honest scale.** State catalogs cannot close the gap to GrantWatch (about 28k) or Instrumentl (36k+). Those are mostly foundation and federal listings. Everything below adds roughly 300 to 450 nonprofit-eligible entries if every pick is approved, about 1% of the gap. Florida's 1,294 was unusual: most states have 0 to 100 programs.

## Top 10 picks (new nonprofit-eligible entries per unit of effort)

| # | State | Source | Est. new (nonprofit-eligible) | Format | Terms verdict | Effort |
|---|---|---|---|---|---|---|
| 1 | NC | nc.gov Grant Opportunities table | ~85 programs listed, ~40 nonprofit-relevant | HTML table, server-rendered | OK-noncommercial | S |
| 2 | PA | pa.gov Discover State Grants search (JSON) | 125 nonprofit programs, ~40 open now | JSON (POST to the site's own search) | OK; needs Ren to reverse his Nov 25 "leave out" | M |
| 3 | WA | FundHubWA (adapter exists) | ~12 open | WordPress JSON | OK-noncommercial (held today) | S |
| 4 | TX | HHS Request for Applications table | 3 open now, ~20 a year | HTML table | OK, terms unread | S |
| 5 | MI | MI Funding Hub grant pages via sitemap | 100 to 250 non-federal, low confidence | HTML, one page per grant | OK, no terms page found | M |
| 6 | TX | Texas Register "In Addition" notices | 15 to 25 open at a time | Static HTML, free text | OK, policies unread | M |
| 7 | IL | CSFA open notices (adapter exists, paused) | 83 already in data; refresh only | HTML | Held: needs state's written OK | S |
| 8 | OH | Ohio Grants Partnership JSON (adapter exists, paused) | 14 already in data; refresh only | JSON | Held: robots.txt cert error | S |
| 9 | CA | Same portal CSV, plus its 1,879 closed rows | No new source. 1,228 closed nonprofit rows could show "likely to reopen" | CSV | OK (public domain) | S |
| 10 | multi | State humanities councils and arts agencies, one host each | ~150 to 250 programs across ~100 hosts | HTML | Per-host; many already held | L |

Rows 7 and 8 restore data that already ships, so they add freshness, not new count. Row 9 is a feature on data already fetched. Counting only new entries (rows 1 to 6 and 10): about 300 to 450.

**Recommended lines**
1. NC: Recommended. One static table, robots allows all, no deadlines so it behaves like the Florida catalog. Blocker is only the noncommercial clause (repo currently lists nc.gov as blocked).
2. PA: Recommended. Largest verified machine-readable list not yet built. www.pa.gov robots.txt disallows only voting PDFs and a form; the policy scan passed the host. The risk is that it is the site's internal search proxy, which is why Ren left it out. Build it with a fail-soft fallback.
3. WA: Recommended only if the free-only framing is accepted. Adapter already written, just unblock.
4. TX HHS: Recommended as a quick win bundled with row 6. Read the HHS site's terms first.
5. MI: Recommended with a pilot. Use the sitemap's `lastmod` to fetch only changed pages (about 600 touched in six months, about 30 a week after the first run), and drop federal items already in Grants.gov.
6. TX Register: Recommended after a terms read. The structure is prose, so extraction is the cost.
7. IL: Recommended: send the permission request already drafted in `docs/permission-requests.md`.
8. OH: Recommended: re-test robots.txt once; if the certificate is still broken, ask OBM for a published feed.
9. CA: Recommended as a small follow-up, and fix the robots issue below first.
10. Humanities and arts: Recommended as a steady slow job, not a build. Already partly done by hand in `data/local-XX.json`.

## Findings that need action

- **California adapter vs robots.txt (live).** `grantmatch/california.py` calls `https://data.ca.gov/api/3/action/package_show`. data.ca.gov's robots.txt says `Disallow: /api/`, and so does publish.data.ca.gov. The CSV download itself (`publish.data.ca.gov/.../california-grants-portal-data.csv`, which redirects to cloud storage) is not under `/api/`. Recommended: pin the CSV URL, or read the dataset's HTML page, so the daily job stays inside the project's own crawling rule. License on the dataset: Other (Public Domain).
- **California has no bigger source (live).** The CSV has 2,036 rows: 155 active, 2 forecasted, 1,879 closed. 157 open, 121 name nonprofits as applicants. Our 158 is the whole portal.
- **Socrata open data (live, one catalog query set).** No state publishes open calls on Socrata except Oregon's two housing datasets, which are empty. The rest are awards (NY, NJ, MD, CT, TX). Awards are useful for "who funds this" but not for open calls.
- **Texas eGrants funding schedule (live).** Abandoned: the newest dates are 2023 and 2024. Zero current calls. Do not build.

## Per-state table, ranked by population (the order Ren gave), then the rest

Columns: state, source, est. open or programs, nonprofit fit, format, terms verdict, effort. "Built" means a file or adapter already exists.

| State | Source | Est. count | Nonprofit fit | Format | Terms verdict | Effort | Note |
|---|---|---|---|---|---|---|---|
| TX | HHS RFA table `resources.hhs.texas.gov/rfa` (live) | 3 open | High (RFAs) | HTML table | OK, terms unread | S | robots allows the page |
| TX | Texas Register In Addition `sos.texas.gov/texreg` (live) | 15-25 open | Mixed, read each | HTML prose | OK, 4 policy pages unread | M | Weekly issue; recent issue had ~4 NOFAs and RFAs |
| TX | eGrants `egrants.gov.texas.gov` (live) | 0 current | n/a | HTML | robots.txt serves a web page, not a file | n/a | Stale since 2023 |
| TX | TxSmartBuy ESBD | n/a | n/a | n/a | Held: robots disallow (prior) | n/a | |
| TX | Texas Grant Resource Center, UT Hogg (live) | ~25-40 | High | HTML | OK on robots; editorial curation, terms unread | S | Mixes private funders; permission better |
| CA | California Grants Portal CSV (live) | 157 open of 2,036 rows | High (121) | CSV | OK | built | See robots finding |
| FL | Catalog of State Financial Assistance (prior) | 1,294 | High | HTML | Held: terms bar copying and republishing | built, paused | Data still ships |
| NY | SFS Search for Grant Opportunities (prior) | 36 open | 32 | HTML grid | OK, recheck before paid plans | built | No bigger source found; data.ny.gov holds awards only (live) |
| PA | pa.gov Discover State Grants (prior; robots live) | 380 programs, 80 open | 125 nonprofit | JSON POST | OK | M | Pick 2 |
| IL | CSFA open notices (prior) | 83 | High | HTML | Held: robots.txt answers with a web page | built, paused | Pick 7 |
| OH | Ohio Grants Partnership (prior) | 14 | High | JSON | Held: certificate error on robots.txt | built, paused | Pick 8 |
| GA | Georgia Grants Portal / CJCC (prior) | 0 to 1 | Low | HTML | OK | n/a | Portal says no applications available |
| NC | nc.gov Grant Opportunities (live) | ~85 programs | Medium, no eligibility field | HTML table | OK-noncommercial (nc.gov terms, per repo) | S | robots: Allow all |
| MI | MI Funding Hub, Michigan Municipal League and LEO (live) | 1,538 grant pages | Mixed, many federal copies | HTML per grant | OK; robots asks 3 s delay and allows `?grant=`; no terms page | M | REST list is blocked by `Disallow: /*?`; use the sitemap |
| NJ | Treasury state-data.csv (prior) | 31 open | Fair | CSV | OK | built | Page says list is incomplete; no bigger source found |
| VA | Governor's Grants directory; DCJS (prior) | 0 current | Low | HTML | Phone permission only, not in writing | n/a | Every deadline passed |
| WA | FundHubWA (prior) | ~12 | High | WP JSON | OK-noncommercial; held | S | Commerce conditions bar commercial use |
| AZ | grants.az.gov (Euna) (prior) | n/a | n/a | n/a | Held: subscriber login | n/a | No catalog |
| TN | Arts Commission pages (prior); tn.gov rural grants list PDF (search result, not read) | 12 earlier | Medium | HTML, PDF | Held: policy page unread | n/a | No consolidated state list per its own budget document |
| MA | mass.gov pages (prior) | 9 by hand | Medium | HTML | Phone permission only | n/a | No catalog; COMMBUYS not checked |
| IN | gn.ecivis.com; in.gov (prior) | n/a | n/a | n/a | Held: eCivis robots disallow all; in.gov bars retrieval systems | n/a | |
| MD | Commerce nonprofit page (prior) | 4 open | Fair | HTML | OK | built | Short list |
| MO | DNR, Arts Council, ServMO (prior) | 8 | High | HTML | OK with disclaimer | built | Three agencies only |
| WI | wisconsin.gov agency pages (prior) | n/a | n/a | HTML | Noncommercial wording; held | n/a | |
| CO | colorado.gov hosts (prior) | n/a | n/a | n/a | Held: 403 to scripts, robots included | n/a | data.colorado.gov has no calls |
| MN | Health and OJP pages (prior) | 13 open | 7 | HTML | OK | built | Statewide Find a Grant page has a bot check: held |
| SC | Arts Commission All Grants (prior) | 0 open to nonprofits | Low | HTML | OK | n/a | Applications paused since Nov 3 |
| AL | adeca.alabama.gov (prior) | n/a | n/a | n/a | Held: robots disallow ClaudeBot | n/a | |
| LA | crt.louisiana.gov and agency sites (prior) | n/a | n/a | n/a | Held: robots and script refusals | n/a | |
| KY | Arts Council grants (prior) | 2 open | High | HTML | OK | built | One agency only |
| OR | OHCS and ODHS housing Socrata (live count via catalog) | 0 now | n/a | Socrata JSON | OK | n/a | Empty: "No opportunities" |
| OK | oklahoma.gov (prior) | n/a | n/a | n/a | Skipped by Ren: Tyler Technologies bars bots | n/a | OK Grants needs registration |
| CT | portal.ct.gov, CTsource (prior) | n/a | n/a | HTML | Held: policy page read after grant pages | n/a | |
| AK | Online Public Notices RSS (prior) | ~1 grant a week | Low | RSS | OK | S | Left out by Ren |
| AR | Arts Council page (prior) | 3 | High | HTML | OK | built | One agency |
| DC | District Grants Clearinghouse (prior) | 10 | Unlabeled | HTML | OK (CC BY 3.0) | built | |
| DE | data.delaware.gov (prior) | 0 | n/a | Socrata, awards only | OK | n/a | |
| HI | HANDS JSON (prior) | 6 of 185 items mention grants | Low | JSON POST | Hawaii terms bar automation | n/a | Left out by Ren |
| ID | Education, Serve Idaho and others (prior) | 1 to 2 | Low | HTML | Mixed | n/a | |
| IA | IowaGrants.gov (prior) | 19 | Mixed | HTML | OK | built | |
| KS | Children's Cabinet; others (prior) | 1 | Low | HTML | grants.ks.gov refuses scripts | n/a | |
| ME | maine.gov (prior) | n/a | n/a | n/a | Held: robots.txt answers 403 | n/a | |
| MS | Human Services, Arts and others (prior) | 3 by hand | Medium | HTML | OK | n/a | No statewide list |
| MT | Arts Council (prior) | 3 | High | HTML | OK | built | One agency |
| NE | nebraska.gov (prior) | n/a | n/a | n/a | Held: bars robots and scrapers | n/a | |
| NV | airtable shared view (prior) | n/a | n/a | n/a | Held: robots disallow | n/a | |
| NH | nh.gov agencies (prior) | n/a | n/a | n/a | Held: 403 to scripts | n/a | |
| NM | New Mexico Arts (prior) | n/a | n/a | n/a | Held: terms bar reproduction | n/a | |
| ND | Arts Council (prior) | 0 | n/a | HTML | Held: policy slip | n/a | |
| RI | gn.ecivis.com embed (prior) | n/a | n/a | n/a | Held: eCivis robots | n/a | |
| SD | DSS; Arts Council (prior) | n/a | n/a | n/a | Skipped by Ren | n/a | |
| UT | Funding Opportunities Portal, Looker Studio (prior) | n/a | n/a | Looker report | Not requested | n/a | Program pages show closed rounds |
| VT | agriculture.vermont.gov (prior) | n/a | n/a | n/a | Held: robots disallow ClaudeBot | n/a | data.vermont.gov has past awards only |
| WV | grants.wv.gov AvailableGrants (prior) | 7 kept of 124 rows | 4 | SharePoint JSON | OK | built | |
| WY | Arts Council (prior) | 4 | 3 | HTML | OK | built | One agency; Power BI hub not readable |

**No usable catalog** (no open public list, or one we may not read): AZ (login), AL, AK (feed too thin), CO, CT, DE (awards only), GA (none open), HI, IN, KS, LA, ME, MS, NE, NV, NH, NM, ND, OK, OR (empty), RI, SD, TN, UT, VT, VA (stale), WI, plus SC while paused. Most have a humanities council or arts agency page worth a small by-hand entry (see pick 10), which the repo has already done for every state.

## What I could not verify

- PA's 380, 80 and 125 are the Nov 25 counts; I did not re-send the POST (payload not in the repo) and did not read the Arts Council policies page the policy scan flagged.
- Ohio, Illinois, Florida and every other host the repo holds were not asked, following the project's pause. Their counts are from the repo's data files (IL 83 and OH 14 from the data-latest release; FL 1,294).
- MI Funding Hub: only one grant page and the sitemap were read. The share of non-federal listings is unknown, so the 100 to 250 range is a guess. No terms page was found, only a privacy policy.
- Texas Register and sos.texas.gov: its linked Disclaimer, Privacy, Link and Accessibility policies were not read. HHS and TDHCA terms were not read.
- NC's nonprofit eligibility is not in the table; the 40 is an estimate. The nc.gov terms wording comes from the repo's earlier check.
- TN rural grants PDF, pahouse.com roundups, COMMBUYS (MA) and Wisconsin's agency catalogs surfaced in searches and were not opened.
- Update frequency is stated only where seen: CA daily, MI sitemap lastmod daily, Texas Register weekly, the rest not observed.
- Nothing about NASAA or humanities-council host terms was read; pick 10 needs a per-host policy check first.
