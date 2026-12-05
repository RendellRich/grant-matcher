# Legal draft, December 2026: one set of legal pages

**Draft for Ren to approve. Nothing here is published.** The app builds its Terms and Privacy pages from
`docs/policies/terms.md` and `docs/policies/privacy.md`, and neither file is changed by this draft. This is not legal
advice; a lawyer has not read it.

**The problem.** The pricing page (solutionsbyrich.com/grant-matcher) links its own Terms, Privacy Policy and Refund
Policy, all effective November 20, 2026. The app's Terms (December 3) and Privacy (December 4) say something else, mainly
about refunds and notice. The plan: keep the app's pages as the only set, move the public promises into them, then point
the pricing page and Stripe at them ([pricing-page-update.md](pricing-page-update.md)).

Public pages read on December 5, 2026. Order matters: approve and publish these changes first, then move the links.

## Terms changes

### T1. Effective date

**Before:** Effective December 3, 2026.

**After:** Effective [DATE YOU APPROVE].

### T2. Paid plans and renewal: price changes

**Before:** Pro and Consultant are subscriptions billed through Stripe: Pro monthly or yearly, Consultant monthly. The
price and the billing period are shown before you pay. **Your plan renews automatically until you cancel.** Stripe emails
a reminder before each renewal.

**After:** the same paragraph, then: We will give you at least 30 days' notice by email before a price change applies to
your plan.

### T3. Refunds (replaces the whole section)

**Before:** Cancel any time in Manage plan. Your plan runs to the end of the period already paid. We do not refund part
of a period unless the law where you live requires it.

**After:**

