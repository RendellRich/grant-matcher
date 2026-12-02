# Privacy (DRAFT, not published, awaiting Ren's approval: Decision 0)

> Also check which sender mails the sign-in code (see `docs/data-inventory.md`).
>
> Before this ships as the /privacy page (PR-C or PR-C2), set the marked blank [EFFECTIVE DATE] at go-live (the contact email is filled in). Check it against `docs/data-inventory.md`. This is not legal advice; counsel is the safe check.
>
> The page is built from this file (`web/src/policypages.tsx`). Lines that start with ">" are drafting notes and do not show on the page. `web/test/policies.test.ts` lists every marked blank.

Effective [EFFECTIVE DATE].

Grant Matcher is run by Solutions by Rich LLC. This page says what we hold about you, who handles it for us, how long it is kept and how to remove it.

## Without an account

Your mission is turned into numbers in your browser. When you search, your profile (your mission, key words, state, cities and other answers) and those numbers are sent to our search server to rank grants. The server does not save them. Please don't type names or details about the people you serve.

Your shortlist and your choices stay in your browser.

## Signing in

You sign in with a code we email you, or with Google. If you choose Google, Google handles the sign-in and gives Supabase, which runs our sign-in, your email address and your Google account's ID (and your name and profile picture address, if Google sends them). We never see your Google password.

## With an account

We hold your email address and, if you use them, what you save: your profile, your shortlist, reminder dates, and on Consultant your clients' profiles under the names you give them. We keep a log of when you searched, with a one-way code for each search instead of its words.

On a paid plan your profile and shortlist are saved to your account so they follow you between devices. You can turn that off, and turning it off deletes the saved copy.

## Emails

We email sign-in codes. The weekly email and deadline reminders are off until you turn them on, and each has a way to turn it off. Payment receipts and renewal reminders come from Stripe.

## If you sign in through Exceed the Odds

Exceed the Odds sends us your email address to sign you in. We keep a one-time code so the sign-in can't be reused, cleared at a later sign-in once it is an hour old. We also keep a record of your full search access, which lasts 12 hours; the record stays until your account is deleted.

## If you post a grant or ask for a removal

We keep your contact email, which only our team sees, and a one-way code made from your network address to limit how many requests one place can send. Everything else in an approved posting is public.

## Counts

We count how often things happen, such as searches or sign-ups, as one number per day. The count holds no name, account, network address, page address or state. We use no third-party analytics, advertising or tracking cookies.

## Who handles data for us

- **Supabase:** our database, sign-in and server functions. Its platform logs include network addresses.
- **Stripe:** payments. Card details are entered on Stripe's pages; we never see your card number.
- **Resend:** sends the weekly email and deadline reminders, so it receives your email address and the email's content.
- **GitHub Pages:** hosts the website. GitHub's server logs include your network address and browser details.
- **Google:** only if you choose Sign in with Google; Google handles that sign-in.

We do not sell your data, or funders' data. To run the matching model, your browser downloads supporting code from jsDelivr, and the model itself from Hugging Face if the copy on our site is missing. Both see your network address. If you use Grant Matcher inside Exceed the Odds, your strong matches, anything you send to its pipeline and a profile you save there go to that site.

## What stays on your device

Your sign-in, shortlist, "More like this" and "Not for us" marks, a note of what you saw last time, your own profile, a plan you picked before signing in (this tab only), and the downloaded data and matching model. When printed reports arrive, any "Prepared by" name you type will stay on your device too (not built yet).

To clear it: sign out, then use your browser's "clear site data" (sometimes called "cookies and site data") for this site. This also removes the downloaded model, which downloads again if you need it.

## How long we keep it

- Postings we reject are deleted, and so are ones nobody reviewed within 60 days.

- Your account and what you save: until you ask us to delete it.
- Saved profiles, shortlists, weekly email settings and reminders: deleted one year after a paid plan ends. Your account stays, on the Free plan.
- Search log: 13 months.
- Funder and removal requests: the network-address code is cleared after 90 days. Your contact email is cleared 90 days after we decide on the posting or answer the request.
- Billing records: Stripe and our billing log keep what we need for accounts and tax.

## Download or delete your data

Email ren@solutionsbyrich.com from the address on your account with the subject "Download or delete my data". We handle it within 10 business days. If you pay for a plan, cancel it in Manage plan first, or say in the email that you want it cancelled.

## Correct or remove a listing

For a grant you posted, use "Request removal of a posting" on the Posting rules page (linked at the bottom of the site). For anything else about your organization, email ren@solutionsbyrich.com.

> Note for PR-C and M6: once the "Is this your organization?" link ships (M6), name it here as the correction and removal route.

## Consultants

If you enter a client's details, you are responsible for having that client's permission.

## Changes

We will update this page when what we collect or who handles it changes, and change the date above.

## Contact

ren@solutionsbyrich.com
