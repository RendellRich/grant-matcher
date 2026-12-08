# Legal wording these changes make untrue

For Ren, December 8, 2026. Branch `feature/account-page`: free accounts can save one profile and shortlist (off until they turn it on), self-serve account deletion, and the Account panel. Nothing here has been edited on solutionsbyrich.com or in the app's own policy files. Every replacement below is a draft for you to approve.

The pages were read once on December 8, 2026, read-only, after checking robots.txt (it allows all crawlers). Email addresses on those pages are hidden by Cloudflare's email protection, so they are written here as [email].

Two decisions sit under the wording. The drafts use the recommended answer for each; tell me if you want the other one and I'll redo those drafts:

1. **Refunds on self-deletion.** Deleting an account cancels the Stripe subscription at once, with no refund made by the function. The Refund Policy promises a refund of the unused part only when *we* end a plan or close an account. **Recommended: no automatic refund; a person who wants one emails, under the existing first-payment and yearly-renewal rules.** Why: the person chose to delete, which is the same as cancelling, and the Terms and Refund Policy already say how cancelling and refunds work; an automatic refund would make deleting a way around those rules, and the function would need Stripe refund permissions it doesn't have.
2. **Email deletion requests.** Deleting by email can stay as a second route. **Recommended: it stays.** Why: someone who can't sign in any more (lost access to the email, or never finished signing in) still needs a way to ask, and the email route also covers requests the button doesn't, such as asking for a copy of what we hold first.

## solutionsbyrich.com/grant-matcher/privacy/ (Privacy Policy, effective November 20, 2026)

URL: https://solutionsbyrich.com/grant-matcher/privacy/

1. **What we collect**
   - Current: "Your profile and shortlist, on paid plans, so they're the same on every device where you sign in."
   - Why untrue: a free account can now save its profile and shortlist too.
   - Replacement: "Your profile and shortlist, if saving to your account is on, so they're the same on every device where you sign in. Paid plans start with it on; on the Free plan it stays off until you press "Save to my account"."

2. **Your search profile**
   - Current: "On the free plan, your shortlist, stages and due dates are kept in your browser, not on our servers, unless you turn on deadline reminders."
   - Why untrue: a free account that turns on saving keeps them on our servers too.
   - Replacement: "On the free plan, your shortlist, stages and due dates are kept in your browser, not on our servers, unless you turn on saving to your account or deadline reminders."

3. **Your search profile**
   - Current: "On a paid plan, Grant Matcher also saves the profile you last searched with and your whole shortlist (each grant's details as shown, its stage and your due date) to your account, so they follow you to other devices."
   - Why untrue: it is no longer only on a paid plan.
   - Replacement: "While saving to your account is on (from the start on a paid plan, or once you press "Save to my account" on the Free plan), Grant Matcher also saves the profile you last searched with and your whole shortlist (each grant's details as shown, its stage and your due date) to your account, so they follow you to other devices. The Free and Pro plans keep one profile; Consultant keeps one for each client."

4. **Your search profile**
   - Current: "If your paid plan ends, the saved copy, your weekly email profile and your deadline reminders stay on your account for one year in case you come back, then we delete them."
   - Why untrue: saving now stops when a paid plan ends unless the person turns it on again on Free, and the one profile and shortlist a free account chose to save is not deleted after the year.
   - Replacement: "If your paid plan ends, saving to your account stops unless you turn it on again on the Free plan. The saved copy, your weekly email profile and your deadline reminders stay on your account for one year in case you come back, then we delete them, except the one profile and shortlist the Free plan saves if you turned saving on."

5. **What your browser keeps**
   - Current: "Grant Matcher stores a few things on your device so it works smoothly: your sign-in session, your shortlist, on a paid plan your profile, which grants you've already seen, a copy of the grant data for faster loading, and, on our plans page, your light or dark setting."
   - Why untrue: the browser now keeps the profile for any account that saves to the account, not only a paid one.
   - Replacement: "Grant Matcher stores a few things on your device so it works smoothly: your sign-in session, your shortlist, your profile while saving to your account is on, which grants you've already seen, a copy of the grant data for faster loading, and, on our plans page, your light or dark setting."

6. **Your choices**
   - Current: "You can ask us for a copy of your account information, to correct it, or to delete your account by emailing [email] from the address on the account."
   - Why untrue: deleting no longer needs an email; it is self-serve.
   - Replacement: "You can delete your account yourself with "Delete my account" in the Account panel in Grant Matcher. You can also ask us for a copy of your account information, to correct it, or to delete your account by emailing [email] from the address on the account."

7. **Your choices**
   - Current: "Deleting your account ends any paid plan."
   - Why untrue: it is now more specific. Deleting cancels the plan at once, not at the end of the period paid for, which is what "ends" reads as next to the Terms' cancel sentence.
   - Replacement: "Deleting your account cancels any paid plan right away, without waiting for the end of the month or year you paid for, and deletes your saved profiles, shortlists and email settings. It can't be undone."

