# Hand reading of held sites: review log

## Batch 1 (PR 94)

| Round | Commit | Reviewer | Result |
|---|---|---|---|
| 1 | bce9182 | project-critic | FAIL |
| 2 | bbda5fd | project-critic | PASS, three minor notes |
| after round 2 | bed4fb6 | not re-run | the three minor notes fixed |
| audit | bed4fb6 | Data | narrow FAIL: data sound, four paperwork and code defects |
| after audit | the commit that adds this file's line | not re-run through the critic | defects fixed, terms paths probed |

Round 1, one row per check:

| Check | Round 1 | What fixed it | Round 2 |
|---|---|---|---|
| 15 sampled verdicts | FAIL: 14 agreed; gcrcf.org should be held (its privacy policy was never read in the first pass) | held again (it timed out when asked once more) | PASS |
| Releases with a missed bar | FAIL: gcrcf.org, and oshkoshareacf.org (names Terms of Service that were not found) | both held | PASS |
| 13 new entries, checked live | FAIL: 11 clean; Chester wording misleading; CFNIL Neighborhood counties inferred; two minor wording points | Chester, Berrien and FM Area reworded; CFNIL Neighborhood dropped (12 entries) | PASS |
| Data consistency and test edits | FAIL for gcrcf.org only | held in every list | PASS |
| pytest | PASS, 1327 passed, 3 skipped | | PASS, 1328 passed, 3 skipped |
| Crawl-delay | FAIL: a delay written before any User-agent line was missed by the policy reading and `cycles.wait_turn` | `cycles.wait_turn` reads it | PASS |
| No em dashes or email addresses added | PASS | | PASS |

Round 2 minor notes, fixed in bed4fb6: the held reasons of gcrcf.org and oshkoshareacf.org, a delay over 120 seconds written early was paced instead of refused, and an old line in policy-scan.md.

Data's audit, fixed after bed4fb6: `_asked_delay` counted other bots' delays; this log was not tracked and the PR had no critic table; three held reasons did not say why; the disclosure of unlogged reads and the 3 second pacing needed the host names; 54 releases rested on a privacy page alone (their terms paths are now probed).
