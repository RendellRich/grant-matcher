# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Delegated: a static site in `web/` (Vite, TypeScript, Preact) hosted on GitHub Pages. Matching runs in the visitor's browser: the mission is embedded with BAAI/bge-small-en-v1.5 (fp16 ONNX through transformers.js, which matches the Python fastembed vectors) and scored by a TypeScript port of `grantmatch/match.py` and `grantmatch/rank_more.py`, kept in step by a parity test. The data pipelines stay in Python; `grantmatch/export_web.py` turns their output into the files the site reads. The signed-in Workspace stays in the Streamlit app.

## Users

- **Primary:** people at small nonprofits, often a one-person development team or a founder, checking which grants are worth their limited time. They work late, on a phone as often as a laptop, and some use a screen reader.
- **Also:** advisors, consultants and volunteers who search on behalf of several nonprofits, so they switch profiles and compare results often.

## Product Purpose

Grant Matcher ranks federal grants (Grants.gov), private and community foundations (IRS 990-PF and 990 Schedule I) and Florida state programs (Catalog of State Financial Assistance) against a nonprofit's own mission, and says in plain words why each one is or is not a fit. Success is a short, ranked list worth applying to, found in minutes, with reasons the person believes.

## Positioning

It reads the funders' own records (tax returns, the federal and state catalogs) rather than a curated database, ranks by meaning and rare key words rather than keyword search alone, and checks the things that sink small applicants: 501(c)(3) status, cost sharing, award size against budget, research-only programs, programs aimed at tribes or state agencies, and deadlines. Every score comes with its reasons and cautions. It is freemium: searching and a first look at the matches are free (visitors see the 3 best matches, a free account the 10 best in each list), and Pro and Consultant plans pay for the full lists (with Funders to approach, its proof and peers, as the anchor), downloads, email and client work. Any funder can ask for its listing to be corrected or removed from the card itself. The matching model reads the mission in the visitor's browser; the profile is sent to the search server to rank, and is stored only when an account chooses to save it. Posted calls are never paid placement, and a source that bars commercial use is never part of a paid plan.

## Operating Context

- The visitor describes their work (mission, key words, funding areas, state, cities, 501(c)(3) status, budget, matching funds), then reads results grouped by source.
- Results are ranked Strong (60 and up), Possible (35 to 59) and Long shot. Each result shows a score out of 100, reasons it fits, cautions, facts, and details such as how to apply and past grants.
- Exports: CSV of matches and a calendar file (.ics) of federal deadlines. A profile can be downloaded as JSON and loaded later; it is stored on the server only for an account that saves it.
- Data refreshes: Grants.gov twice a day, Florida weekly (again since 2026-12-01), foundations monthly for every state (GitHub Actions).
- Foundation data covers every state once the monthly refresh has run; a state with no file says so.

## Capabilities and Constraints

- The Grants.gov notice must appear with exactly this wording: "This product uses the Grants.gov API but is not endorsed or certified by the U.S. Department of Health and Human Services."
- Ranking logic is not changed as part of design work. The TypeScript scorer must match the Python scorer.
- Known issue kept for parity: the "No close date listed" caution in `match.py` never shows when any grant has a date (pandas NaN check).
- The first visit downloads the matching model (about 67 MB) once; the built-in examples are scored without it.

## Brand Commitments

- Name: Grant Matcher.
- Writing: plain words, sentence case, buttons are verbs, no em dashes.
- One accent color; status colors only for meaning; no decoration for its own sake.
- Must not feel like a slick startup or marketing site: no hype, no gradients, nothing that reads as selling.

## Evidence on Hand

- Real data from Grants.gov, IRS e-file returns and the Florida catalog (`data/`, and the `data-latest` release).
- Twenty-four made-up example organizations (youth literacy, food pantry, youth arts, and a profile for each cause and kind of applicant the data holds enough listings for) used as demonstrations; they are examples, not clients. The list and how each was checked is in `docs/example-profiles-survey.md`.
- No testimonials, user counts or outcome claims exist. Do not invent them.

## Product Principles

1. The answer comes first: how many strong matches, and where, before anything else.
2. Every score explains itself, cautions included; the ranking is a starting point for judgment.
3. Nothing changes until the person asks; edits stay a draft until they update.
4. Fast to use and fast to trust, on a phone as well as a laptop.
5. Useful before paying, private by default: searching needs no account, a profile is stored only when someone chooses to save it, and no file or card names a person or gives their contact details.

## Accessibility & Inclusion

WCAG 2.2 AA in light and dark: AA contrast, visible focus, 44px targets, works at 320px wide, usable with NVDA and VoiceOver. Light and dark follow the system setting.