## solutionsbyrich.com/grant-matcher/terms/ (Terms of Service, effective November 20, 2026)

URL: https://solutionsbyrich.com/grant-matcher/terms/

No sentence on this page becomes untrue. The Terms never say saving is paid-only, and "You can cancel at any time with "Manage plan" in Grant Matcher. Your paid features stay on until the end of the month or year you've paid for, and then your account returns to the Free plan." is still true of Manage plan. One gap:

- **Plans and billing**, after the "You can cancel at any time" sentence. Suggested addition: "If you delete your account with "Delete my account", your paid plan is cancelled at once and your paid features end then. Refunds follow our Refund Policy."

## solutionsbyrich.com/grant-matcher/refunds/ (Refund Policy, effective November 20, 2026)

URL: https://solutionsbyrich.com/grant-matcher/refunds/

No sentence becomes untrue, but self-deletion is a new way a plan ends early that the page doesn't mention. Under decision 1 above, suggested addition after "Later payments": "If you delete your account yourself, your plan is cancelled at once. The unused part of that month or year isn't refunded, except under the first-payment and yearly-renewal rules above."

## solutionsbyrich.com/grant-matcher/ (product page; not a policy, listed because it carries the same claim)

URL: https://solutionsbyrich.com/grant-matcher/

1. **Pro's feature list**
   - Current: "Your profile and shortlist on any device"
   - Why untrue: listed as a Pro feature, but Free has it too now (one profile, once turned on).
   - Replacement: move it to the Free list as "Your profile and shortlist on any device, once you turn on saving".

2. **FAQ, "Where does my mission go?"**
   - Current: "On Pro, the profile you last searched with and your shortlist are saved to your account so they're on every device, and you can delete that copy any time."
   - Why untrue: not only on Pro.
   - Replacement: "If you turn on saving to your account (Pro starts with it on), the profile you last searched with and your shortlist are saved to your account so they're on every device, and you can delete that copy any time."

## In the app: docs/policies/privacy.md and docs/policies/terms.md (needs Ren's approval; not edited)

These files are the app's own Privacy and Terms pages (`web/src/policypages.tsx` reads them). They are Ren-approved legal wording, so they are unchanged on this branch.

### docs/policies/privacy.md (effective December 7, 2026)

1. **With an account**
   - Current: "On a paid plan your profile and shortlist are saved to your account so they follow you between devices. You can turn that off, and turning it off deletes the saved copy."
   - Why untrue: free accounts can save too, and saving is off for them until they turn it on.
   - Replacement: "Your profile and shortlist are saved to your account, so they follow you between devices, while saving is on: from the start on a paid plan, and on a free account only after you press "Save to my account". A free or Pro account keeps one profile. You can turn saving off, and turning it off deletes the saved copy."

2. **How long we keep it**
   - Current: "Your account and what you save: until you ask us to delete it."
   - Why untrue: you can now delete it yourself.
   - Replacement: "Your account and what you save: until you delete your account in the Account panel, or ask us to."

3. **How long we keep it**
   - Current: "Saved profiles, shortlists, weekly email settings and reminders: deleted one year after a paid plan ends. Your account stays, on the Free plan."
   - Why untrue: the one profile and shortlist a free account chose to save is kept after that year.
   - Replacement: "Saved profiles, shortlists, weekly email settings and reminders: deleted one year after a paid plan ends, except the one profile and shortlist the Free plan saves if you turned saving on. Your account stays, on the Free plan."

4. **Download or delete your data**
   - Current: "Email ren@solutionsbyrich.com from the address on your account with the subject "Download or delete my data"."
   - Why untrue: deletion is now self-serve (download still needs the email).
   - Replacement: "To delete your account, use "Delete my account" in the Account panel. It cancels any paid plan at once and deletes your account, saved profiles, shortlists and email settings; payment records stay with Stripe, as the law requires. To download your data, or if you can't sign in, email ren@solutionsbyrich.com from the address on your account with the subject "Download or delete my data"."

5. **Download or delete your data**
   - Current: "If you pay for a plan, cancel it in Manage plan first, or say in the email that you want it cancelled."
   - Why untrue: deleting in the app cancels the plan itself, so the first step is no longer needed there.
   - Replacement: "If you ask by email and pay for a plan, cancel it in Manage plan first, or say in the email that you want it cancelled."

### docs/policies/terms.md (effective December 5, 2026)

No sentence becomes untrue. Two places that could say more:

- **Cancelling**: "Your saved profile and shortlist are kept for one year after that." Still true (they are kept at least a year); if you want it exact, add: "If you turned on saving on the Free plan, the one profile and shortlist Free saves stays."
- **Accounts**: suggested addition: "You can delete your account any time with "Delete my account" in the Account panel. A paid plan is cancelled at once, and this can't be undone."
