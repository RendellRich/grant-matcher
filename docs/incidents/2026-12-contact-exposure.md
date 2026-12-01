# Incident: personal contact data in shipped data files

Internal note for Ren and any counsel. It holds dates, field names and counts only. No names or values. Not legal advice.

## What happened

The data files carried the contact details foundations put in their IRS returns, contact fields from state grant lists, and grant recipient names that read as people. The cards hid most of this in the browser (`web/src/contact.ts`), but the files themselves were not scrubbed.

## Dates

| Date (2026) | Event |
|---|---|
| Nov 13 | Foundation snapshot first committed to the public repository (`data/foundations/FL.json.gz`). Release data published as `data-latest` assets. |
| Nov 14 to Nov 19 | The static site on GitHub Pages shipped the data files with the page. |
| Nov 19 | Data files moved to the private bucket. Paid plans went live: paying accounts can download a state's files. |
| Dec 1 | Found by the planning council. Scrub written (this change). |
| Dec 1 | With Ren's approval, 128 of the 292 `data-latest` assets replaced with scrubbed copies; all 292 downloaded again and checked, no hits. Florida snapshots scrubbed on the PR branch. |
| Dec 1 | An audit found street addresses typed into the website field (13 foundations, and 9 more entries that were no web address) still in the public release and the Florida snapshot, and address lines in the page-watch state. Fixed; with Ren's approval 32 release assets replaced. A final review then found two foundations whose website was their own email without the @; with Ren's approval 60 more release assets replaced, and all 292 checked again. |
| Pending | Scrub merged. |
| Pending | Private bucket overwritten, bundles rebuilt, Pages redeployed. |
| Pending | Grep of the bucket, bundles and Pages comes back clean. |

## Fields exposed

- Foundation how-to-apply section: contact name, phone, email, mailing address (including c/o, attn and PO box lines), and names or addresses inside its free text (what to send, deadlines, restrictions).
- Community foundation records: the organization's phone.
- Foundation website field: a street address typed in place of a web address.
- The giving-history block's list of places: a few city values were attn or PO box lines (the scrub removes 71 entries, counted across state files, including any with digits or a box number).
- Foundation grant lists: recipient names that read as people, and purpose text naming a person.
- State grant lists: the contact field (name, email, phone).
- Federal and state listing text: email addresses and phone numbers.
- Hand-kept local programs: office contacts in 35 records, some naming staff.

## Counts

Counted December 1, 2026 from the `data-latest` release files, all states, each foundation once.

| What | Count |
|---|---|
| Foundations in the files | 31,085 |
| Contact field filled | 26,223 |
| Of those, reading as a person's name | 18,545 |
| Phone filled | 29,237 |
| Email filled | 6,683 |
| Mailing address filled | 26,365 |
| Of those, with a c/o, attn or PO box line | 4,974 |
| How-to-apply text naming a person, email, phone or address | 2,849 |
| Listed grants (unique) | 426,632 |
| Recipient name reading as a person and not matching an organization in the IRS master file (an estimate: the rule also catches some organizations) | 121,832 |
| Purpose text naming a person or an address | 1,390 |
| Hand-kept local programs with a contact | 35 |

Florida alone: 4,704 contact fields and 5,229 phones in the current release files. These are the figures the plan of December 1 gave as 4,702 and 5,216; they were never the all-state totals.

State lists (repository snapshot): California 158 records with a contact, Washington 11, West Virginia 2. Florida's catalog (1,280) is held and has not been exported since December 1.

## Where

| Place | State on December 1 |
|---|---|
| Private `data` bucket (downloadable by paying accounts since Nov 19) | Not read directly; it holds the last export. Needs overwriting. |
| `data-latest` release assets (public) | Replaced December 1 with scrubbed copies. Until this change merges, each scheduled refresh uploads unscrubbed files again; after it, every writer scrubs. |
| Repository `main`, `data/` snapshots (public) | Until this change merges, the Florida foundation snapshot holds 4,461 contact fields, 4,335 phones and 1,235 emails. This change scrubs every committed snapshot and trims local contacts. |
| Git history of `main` (public) | Holds all earlier versions. |
| GitHub Pages | The live site serves only the small public files; four data file names checked return 404. No `gh-pages` branch exists. Pages carried the data files from Nov 14 to Nov 19. |

## What the fix does

`grantmatch/privacy.py`, used by every refresh writer and by the export, takes the contact name, phone, email and address out of every foundation record, blanks state contact fields, removes emails and phone numbers from listing text, drops text that names a person to reach or gives a mailing address, and keeps a recipient name only when an organization in the IRS Exempt Organizations Business Master File bears it. `tests/test_pii.py` checks the output. The rules find names by cues and shapes, so a bare name in running text with no cue can get through.

## Not recallable

Copies that anyone already downloaded cannot be recalled.

## Open

- History rewrite (first council, D5), now to include these files.
- The Streamlit app reads the release files; the deployed app may hold an older copy until it restarts.
