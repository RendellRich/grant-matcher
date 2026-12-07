# Pricing page update: solutionsbyrich.com/grant-matcher

Corrected text for Ren to apply. The page was read on December 5, 2026 and nothing on it was changed.

## Order matters

1. Approve the new legal text, put the text in `docs/policies/`, and let the site deploy.
   Until then the refund promises exist only on the old Refund Policy page: **do not move or remove that page first.**
2. Then change the pricing page (below) and Stripe's links.

## Where the numbers come from

Read on December 5, 2026 from the live app's public files, `data/meta.json` and `data/coverage.json` under
https://rendellrich.github.io/grant-matcher/. Federal grants were read December 4 (Eastern), the foundation files were
made November 19, Florida's programs were read November 23, and other state lists have their own dates. Foundation
counts are of foundations listed under their home state, so none is counted twice.

## What covers every state, and what doesn't

- **Every state and DC:** federal grants; private foundations, community foundations, public foundations and United
  Ways, from their IRS returns (53 states and territories have foundation data); funders to approach, from the same
  returns.
- **Not every state:** state grant lists cover 20 states and DC (DC's list is empty right now). Several are partial (one to three agencies or a short
  list), and Illinois' and Ohio's reading is paused. Other states have only programs entered by hand, and county and city
  programs are partial everywhere (Florida's list is the fullest). Today the app counts at least one state, county or
  city program listed in 49 states (some lists, such as New Jersey's, don't say who may apply); it counts none for Utah
  or DC.

## Text changes

### 1. Top paragraph

**Current:** Grant Matcher ranks federal grants, foundations that give in Florida and Florida state programs against your
mission, and tells you in plain words why each one fits. Start free, or get Pro for $39 a month. Grant writers with
several clients can get Consultant for $89. On the waitlist? Use the founding code we emailed you at checkout.

**Replacement:** Grant Matcher ranks federal grants and foundations in every state, plus state and local programs where
we have them, against your mission, and tells you in plain words why each one fits. Start free, or get Pro for $39 a
month. Grant writers with several clients can get Consultant for $89 a month. Have a founding code? Enter it at
checkout.

### 2. Free plan list

**Current:**
- The top 10 matches in each list: federal, foundations and state programs
- Reasons and cautions on every match
- How many more strong matches Pro would show
- Sign in with Google or a code by email, no password

**Replacement:**
- The 10 best matches in each list, plus community foundation cycles and your county's programs
- Reasons and cautions on every match you see
- How many more strong matches Pro would show
- Funders to approach: the "Can we apply?" checks on every one, and 1 of them in full
- Email reminders for up to 3 grants at a time, if you turn them on
- A monthly note counting your new strong matches, if you turn it on (the first goes out in January 2027 or later)
- Sign in with Google or a code by email, no password

### 3. Pro list

**Current:** includes "Every match, not just the top 10" and "Email reminders 14 and 3 days before each deadline".

**Replacement:** add after "Every match, not just the top 10":
- Every funder to approach in full, with proof and peers

and change the reminder line to:
- Email reminders 14 and 3 days before the deadlines of every grant on your shortlist

### 4. "What it searches" table

**Current:**

| Source | Records | Checked |
| --- | --- | --- |
| Federal grants on Grants.gov, open and forecast | 1,364 | Twice a day |
| Private foundations that give in Florida | 4,584 | Monthly |
| Community and public foundations that give in Florida | 613 | Monthly |
| Florida state programs open to nonprofits | 207 | Weekly |
| Foundation websites, for an open cycle or deadline | Each with a site | Weekly |

Counts as of November 19, 2026. Foundations come from their own IRS tax returns. Florida programs come from the state's
Catalog of State Financial Assistance, with money the Legislature set aside for named groups left out.

**Replacement:**

| Source | Records | Checked |
| --- | --- | --- |
| Federal grants on Grants.gov, open and forecast | 1,284 | Twice a day |
| Private foundations, every state and DC | 27,227 | Monthly |
| Community foundations, public foundations and United Ways, every state and DC | 3,844 | Monthly |
| State, county and city programs listed (partial; some lists don't say who may apply) | 743 | Daily to weekly, by source; Illinois and Ohio are paused |
| of which Florida | 241 | Weekly |
| Foundation websites, for an open cycle or deadline | Each with a site | Weekly |

Counts as of December 5, 2026. Foundations come from their own IRS tax returns. Federal grants and foundations cover
every state. State grant lists cover 20 states, some of them only in part; other programs
are entered by hand, and county and city programs are a partial list. Money the Legislature set aside for named groups
is left out of Florida's catalog.

### 5. Questions

**Remove** (waitlist leftover):

> **Does joining cost anything?** No. It is your email and three quick questions.

**"Will there always be a free plan?" Current:** Yes. A free account shows the top 10 matches in each list, with the
reasons. Pro adds every match, the filters, downloads, deadline tracking, the weekly email and deadline reminders.

**Replacement:** Yes. A free account shows the 10 best matches in each list with the reasons, the checks on every funder
to approach with 1 in full, reminders for up to 3 grants and a monthly note. Pro adds every match, every funder to
approach in full, the filters, downloads, the weekly email and reminders for every grant.

### 6. Legal links

| Where | Current | Replacement |
| --- | --- | --- |
| Footer and "See the Privacy Policy" | `/grant-matcher/privacy/` | https://rendellrich.github.io/grant-matcher/#/privacy |
| Footer, Terms of Service | `/grant-matcher/terms/` | https://rendellrich.github.io/grant-matcher/#/terms |
| Footer and "See the Refund Policy" | `/grant-matcher/refunds/` | https://rendellrich.github.io/grant-matcher/#/terms (label it "Terms and refunds"). The refund text is there only after the new legal text is approved and deployed |

Keep the three old addresses working: replace each old page's content with one line that links to the matching in-app
page, so old receipts, bookmarks and outside links don't break.

### 6a. After the hosting move (docs/hosting-move.md)

Ren's pricing page links to the app in 8 places. At the switch, change each from `https://rendellrich.github.io/grant-matcher/...` to `https://grantmatcher.solutionsbyrich.com/...`, keeping the endings. Read from the live page on December 5, 2026:

| Link | Count | New address |
| --- | --- | --- |
| Get Pro (monthly) | 3 | https://grantmatcher.solutionsbyrich.com/?upgrade=pro |
| Get Pro (yearly) | 2 | https://grantmatcher.solutionsbyrich.com/?upgrade=pro&interval=year |
| Consultant | 1 | https://grantmatcher.solutionsbyrich.com/?upgrade=consultant |
| "Try it free" and "Start free" | 2 | https://grantmatcher.solutionsbyrich.com/ |

The legal links in the table above become `https://grantmatcher.solutionsbyrich.com/#/privacy` and `/#/terms`. The live pages are at `/grant-matcher/privacy/`, `/terms/` and `/refunds/` (the root paths `/privacy/`, `/terms/`, `/refunds/` return 404, so the "one line redirect" note above is out of date). The Terms address line needs new wording: `docs/drafts/solutionsbyrich-terms-address-draft.md`.

### 7. Stripe (dashboard, Public details)

Set Terms of service to https://grantmatcher.solutionsbyrich.com/#/terms and Privacy policy to
https://grantmatcher.solutionsbyrich.com/#/privacy (the main address since step 5; the github.io pages still work). `docs/billing.md` says to check where they point today first.
Only after that consider `CHECKOUT_TERMS_CONSENT=on`.

**Google sign-in: leave its links alone.** The README says Google's branding page lists only solutionsbyrich.com, and
that a github.io link there makes the sign-in screen lose the "Grant Matcher" name. Keep its privacy and terms links on
solutionsbyrich.com, where the one-line pages above send people on.

## Check before applying

- **Free reminders and the monthly note** need migration `20261204120000_opt_in_email.sql`, and the note needs its
  schedule ([monthly-note-schedule.md](monthly-note-schedule.md)). Neither was verified on December 5.
- **Founding prices.** The page says they go to the first 50 people from the waitlist. The codes in `docs/billing.md`
  are for first-time customers, 50 uses each, not tied to the waitlist. Keep or reword that line and the founding
  amounts as you decide; the app itself doesn't mention them.
  Recommended: keep the amounts and say "Founding prices are for first-time customers who enter a founding code at
  checkout, on monthly billing, while the 50 uses for each plan last", after checking in Stripe that the codes are
  still active.
- **The weekly sample** is labelled "from the November 19, 2026 data". It was not rechecked.
- **Privacy of this page.** The old Privacy Policy also covers the waitlist form and this page's fonts, which the app's
  Privacy page doesn't (question Q21 about the old Privacy page).
