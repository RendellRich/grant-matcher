# Accuracy gate (M8)

A local check that blocks switching the meter on. It runs the real Python scorers over hand-labelled items for ETO and three synthetic profiles, and says per profile and per case what the scorer got right. No network, no model, no CI job.

```
python tests/accuracy_gate.py                      # the table; exit 0 cleared, 1 below the bar, 2 bar met but a duplicate case fails
python -m pytest tests/test_accuracy_gate.py -v -s   # one pytest test per judgment, then the same table
```

The gate is cleared only when every profile gets at least 9 of 10 correct and no required case is waiting. Today it is **cleared**: every profile gets every judgment right, including the four duplicate cases, which run through M1's real dedup pass.

## What it measures

Each profile has a pool of 15 to 17 labelled items (federal notices, foundations, hand-kept county and community foundation programs). The gate scores the pool, merges the three lists by score and takes the first 10 Strong entries. Each judgment says one of:

- `strong`: the item must be in the Strong top 10.
- `not_strong`: the item must not be Strong at all (stricter than "not in the top 10").
- `dedup`: the item may share the Strong top 10 with its duplicate only once.

An item with `boost` is scored alone against only those key words, all taken from its own text, with a perfect meaning match. Two real programs are scored this way (Manatee children's services for ETO, the Tampa Bay cycle for the Miami-Dade group): without the cap each scores exactly 60, with it 59. Each profile also has one research grant written as the worst case (perfect meaning, every key word in its title and text): 65 or more without the cap, 59 with it. `test_worst_cases_would_reach_strong_without_the_cap` asserts both.

A judgment with a `caution` also needs the scorer to say it (for example "Not updated since Nov 20, 2026"). A profile passes when correct judgments are at least 90 percent of its total.

The gate has no embedding model, so each item carries a hand-set `fit` (0 to 1, how close the meaning is) in place of the model's similarity. That makes it the same on every machine, and it means the gate checks the rules around the meaning score (eligibility, county, invitation, freshness, caps), not the model. `test_the_gate_has_teeth` takes the caps away and requires the gate to fail.

## Fixtures (`tests/fixtures/accuracy/`)

| File | What it holds | Real or synthetic |
|---|---|---|
| `profiles.json` | ETO, a rural food pantry in DeSoto County, a youth arts group in Miami-Dade, a tribal-adjacent health group in Hendry County; each with 15 to 17 judgments, each with a one-line reason | Profiles 2 to 4 are synthetic. ETO's mission is its public service list; its Pinellas city list is an assumption. Federal and foundation records are synthetic (made-up EINs 99-000xxxx, example.org links, invented names), as are the program entries named `...-gate`. |
| `real-programs.json` | Seven hand-kept program entries copied from `data/local-FL.json` on 2026-12-02 with the contact field removed: Community Foundation of Tampa Bay annual cycle, Community Foundation of Sarasota County impact grants, Manatee children's services, Manatee health and human services, Manatee CDBG, Miami-Dade Cultural Advancement (by invitation), Florida Department of Health Cinotti screening grants | Real, frozen so the gate does not move when that file is edited |

Federal and foundation records are synthetic because the Grants.gov file changes twice a day and the foundation files are real organizations' tax data; a frozen copy of either would age or carry real EINs.

## Required cases and where they stand

| Case | Items | Result |
|---|---|---|
| (a) A county-limited community foundation cycle is never Strong outside its counties | real Sarasota and Tampa Bay cycles, plus three worst-case synthetic community foundation cycles (perfect meaning, every key word, wrong county) | holds in all four profiles |
| (b) A Manatee-only program is never Strong for a Pinellas profile | real Manatee children's services; worst-case synthetic Manatee funds (ETO, Hendry); Manatee health and human services (DeSoto, Hendry) and Manatee children's services (Miami-Dade) | holds |
| (c) Research-only, government-only, invitation-only items never appear in a Strong top 10 | NIH and fellowship notices; state-agency, state-and-local-government, tribal-only notices; foundations that take no unsolicited requests or give by invitation; preselected funders; the real Miami-Dade invitation-only program | holds in all four profiles |
| (c) Duplicates never appear in a Strong top 10 | a federal posted and forecast pair (ETO, tribal), the same EIN listed twice (food pantry), the same link and title listed twice (arts) | holds, through M1's dedup pass |
| (d) A source past its limit shows "not updated since [date]" and is capped at Possible | a stale federal record (ETO, food pantry, arts, tribal), a stale foundation (food pantry, arts, tribal) and a stale hand-kept program (ETO, food pantry, arts, tribal), each with a fresh twin that stays Strong | holds |

Run `python tests/accuracy_gate.py` for the current per-case, per-profile table; the counts out of the judgments are in `agent-log.md`.

## What changed in the scorers

Before this work, no rule held an item out of Strong. Every one of these was a points penalty, so an item with a perfect meaning match and every key word could still score 60 or more (for example, a county-only program for the wrong county scores 100 minus 40 = 60). A hard cap now holds an item at 59, the top of Possible (`POSSIBLE_TOP`), for:

| Rule | Where |
|---|---|
| Research grant (NIH research number, research or fellowship title, NSF) | `match.score`, `scoreFederal` |
| Aimed at tribes, state agencies, embassies or insurance (`TARGETED`) | `match.score`, `scoreFederal` |
| Foundation says it takes no unsolicited requests, or gives only to preselected groups (when those are shown) | `rank_more.score_foundations`, `scoreFoundations` |
| County, city or company program for places that do not include the profile's cities (only when the profile names its cities) | `rank_more.score_florida`, `score_foundations` (company programs), `scoreFlorida`, `scoreFoundations` |
| Hand-kept program open by invitation only (`by_invitation`, which had no scoring effect at all) | `rank_more.score_florida`, `scoreFlorida` |
| Source not read within its limit (new, below) | all three, both languages |
| Community foundation or United Way in the profile's state that gives in another part of it (December 2026, plan item N11; only when the page recognizes the profile's cities, that is `Profile.counties` is set) | `rank_more.score_foundations`, `scoreFoundations` |
| Foundation whose website says it isn't taking new requests (December 2026, plan item N13) | `rank_more.score_foundations`, `scoreFoundations` |