> Cancel any time in Manage plan. Your plan runs to the end of the period already paid.
>
> **Your first payment.** If Grant Matcher isn't right for you, email us within 14 days of your first payment on a plan
> and we will refund that payment in full. This applies once per organization.
>
> **Later payments.** After the first payment, we do not refund part of a month or year, except as set out below or where
> the law where you live requires it.
>
> **Yearly renewals.** If a yearly plan renews and you didn't mean to keep it, email us within 14 days of the renewal and
> we will refund that renewal in full.
>
> **We will always refund:**
> - a charge made in error, such as a duplicate charge or a charge after you cancelled;
> - a month you paid for (or that month's share of a yearly payment) but couldn't use because Grant Matcher was down for
>   most of it;
> - the unused part of a month or year if we end a plan or close your account for a reason other than a breach of these
>   terms.
>
> To ask, email ren@solutionsbyrich.com from the address on your account and say which charge.

When pasting into `terms.md`, drop the `>` marks: the page hides lines that start with them. The page reads only `##`
headings, `-` lists, paragraphs and bold, so keep each list item on one line.

### T4. Changes and ending

**Before:** We may change the service or these terms. If a change matters to you, we will post it here with a new date.
We may end an account that breaks these terms.

**After:** We may change the service or these terms. We will post the new version here with a new effective date, and
email paid subscribers about any material change at least 30 days before it applies. We may end an account that breaks
these terms.

### T5. Governing law (new section, before Contact)

**Before:** nothing.

**After:** ## Governing law. These terms are governed by the laws of the State of Florida, without regard to its conflict
of law rules.

## Privacy changes

### P1. Effective date

**Before:** Effective December 4, 2026.

**After:** Effective [DATE YOU APPROVE].

### P2. What stays on your device: remove the unbuilt line

**Before:** Your sign-in, shortlist, "More like this" and "Not for us" marks, a note of what you saw last time, your own
profile, a plan you picked before signing in (this tab only), and the downloaded data and matching model. When printed
reports arrive, any "Prepared by" name you type will stay on your device too (not built yet).

**After:** Your sign-in, shortlist, "More like this" and "Not for us" marks, a note of what you saw last time, your own
profile, a plan you picked before signing in (this tab only), and the downloaded data and matching model.

The whole sentence goes, not only "(not built yet)": without those words it would promise a report that doesn't exist.

### P3. Changes: email about material changes

**Before:** We will update this page when what we collect or who handles it changes, and change the date above.

**After:** We will update this page when what we collect or who handles it changes, and change the date above. We will
email account holders about any material change.

## Questions: public promises the list for this draft did not name

None of these is in the "After" text above. Say keep or drop for each. Dropping one that people could rely on is itself a
change they may be owed notice of.

| # | Old page | What it says, in short | Recommended |
| --- | --- | --- | --- |
| Q1 | Terms | Disputes are handled in state or federal courts in Florida (it sits with the governing law) | Add to T5 |
| Q2 | Terms | Using the service after a change takes effect means accepting the new terms | Add to T4 if you want it; it binds users, so it is your call |
| Q3 | Terms | A founding price lasts as long as that subscription stays active, and carries to yearly | Add. Founding codes exist and the pricing page offers them |
| Q4 | Terms | Switching monthly to yearly applies at once with credit; yearly to monthly when the year ends | Add. `docs/billing.md` says the portal does this |
| Q5 | Terms | Prices don't include sales tax; any tax is added at checkout | Check first: `docs/billing.md` says Stripe Tax is off |
| Q6 | Terms | A failed payment is retried with an email, then the plan ends and the account goes to Free | Add |
| Q7 | Terms | "Coming soon" features are not part of a plan, and add no charge to a plan you already have | Drop if the new pricing page has no "Coming soon" |
| Q8 | Terms | Before ending a paid plan altogether, we tell you first (the refund half is in T3) | Add |
| Q9 | Terms | You keep what you enter and may use your results, downloads and calendar files | Add |
| Q10 | Refunds | No cancellation fee and no call to make; no further charge after cancelling | Add |
| Q11 | Refunds | Answer within two business days; refunds go to the card used, usually in 5 to 10 business days | Add only if you can keep the two days |
| Q12 | Refunds | Please contact us before disputing a charge | Optional; a request, not a promise |
| Q13 | Privacy | If a breach affects you, we will tell you | Add. The app's page has no breach promise |
| Q14 | Privacy | New-feature or offer email only if you joined the waitlist or asked | The app's page says every other email is off until you turn it on; decide if the waitlist still gets mail |
| Q15 | Privacy | Billing records are usually kept up to seven years | Optional; the app says "what we need for accounts and tax" |
| Q16 | Privacy | Search fingerprints are deleted with the account | The app says the search log is kept 13 months. Confirm deleting an account also deletes it |
| Q17 | Privacy | You can ask us to correct your account information | Add "correct" to "Download or delete your data" |
| Q18 | Privacy | Not directed to children under 13; none knowingly collected | Add |
| Q19 | Privacy | Information may be shared if the law requires, to protect rights or safety, or in a sale or merger | Your call; it is a permission you would be keeping or giving up |
| Q20 | Privacy | With Google sign-in, only your email address is used | The app says Supabase also receives your Google ID, name and picture. Keep the app's fuller wording |
| Q21 | Privacy | Also names Cloudflare, Google Forms (waitlist answers) and Google Fonts (pricing page) | These cover the pricing page, which the app's Privacy does not. If the old Privacy page goes, either add them or remove the form and fonts from that page |

## Are account holders owed notice of the December 3 and 4 changes?

**Recommended: yes. If anyone other than your own test accounts has an account, send one short email once the changes
above are approved and live.** Not legal advice.

Why:

- The old Privacy Policy, still linked from the pricing page, promises to "email account holders about any material
  change". It sets no deadline, so a late email is better than none. The app's Privacy adds things the old one never
  covered (free account reminders and the monthly note, posted grants and corrections, Exceed the Odds sign-in, the
  built but switched off monthly limit), which a reasonable reader would likely call material.
- The old Terms promise to email "paid subscribers about any material change at least 30 days before". The app's
  December 3 Terms left out the refunds and the notice promise, which would be material and against the user. Approving
  T2 to T4 puts them back. Until a subscriber has had 30 days' notice, treat the old promises as still applying to them
  (honor a refund request under either text).
- The app does not know who read which page, and nobody was asked to accept the new ones. Assume an account made before
  December 5 may rely on the old pages.
- Not checked: how many accounts or paid subscribers there are (no database access was used). `docs/billing.md` says no
  real sale has yet proven the Stripe webhook, so there may be no paid subscriber at all.

If there are no accounts but your own, no email is needed: publish, move the links and keep this file as the record.

If you add anything from the questions above that is against the user (Q2, Q19), paid subscribers get 30 days' notice
before it applies. The additions in T2 to T5 and P3 favor the user, except the governing law line, which the old Terms
already had.

### Draft notice (not sent)

> **Subject:** Changes to the Grant Matcher Terms and Privacy pages
>
> Hello,
>
> We moved our Terms and Privacy pages into the app, and they are now the only versions:
> https://rendellrich.github.io/grant-matcher/#/terms and
> https://rendellrich.github.io/grant-matcher/#/privacy
>
> Privacy now also covers optional reminder and monthly emails for free accounts, grants posted by funders, correction
> requests, sign-in through Exceed the Odds, and a monthly limit for free accounts that is not switched on.
>
> The first version of the new Terms, dated December 3, left out our refund and notice promises. They are back: a full
> refund within 14 days of your first payment or of a yearly renewal, refunds for charges made in error and in the other
> cases the Terms list, and, for paid plans, 30 days' notice by email before a material change to the Terms or a price
> change.
>
> Nothing you need to do. Questions: reply to this email.
>
> Solutions by Rich LLC

Before sending: send only after the pages say what the email says, to account addresses only, one recipient per message,
and add any item you took from the questions table.