Since plan item N12 (December 2026), a federal grant with none of the profile's key words and no related word is held lower still, at 34, a long shot (`LONG_SHOT_TOP` in `match.score` and `scoreFederal`). Plan item N10 adds points, not a cap: 25 for a county program in the profile's own county when it uses a key word or related word or its meaning fit is above the state programs' median. The gate's profiles set no `counties`, so N10 and N11 do not change its results; `tests/fixtures/scoring-rules.json` checks both scorers against the same rows for N11 and N12.

**Freshness caps did not exist.** `grantmatch/freshness.py` measured age and reported it weekly; the export stamped `_checked` on each record for the card; the scorers ignored it. Now a record whose `_checked` date is more than its limit days before today gets the caution "Not updated since Nov 20, 2026" and is capped at Possible. Limits are the freshness check's own (`MAX_DAYS`): federal 3 days, foundations 45, hand-kept programs 90, and a state's program list 3, 10 or 14 days by its refresh job in `grantmatch/states.py`. A record with no `_checked` (the Streamlit app's live data) is never capped for age. `tests/test_accuracy_gate.py` checks the limits against `freshness.MAX_DAYS` and against the table in `web/src/score.ts`.

`grantmatch/match.py`, `grantmatch/rank_more.py` and `web/src/score.ts` were changed together. The parity test passes after rebuilding its golden file (`python -m grantmatch.export_web web/test-data --local --golden web/test-data/golden.json`; the file is git-ignored). `web/test/caps.test.ts` covers the same rules in TypeScript.

**Public numbers will drop.** In the parity suite's 18 profile cases, 230 foundation entries moved from Strong to Possible and 5,867 foundation scores and 275 California scores changed. Strong counts on the site, in ETO's background count and in the weekly email will fall by the share of Strong foundations that say they take no unsolicited requests. Warn Ren before merge, as for M1.

## Findings the scorer still fails (xfail, strict=False)

| # | Finding | Recommended |
|---|---|---|
| F1 | A program that has opened and gives no closing date (the real Sarasota cycle: "opens December 1, 2026; no closing date") is shown "Between rounds" and loses 15 points, here and on the card (`rank_more.between_rounds`, `ready.ts` `windowCheck`). | Treat "opens on or before today, no closing date" as open in both scorers and `ready.ts`, and say "closing date not listed". Small, but it changes cards and the golden file, so it is left for a decision. |
| F2 | A federal title that names only another state ("Literacy Centers - Guam") loses 25 points, so a perfect match is still Strong. | Add the other-place rule to the cap in `match.score` and `score.ts`. Same size as the caps added here. |
| F3 | A foundation whose own website says it is not taking new requests (`_cycle.s` is `closed`) was only noted on the card, so a perfect match was still Strong. | Done (December 2026, plan item N13): it loses 30 points and is held at Possible, never hidden, in `rank_more.score_foundations` and `score.ts`; the test is a plain test now. |
| F4 | The four duplicate cases (resolved with M1). | Done: M1's `grantmatch/dedup.py` is in this branch and `tests/accuracy_gate.py` loads it through `m1_hook`, which calls `federal`, `funders` and `programs` on each pool, drops the records M1 merges away and judges a merged item by the twin it was kept as. The cases are plain required tests. M1 folds a forecast into a posting only when both carry an `open_date` and the forecast's is on or before the posting's, so the fixture pairs carry them. |

Not decided here: a county-limited program for a profile with no cities typed. The scorer cannot tell where the group works, so it takes 10 points off and says "add your cities to check"; it stays eligible for Strong. A stricter rule would cap those at Possible too.

## Limits of the gate

- The labels and the `fit` values are one person's judgment. A second reader (Ren, a grant writer) should look over the `reason` lines in `profiles.json`.
- Fifteen to seventeen judgments per profile is a small sample. It checks that named rules hold; it does not measure how good the ranking is across thousands of real records.
- Real program entries are frozen as of 2026-12-02. If a real entry changes on the site, the gate keeps the old copy.

## Follow-ups (not done here)

- `grantmatch/export_web.py` (`stamp`): its docstring still says the stamps are "display only, scores never read it". The scorers now read `_checked`. M1 owns that file, so it was left alone.
- `docs/freshness.md` ("Last checked" section) says the same of the stamps and should say the read date caps a stale record at Possible. It is on M1's list of files, so it was left alone too.
- `_old_after` (stamped on every exported record by `export_web.old_after`, display and the email guard only) carries the same limits as the caps. The scorers keep their own copy of the table (a test checks the two agree). Recommended: let the scorers read `_old_after` when a record has it and drop the state table in `web/src/score.ts`, once a parity run is planned anyway.
