---
name: Grant Matcher
description: The funding directory on the reference shelf, ranked against your own mission, with the score in a ledger margin.
colors:
  ground: "#ffffff"
  paper: "#f2f5f8"
  cloth: "#14213d"
  on-cloth: "#ffffff"
  on-cloth-muted: "#c5cfdf"
  band-accent: "#6fd3c8"
  ink: "#0f1b2d"
  muted: "#4a5568"
  rule: "#dbe2ea"
  edge: "#7a8699"
  accent: "#0b6e69"
  on-accent: "#ffffff"
  strong-bg: "#d6efec"
  strong-fg: "#0d4f4b"
  tint: "#e7f3f2"
  long-bg: "#eef1f5"
  long-fg: "#374151"
  caution: "#8a5a00"
  error: "#b3261e"
  ground-dark: "#0b1220"
  paper-dark: "#111a2b"
  cloth-dark: "#132c50"
  on-cloth-dark: "#f1f5fb"
  on-cloth-muted-dark: "#b9c7da"
  band-accent-dark: "#5cc8bd"
  ink-dark: "#e6ebf2"
  muted-dark: "#a3b0c2"
  rule-dark: "#243049"
  edge-dark: "#6b7a92"
  accent-dark: "#5cc8bd"
  on-accent-dark: "#0b1220"
  strong-bg-dark: "#0d4f4b"
  strong-fg-dark: "#d6efec"
  tint-dark: "#0f2a30"
  long-bg-dark: "#1c2537"
  long-fg-dark: "#cbd5e1"
  caution-dark: "#e3b65c"
  error-dark: "#ff8f86"
typography:
  headline:
    fontFamily: "Atkinson Hyperlegible Next Variable, Atkinson Hyperlegible Next, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "clamp(1.5rem, 1.1rem + 1.4vw, 2.125rem)"
    fontWeight: 400
    lineHeight: 1.2
    letterSpacing: "-0.012em"
  title:
    fontFamily: "Atkinson Hyperlegible Next Variable, Atkinson Hyperlegible Next, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 400
    lineHeight: 1.25
    letterSpacing: "-0.01em"
  wordmark:
    fontFamily: "Atkinson Hyperlegible Next Variable, Atkinson Hyperlegible Next, system-ui, sans-serif"
    fontSize: "1.3125rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.01em"
  answer-count:
    fontFamily: "Source Serif 4 Variable, Source Serif 4, Georgia, serif"
    fontSize: "clamp(2.75rem, 1.9rem + 3.2vw, 4.25rem)"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "-0.02em"
  figure:
    fontFamily: "IBM Plex Mono, ui-monospace, Consolas, monospace"
    fontSize: "0.8125rem to 2rem"
    fontWeight: 500
    lineHeight: 1
    fontFeature: "tnum"
  entry-name:
    fontFamily: "Source Serif 4 Variable, Source Serif 4, Georgia, serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "-0.003em"
  group-title:
    fontFamily: "Atkinson Hyperlegible Next Variable, Atkinson Hyperlegible Next, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 650
    lineHeight: 1.3
  body:
    fontFamily: "Atkinson Hyperlegible Next Variable, Atkinson Hyperlegible Next, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
    fontFeature: "lnum"
  label:
    fontFamily: "Atkinson Hyperlegible Next Variable, Atkinson Hyperlegible Next, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 600
    lineHeight: 1.2
  meta:
    fontFamily: "Atkinson Hyperlegible Next Variable, Atkinson Hyperlegible Next, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  caption:
    fontFamily: "Atkinson Hyperlegible Next Variable, Atkinson Hyperlegible Next, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 700
    lineHeight: 1.3
    fontFeature: "tnum"
rounded:
  focus: "2px"
  md: "6px"
  pill: "999px"
spacing:
  2xs: "4px"
  xs: "6px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  2xl: "24px"
  3xl: "32px"
  gutter: "48px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "44px"
    width: "100%"
  button-secondary:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "44px"
  button-secondary-hover:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
  input:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "9px 12px"
    height: "44px"
  index-tab:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    padding: "0 14px"
    height: "44px"
  index-tab-hover:
    backgroundColor: "{colors.strong-bg}"
  index-tab-selected:
    backgroundColor: "{colors.cloth}"
    textColor: "{colors.on-cloth}"
  tier-strong:
    backgroundColor: "{colors.strong-bg}"
    textColor: "{colors.strong-fg}"
    typography: "{typography.caption}"
    rounded: "{rounded.pill}"
    padding: "2px 9px"
  tier-possible:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.accent}"
    typography: "{typography.caption}"
    rounded: "{rounded.pill}"
    padding: "2px 9px"
  tier-long:
    backgroundColor: "{colors.long-bg}"
    textColor: "{colors.long-fg}"
    typography: "{typography.caption}"
    rounded: "{rounded.pill}"
    padding: "2px 9px"
  ledger-rule:
    backgroundColor: "{colors.rule}"
    rounded: "{rounded.pill}"
    width: "4px"
    height: "3.75rem"
  filter-chip:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "0 12px"
    height: "44px"
  filter-chip-on:
    backgroundColor: "{colors.tint}"
    textColor: "{colors.ink}"
  note:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "12px 16px"
---

# Design System: Grant Matcher

## Overview


> **December 2026 update: the Solutions by Rich frame and a light/dark button.** Every page now opens with a thin near-black Solutions by Rich top bar (#0b0c0f, text #efe9df, focus #ff4f2e), the same in both themes, holding the SBR logo (a link to solutionsbyrich.com), the name, Plans, Shortlist, Sign in and a light/dark button. The button saves the choice (`gm-theme` in localStorage and a solutionsbyrich.com cookie) and sets `data-theme` on `<html>` before the first paint; with no choice the system setting rules; inside ETO's frame there is no bar and no button. The band has its own tokens (`--band`, `--on-band`, `--on-band-muted`, `--band-accent`, `--band-line`, `--band-btn`, `--band-focus` and the fills): pale grey-blue #e9eef3 with dark words in light, the navy cloth #132c50 in dark. The selected tab keeps the cloth navy in both. Headings and the answer count are set in Hanken Grotesk 400/600 (the SBR face, self-hosted); funder names keep Source Serif 4; Atkinson stays for words and Plex Mono for figures. Buttons and chips are pills (`--pill: 999px`); fields keep `--r`. Every new visit opens on "Which grants fit your work?" with How it works, What we search, Plans and Who runs Grant Matcher below it; the sample is one tap away. Where this note and older text below disagree, this note wins.
**Creative North Star: "The reference shelf directory"**

Grant Matcher looks like the printed funding directory a librarian keeps behind the desk, rebuilt to read your mission back to you. A navy band holds the name, the answer (a large count in the serif, then one chip per source) and the Grants.gov notice. Below it, results are dense listings set on hairline rules on plain ground, not floating cards: each score sits in a ledger margin as a large figure beside one fixed 0 to 100 rule, like page numbers down a printed directory, then the funder's name in a text serif, a catalog number in figures, run-in facts and the reasons that a grant fits or could sink you. The page answers the hand: filter chips apply at once with their counts, a county map shows where the funders gave, and every change moves the count.

The system is calm, sturdy and plain. Type does the ranking quietly because a fixed visual scale carries the rank. There is one accent color, and status colors appear only when they mean something. It refuses the category default of a grey filter sidebar beside interchangeable soft cards, and it must never read as a slick startup: no gradients, no hype, no decoration for its own sake.

The public static site in `web/` is the source of this system. The Streamlit workspace (`app.py`) predates it and is not the reference for new public surfaces.

**Key Characteristics:**
- Navy band and selected index tab; plain white ground in light, deep blue-black in dark, never cream.
- One accent, register teal; amber and red only for meaning.
- Atkinson Hyperlegible Next for every working word; Source Serif 4 for funder and entry names and the answer count; IBM Plex Mono 500 for figures only.
- The ledger margin: every score as a large figure beside the upright 0 to 100 rule.
- Ruled directory listings, not cards.
- One score rule, one fixed 0 to 100 scale, the same on every entry.
- Light and dark follow the system setting; AA in both.

## Colors

A narrow world: one navy for the shell, one register teal accent for action and rank, cool blue-grey neutrals, and two status colors held back for meaning. No competitor in the category uses teal (Candid is yellow, Instrumentl orange and lime, GrantWatch blue and yellow, Grantable cream and purple), so a cropped screenshot is still ours.

### Primary
- **Binding navy** (cloth): the header band and the selected index tab, plus the 2px rule under the tab row and above "Getting ready to apply". It is the binding of the book, never a button fill.
- **Register teal** (accent, #0b6e69): the primary button, links, focus rings, the ledger rule fill, map shading, giving charts, the selected segment, a pressed chip's tick and outline, checkbox and range controls, fit icons and the "On shortlist" state. 6.09:1 on white. In dark mode it lifts to #5cc8bd (9.32:1 on the dark ground, 8.66:1 on dark paper) and its text partner turns dark (on-accent-dark).
- **Band teal** (band-accent, #6fd3c8 light, #5cc8bd dark): the same hue in its light tone, used only on the cloth band (the strong counts in the answer chips, the first-run button and the model-down retry button, the model progress bar). 9.00:1 on cloth.

### Neutral
- **Plain ground** (ground): page background. White in light, deep blue-black in dark.
- **Shelf paper** (paper): quiet fills: unselected tabs, notes, button hover in light.
- **Ink** (ink): body text, entry names, deadlines, catalog numbers.
- **Muted ink** (muted): hints, run-in facts, award sizes, the printed key, the long shot rule fill.
- **Hairline** (rule): entry rules, column divider, the empty track of the score rule.
- **Control edge** (edge): borders on inputs, buttons, the segmented control, and the select chevron.
- **Tier tints** (strong-bg / strong-fg, long-bg / long-fg): the Strong and Long shot chips (7.79:1). strong-bg also serves as the tab hover.
- **Pressed tint** (tint): the fill of a pressed filter chip, under its accent outline.

### Status
- **Caution amber** (caution): caution icons, the confirm guard outline, the warning note outline. Nothing else.
- **Error red** (error): error text. Nothing else.

### Named Rules
**The One Teal Voice Rule.** There is one accent. Navy is structure, register teal is action and rank; no third hue joins them. Band teal is the same hue's light tone and lives only on the band.

**The Meaning-Only Status Rule.** Amber appears only for cautions and red only for errors. Never use either to decorate, highlight or brand.

**The No Cream Rule.** Ground is plain white in light and deep blue-black in dark. Warm paper tints are not part of this world.

## Typography

**Body Font:** Atkinson Hyperlegible Next Variable (with system-ui, Segoe UI, sans-serif)
**Name Font:** Source Serif 4 Variable (with Georgia, serif)
**Figure Font:** IBM Plex Mono, weight 500 only

All three are SIL OFL, self-hosted from Fontsource (`web/src/fonts.css`), Latin and Latin Extended only (Plex Mono Latin only). Vietnamese, Cyrillic and Greek letters fall back to the system's sans or serif. Atkinson draws a slashed zero; the Fontsource build has no feature that turns it off (zero, salt, ss01 to ss07 and cv01 to cv05 were tried), so it stays in running text, where it also tells 0 from O.

**Character:** Atkinson Hyperlegible Next, drawn by the Braille Institute for low-vision readers, does all the work; it is plain without reading as a government form. The text serif appears where a directory would set a proper name, and for the answer's count. The mono carries every figure a person scans: scores, counts, money, days left, catalog numbers. Three families, each with one strict job.

### Hierarchy
- **Answer count** (Source Serif 4, 600, clamp 2.75rem to 4.25rem, 1): the number of strong matches in the band, followed by "strong matches" in the serif at 500 and headline size.
- **Headline** (400, clamp 1.5rem to 2.125rem, 1.15): the band's other answers ("Reading Florida foundations' tax returns against your mission.", "No strong matches yet"). Max 36ch.
- **Figure** (IBM Plex Mono 500, tabular): the ledger figure at 2rem (1.5rem on phones), deadlines and typical grants at 0.875rem, counts in chips and tabs, catalog numbers, the figures line at 0.8125rem.
- **Title** (400, 1.5rem, 1.25): the tally above each list ("18 strong foundations, 30 more worth a look") with counts in 700; also checklist headings. Section heads like "Long shots" use 400 at 1.375rem.
- **Wordmark** (700, 1.3125rem, 1.2): the product name in the band.
- **Entry name** (Source Serif 4, 600, 1.25rem, 1.3; 1.125rem at 560px and below): funder, program and grant names only.
- **Group title** (650, 1.125rem, 1.3): the form title and the "Getting ready to apply" summary (1.25rem there); fieldset legends at 1rem.
- **Body** (400, 1rem, 1.5): running text; long text held to 62 to 70ch.
- **Label** (600, 0.9375rem): field labels, buttons, tabs, deadlines.
- **Meta** (400, 0.875rem): hints, run-in facts, form status.
- **Caption** (700, 0.8125rem): tier chips; the printed key uses 400 at the same size.
- **Group label** (700, 0.875rem, all small caps, 0.06em, muted): "Why it fits" and "Check first".

### Named Rules
**The Names and Answer Serif Rule.** Source Serif 4 is for funder and entry names, section names like "Funders to approach", and the answer's count. Headings, labels and buttons stay in Atkinson Hyperlegible Next.

**The Figures Face Rule.** IBM Plex Mono is for figures only: scores, counts, money, days left, catalog numbers and EINs. Never for sentences, labels or headings. Running text keeps its numbers in the body face.

## Layout

A two-column work area at desktop, max 77.5rem wide with 1.5rem side padding: the profile column (18rem to 21rem) on the left, then a 3rem gap and the results column (max 50rem). The profile column is separated by a single hairline, is sticky to the top, scrolls on its own inside the viewport, and keeps the Update matches button pinned at its foot on ground.

The profile reads top to bottom in the order a person thinks about their work: About your work (mission, focus area checkboxes, more key words, federal funding areas), Who you serve, Where you work (state, cities or counties, how services are delivered), Your organization (501(c)(3) status, fiscal sponsor when not Yes, budget, year founded, matching funds, registrations), What you're asking for, and Funders and timing. The three optional groups (Who you serve, What you're asking for, Funders and timing) fold away behind a disclosure in the group-heading style, with "N chosen" beside the name so a closed group still shows it is doing something. Checkbox groups are a fieldset with a visible legend and one 44px row per choice.

Inside the results column, the order is fixed: example or warning note, the index tab row with the strong count as each tab's number, the tally with its printed key, on the Foundations tab the county map, then search and the filter chips with "Showing N of M", then the ruled entries.

Inside each entry the columns are fixed: the ledger margin (4.5rem) holds the score figure and the upright rule; beside it, the tier chip at left with the deadline countdown right-aligned on the same line; the entry name; the catalog number and run-in facts; the reasons list; then the shortlist mark at the right and the details disclosure at the left. On the Shortlist tab, entries are grouped under Applying, Saved and Submitted headings, and each one has a Stage select with the date it moved, above the details row; changing it keeps focus on that select in its new group and announces the move. Below it, a Your deadline date field with the days left (caution color within a week). A Coming up list (next 30 days) sits above the groups, Applying and Saved sort by deadline, and a changed or withdrawn federal deadline shows as a caution line under the date. When something is due within a week, a note at the top of the results links to the shortlist.

A profile in a state with no state catalog gets no state tab, unless the state has hand-kept county and city programs: then the tab is "{State} local programs", its tally says they are county and city programs entered by hand with partial coverage, and the note says the same. Either way a plain note above the tabs says what is missing and what still covers the state, and gives only a reason the research established: the pages checked didn't give a list that can be read in, a machine-readable list isn't read in, no current list was found, or the key sites can't be used because their rules or terms don't allow it or they turn automated readers away. The note never says a state has no grants. The line above a state's open calls names the source, says when coverage is partial, and never says a list names nonprofits when it doesn't say who may apply. Calls with no stated eligibility are counted apart from the ones that list nonprofits ("3 of 7 ... list nonprofits as eligible; 1 more doesn't say who may apply"). A call with no stated eligibility says "Who may apply isn't listed; read the notice" as a plain note, never "Open to nonprofits".

Spacing runs on a quarter-rem rhythm (4, 6, 8, 12, 16, 20, 24, 32, 48px). Entries are dense: 20px above, 12px below, 8px between parts.

**Responsive behavior.**
- At 860px and below the layout becomes one column with 1rem padding, the band lede shortens to one line ("Ranks grants against your mission and says why each fits. Free to try, no account needed."), and the profile folds away. After Find grants or Update matches, the profile folds away again once the results are in, focus moves to the results and the result tabs scroll to the top of the screen (at once under reduced motion); with the model down the band stays in view instead. One sticky bar at the foot of the screen (safe-area aware) holds two 44px buttons, "Edit profile" and "Filters (N on)"; it is the only sticky layer.
- At 560px and below a foundation's card is shorter: it keeps the score, tier, name, right-hand figure, kind and city, "Why it fits", "Check first" and "Can we apply?", and its details open with what the card leaves out (the EIN, grant totals, tax year, "IRS data last checked", the grants-per-year chart, the filing notice and its links, the "also" notes) and end with the correction link. Both copies are in the page and CSS shows one (`hide-phone`, `phone-only`). A tab that reads "0 +0" is not drawn (Shortlist and Local stay), and the Plans page opens with three lines (No account, Free account, Pro with its price) before the table.
- At 560px and below the tabs become a 2x2 grid with short labels (Florida, Foundations, Federal, Taking applications, Shortlist; DC for the District of Columbia), whose two columns shrink together and put a count under its label when both don't fit, the answer chips show the strong count only (the possible count stays for screen readers), the ledger margin narrows to 3rem with the figure above a short level rule, the filter chips fold behind the Filters button except the ones that are on, details rows stack, and the shortlist mark moves below the details.
- At 400px and below the masthead keeps the wordmark, the shortlist mark and count, and Sign in (or Account) on one row; the word "Shortlist" is for screen readers only.
- A blank profile (no mission, key words or focus areas) turns the band into the first-run prompt and the page into one column until the first search or "Use the full profile form".
- Every layout works at 320px wide with no horizontal scroll.

## Elevation & Depth

Flat. Depth comes from tonal blocks (the cloth band, the paper fills) and from hairline rules. Box-shadows are 1px inset outlines that act as borders (the Possible chip, the warning note, a pressed filter chip), plus one soft offset shadow on floating layers only: a filter chip's panel and the ETO toast.

### Named Rules
**The Rules Not Cards Rule.** Entries sit on hairline rules on plain ground. They never get a card fill, a border box, or a shadow.

## Shapes

Gently squared corners (6px) on every control, filter chip, answer chip, note, tab top and the segmented control. Pills (999px) only for the tier chips, tab counts, the shortlist count and the score rule track. Focus outlines take a 2px corner. Disclosure chevrons are drawn from two 2px borders rotated, not glyphs.

## Components

### Buttons
Plain and firm.
- **Shape:** gently squared (6px), 44px minimum height, 16px side padding.
- **Primary:** accent fill with on-accent text, full width of its column, 1rem label. Used for Update matches. Hover brightens slightly (brightness 1.08).
- **Secondary:** ground fill, ink text, 1px control-edge border. Hover takes the paper fill and an ink border. Press nudges down 1px.
- **Quiet:** the shortlist mark is a borderless muted text button with a bookmark icon; it turns accent when on.

### Chips
- **Tier chips:** Strong is a strong-tint fill; Possible is an accent 1px inset outline on ground; Long shot is a grey tint. 0.8125rem, 700, pill.
- **Tab count:** the strong count in figures as the tab's main number, then "+N" possible in muted figures (on-cloth-muted on the selected tab). Screen readers hear "Foundations, 6 strong, 158 more worth a look".

### Inputs / Fields
- **Style:** ground fill, 1px control-edge border, 6px corners, 44px minimum height, 1rem text.
- **Focus:** the border turns accent and the 2px accent ring sits flush (offset 0).
- **Segmented control:** three equal cells in one 6px frame divided by edge lines; the checked cell fills accent.
- **Checks:** native boxes tinted accent, each row 44px tall.
- **Confirm guard:** a 1px caution outline box with two buttons, used before replacing typed text.

### Navigation
- **Index tabs:** paper tabs with 6px top corners sitting on a 2px cloth rule; hover takes the strong tint; selected fills cloth with on-cloth text at once, and a 3px band-accent underline slides to it (the fill no longer slides, so the white label never sits on paper mid-move). Arrow keys, Home and End move between them.
- **Band:** cloth fill, wordmark left, shortlist count right, focus ring switches to on-cloth inside the band.

### Answer band
The count of strong matches in the serif at answer-count size, then "strong matches" in the serif, then a muted line saying for whom ("for the youth reading program sample in Florida", "for your profile in Ohio"). Under it, one chip per source, in tab order: a 44px button with the source's name, its strong count in band teal figures, a middle dot and its "more worth a look" count, and a chevron; it opens that tab and moves focus to it. The count line is the answer's live region (a separate hidden live region in `index.html` says each billing message once); its digits count up for the eye while a screen reader hears the final number once. While ranking it reads "Reading 5,197 Florida foundations' tax returns against your mission." The first model download shows a determinate progress bar drawn like the score rule: "Getting the matching model ready: 41 of 67 MB. This happens only the first time." The last sentence is left out when the model is already in the browser's cache. When the model could not load and the matches are by key words only, the answer line gives that reason in place of the count, marked with the caution rule, with the "Strong matches need the full match" button under it, filled in band teal like "Find grants", 12px from the lines above and below; the Update line then reads "Updated. Matched by key words only.", never a count of 0.

### First-run prompt
With a blank profile the band asks "Which grants fit your work?": one large textarea labelled "What does your organization do, and where?", a State select, a "Find grants" button in band teal, under it "The first search downloads about 67 MB, once." until the model is in this browser, "Or try an example:" with a chip per example that applies it at once, and "Nothing you type is saved on our server." with a "Use the full profile form" button. Below the band, "How matching works" in three numbered ruled rows.

### Ledger margin (signature)
Every entry has a fixed 4.5rem left margin holding its score as a 2rem IBM Plex Mono figure (muted for long shots) beside the 0 to 100 rule set upright: a 4px by 3.75rem pill track on the hairline color, filled from the bottom in accent to the score's percent (muted for long shots), with thin ink marks at 35 and 60 that stand proud of the track. Down the list the margin reads like page numbers in a printed directory, and the ranking can be scanned there alone. The margin is hidden from screen readers; the tier line carries "score 76 of 100". The scale never rescales per list. At 560px and below the margin is 3rem with the figure above a 2.75rem level rule. Under each tally a printed key repeats the empty rule with its marks named "60 strong" and "35 possible" and the sentence "How to read the score: the figure in each entry's margin is its score out of 100, with the rule beside it. Strong is 60 or more; possible is 35 to 59."

### Entry facts
The deadline sits right-aligned on the tier line as a countdown in figures: "Closes Jan 3 · 34 days" ("Est. Jan 3 · 34 days" for a forecast). Within 14 days it reads "12 days left" in ink 650 with the amber clock icon. Never red. With no date, the entry's own words take the place ("Typical $152k", "Ongoing", "No close date") in muted figures; when a foundation has a website deadline, its typical grant moves to the figures line. Under the facts, the figures line: a foundation's grants per year as a 64 by 20 bar chart (up to six years, thin accent bars, hidden from screen readers) beside its latest year in words ("204 grants in 2024"). The catalog number leads the run-in facts in ink 600; the rest of the facts are muted, separated by a middle dot. The last fact is "Last checked" and the date the source was read; on a foundation it reads "IRS data last checked", so it isn't taken for a look at its website. When the weekly check found the link dead, "Link didn't open when last checked" is the first caution line, with the amber triangle.

### Why it fits and Check first
Two labelled groups side by side where there is room (each at least 15rem) and stacked on phones: a muted small-caps label, then one line per reason, accent checks for "Why it fits" and amber triangles for "Check first". Each group shows three lines; with five or more, "and N more" opens the rest in place.

### Reasons list
Each reason is one line with an 18px stroke icon: an accent check for fits, an amber triangle for cautions, a muted info or clock icon for other notes. Screen readers hear "Fits", "Caution", "Also" or "Status" before each.

### Can we apply?
Under the reasons, one wrapping line: "Can we apply?" in ink 650, then each check as a 16px icon and a few words (an accent check when it's fine, an amber triangle when it needs a look or stops you; one that stops you is set in 650). No fills, no pills. The details open with the same checks as full sentences. Screen readers hear "Fine", "Check" or "Stops you" before each, and the heading carries the count. A caution or status line the checks repeat stays off the card. A match is never left to be assumed: "No match required" only when the source says none is needed, otherwise "Match not stated" with the amber triangle.

### Recurring local government programs
A tab after the open-call tabs and before Shortlist, with the same tab chip (strong then +possible, its own count, never added to the headline). The panel opens with a note, a status line, ruled entries for the counted governments, then a plain "Elsewhere in your state" h3 over the uncounted ones (a closed disclosure with the number in its summary when none is counted, so the page isn't the whole state), in the same ruled form, like "Local funders to ask": the government's name in the serif (an h3), one muted line (kind and state, county, FY 2026 CDBG), the 15% public services estimate, then the recurring label in a paragraph set off by a 3px rule on its left. No deadline, countdown, score number or "open" chip.

### Local funders to ask
A folded section below the tab panels and above "Getting ready to apply", built the same way (a 2px cloth rule, a chevron, an h2 in the summary). It sits outside every tab because these are governments to ask, not grants. It opens with a note that begins "These are funders to ask, not open grant calls" in 700, then a status line saying how many are listed and how many match the profile's cities or counties, then a secondary button that shows the whole state or goes back. Entries are ruled, never cards: the government's name in the serif (an h3), one muted line (kind of government, county, the HUD amounts with their fiscal year), and a "Website" link only where there is one, else "No website listed." No score rule, tier chip, deadline, "Open to nonprofits", shortlist button or export. Past ten entries a skip link jumps to the sources line. Screen readers hear "Website for {name} (opens in a new tab)". The list is by name, not ranked.

### Notes
Paper fill, 6px corners, 12px by 16px padding, max 66ch. A warning note adds a 1px caution inset outline.

### Filter bar and chips
Sits under each tally (and the county map), above "More filters and how the score works", on a top rule. "Search these results" first (its words carry across tabs and must all appear somewhere in an entry, details included). Then one wrapping row of filter chips that apply at once, each a 44px `<button aria-pressed>` with its count in muted figures (no count when it equals the whole list, since that chip would leave everything in): for foundations "Open, per its website", "Gave in {county}" (once a county is picked), "In your cities", "Gave every year", "New grantees welcome", "Just started in your cities", "Says how to apply", "Takes requests", "No 501(c)(3) proof" (when the profile's 501(c)(3) status isn't Yes) and "Company foundations", each shown only when some match has it; after a return visit, "New since your last visit on {date}" on every source. Choices with several values are chips that open a small panel with a select or date: Place (state and county), Award size or Typical grant, Closes by, Where it gives, Agency; the chip shows the value once set. A pressed chip has an accent outline, an accent tick, the pressed tint and 650 weight, never colour alone. Escape or a click outside closes a panel. Filters narrow what is shown and never change a score. Under the chips a muted line reads "Showing all 164 strong and possible foundations", or with filters on "Showing 14 of 164 ..." with an accent "Clear filters" text button; the number counts to its new value in 200ms and a screen reader hears the finished sentence once.

### County map
On the Foundations tab, between the tally and the filters: "Where these funders gave in {State}", the state's counties drawn from a static outline (`countymap-ST.json`, built in Python from the Census cartographic boundary file), shaded in four steps of the accent by how many of the listed strong and possible foundations have an address, a listed grant or a funded place there (the same test as the "Gave in" chip, so a county's number is that chip's count). None on record is a hairline hatch, so shading never relies on colour alone. The profile's own counties get a 2px ink outline; a picked county a 3.5px one. A county is a button: picking it picks that county and turns on "Gave in {county}"; picking it again clears both. The map is one tab stop; an arrow key moves to the nearest county in that direction (by the counties' middles), Home and End to the first and last by name, with a visible ink ring; Enter or Space picks. **Target size exception:** a county is as big as the state's shape makes it (14 to 55px at 320 wide; Baker County, Florida, is 15 by 19), so the map counts on WCAG 2.5.8's equivalent-control exception: "Show as a list" gives every county with a count as a 44px "Show only these" button, and the Place chip's County select does the same. A text line under the map names the county under the pointer or focus ("Hillsborough: 9 funders gave here."), never a hover-only tooltip. "Show as a list" swaps the map for a table of counties with counts and a "Show only these" button each. At 860px and below the map stacks above its key.

### Funders to approach
Below the foundation matches, under a 2px cloth rule, "Funders to approach" in the serif. Ruled rows, never cards: the name in the serif, the prospect label and typical grant on the tier line, then a figures line (grants per year as the small chart with the latest year in words, "{N} grants in {ST}", "Gave in your places since {year}"), then Giving history, Why it fits and Check first, and How to approach. It keeps the note that these are for a letter of inquiry or an introduction, not an application deadline.

**Sort.** A "Sort funders by" select above the rows (44px, native, so every key and a screen reader work): "Best fit" (the default, the order the section has always had) or "Gave near you". "Gave near you" ranks by how many of the funder's listed grants went to the profile's county, then to its state, then the fit order for ties. A quiet line under the select says so and says it is approximate. It reorders; it never changes a score, a label or which funders are listed.

**Free accounts.** The same section, built from only what the search function sends: the intro and count, one plain sentence saying what Free and Pro each show, a primary Pro button with "Compare plans", then the one sample (a bold line "Your free sample, in full. It doesn't use a full grant." over the full card) or a note saying why there is none, then every other funder as a short ruled row: name, prospect label, kind and place, "Can we apply?", its filings link and the correction link. Rows show ten at a time; "Show 10 more" moves focus to the first new name. No blur, overlay or placeholder.

**Grantee names left out.** On a visitor's or free account's foundation match card whose funder is also one to approach, "Largest grants" keeps place, amount and purpose, drops the name (no empty bold, no placeholder) and says why in one quiet line above the list (`NAMES_WITHHELD`). The copied and downloaded summary says the same.

**Correction link.** "Is this your organization? Ask for a correction or removal", an ordinary accent link at 0.875rem with a 44px target, last on every foundation, community foundation, regional funder, United Way and facts-only card, under each grantee on a peer list, and on a prospect card above its peers. Screen readers hear the organization's name after it. It opens `#/correct`, a form page like the posting rules, pre-filled; "Back to Grant Matcher" returns focus to that link.

**"Hide ones we can't apply for".** Paid results only: a filter chip on every source's list, and a checkbox on the Pro Funders to approach list with a spoken count of what it hid. It takes out only what a "Can we apply?" check says stops you.

**Funder county map.** Each row, and each foundation match's details ("How to apply and past grants"), has a "Where its listed grants went" disclosure (44px summary). Opened, it gives a sentence ("Its listed grants in Florida went to Hillsborough County (38), Orange County (1). Approximate: ...") and the same county map as the Foundations tab, drawn from the same outline and city-to-county table, built only once opened. A grant record names a city, not a county, so each city is matched to its county (a city on a county line counts in both) and every number is called approximate in the sentence, the map's text line and the list's column. The map keeps the county map's pattern: one tab stop, spatial arrow keys, Home and End, a visible ring, a text line under it, and "Show as a list" with the same counts. Enter or Space only marks a county (there is no filter to turn on), so its count reads in the text line. The profile's counties are outlined. The **target size exception** above applies to this map too, and the list version is its equivalent control. When none of its listed grants went to the state, or no city matched a county, a plain sentence says so and no map is drawn.

### Loading
While a list loads, its tab shows the words of what is happening ("Opening the Florida foundation file.") over three ruled skeleton rows in the entry's shape (the ledger margin, a title line and reason lines) in the hairline color, pulsing slowly in opacity over 1.6s; still under reduced motion. "Local funders to ask" and "Getting ready to apply" wait until the lists are ready, so the first screen doesn't jump. The band holds the answer's final height while it reads (the count line, the sample line and the source chips are laid out unseen), and so does the sample note. A failed search is asked once more; if it fails again the message becomes the answer and a ruled note with a "Try again" button takes the place of the loading rows.

### No strong matches
A tab with possible matches but no strong ones opens with "No strong matches yet. These 3 came closest, and here's what held each back.": the three closest by name and score, each with its first "Check first" line (or caution) after the amber triangle. Then a line on what to try, with up to three chips that add a focus area of the profile's type of organization to the draft profile ("Add tutoring and academic support"); Update matches applies them.

### Lock
What a preview holds back is a ruled row under a 2px cloth rule, never a box or placeholder bars: "3 strong foundations, 184 more worth a look. This list shows 10." (the Strong count first, never "fit" for the rest), then "A free account shows the 10 best matches in each list, plus community foundation cycles and your county's programs. No password: we email you a code." and the actions. A visitor's row adds one line with Pro's price (built from `PRICES`) and a "Compare plans" link beside the two account buttons. All of these sentences live in `web/src/plancopy.ts`.

### Meter (built, switched off)
For a free account while the server meters: one line of text over the list ("3 of 5 full grants left this month. More on January 1."), announced through the page's one live region only when the number changes, with no bar. A closed card is an ordinary entry without "Why it fits" and how to apply, plus a 44px secondary button ("Show full grant (uses 1 of 5)"; the last one reads "Uses your last full grant this month", and a card that costs nothing says "not counted" and why); only that button uses a full grant, and focus then goes to the card's title. When none are left, the lock's ruled section follows the list with the date more arrive and "Compare plans", and only cards that cost nothing keep a button. No blur, overlay or modal.

### Meter notice (built, switched off)
Before the meter starts, a signed-in free account sees an ordinary note above the results (paper fill, no overlay): an h2 naming the start day, the limit, a short list of what stays free, the "Compare plans" link and a 44px "Hide this notice" button. Hiding it moves focus to the results and is remembered on the account until the start day changes. While the notice is switched on, the Plans view carries one plain paragraph with the day and the limit above its table, for the same accounts, hidden notice or not.

### Sources table
"What the data covers" in the footer opens with a table: Source, What it is, Refreshes, Last refreshed (Grants.gov API, IRS e-file returns, state catalogs and lists, pages read by hand, HUD and the Census Bureau), then a State select that shows where that state's own list comes from, then the state-by-state foundation counts. The Grants.gov notice stays verbatim in the band and the footer. The footer ends with who runs the site on one line, "Grant Matcher by Solutions by Rich LLC" and the contact email, the same line the emails end with.

### Payment step
Pressing Upgrade, a plan on the Plans view or a `?upgrade=` link opens a note at the top of the results, never a redirect: "Next: pay on Stripe's secure page." (an h2 that takes focus), "You'll come back here after.", then the plan, price, billing period, "Renews automatically until you cancel." and "Cancel any time in Manage plan." as a short list, a 44px "Go to payment" button and a "Not now" text button that returns focus to what opened the step. A busy button uses `aria-disabled` and `aria-busy`, never `disabled`, so focus never falls to the page. After a payment, a cancel or a late plan, focus goes to the "Your plan" heading and the message sits under it ("Payment cancelled. Nothing was charged. Your free account still works.").

### Account panel
Signed in, the band's one Account button (the Sign in button's bordered style, with the person icon) opens a modal dialog in the Sign in dialog's frame, 32rem wide: an h2 "Account" with a Close text button, "Signed in as" and the email, then "Your plan", a 44px Manage plan or Upgrade button, "On any device", the Email box, "Delete my account" and Sign out, each part an ordinary note in one column. Focus moves in on open; Escape or Close shuts it and returns focus to the button. Delete opens a confirm guard (caution outline) with the question, what is deleted and "This can't be undone"; focus goes to "Keep my account", and only "Delete my account for good" deletes. Inside ETO's page the panel holds only the email and Sign out.

### Plans view
`#/plans` is a page like the posting rules. A real table with a caption, column headers and a row header for each plan, "Yes" or "Not included" in words, yearly rows before monthly ones, and the renewal and cancel sentences on every paid row. Below 48rem each plan stacks into its own block with each cell labelled; the headers stay in the accessibility tree. Founding codes show only while the flag in `plancopy.ts` is on.

### No matching model
With no model loaded the page says "Matched by key words only." in a note with a 44px button: "Strong matches need the full match (67 MB, once)". The button loads the model for the profile on screen; a failure is announced once.

## Motion

Motion is optional and quiet: one family of short ease-out moves (cubic-bezier(.2, .7, .2, 1)), transform and opacity only, nothing that bounces, loops for attention or follows the scroll. The page is complete and still without it; a `motion` class on the root is added only when the visitor hasn't asked for reduced motion, and every rule below hangs off it.

- **Ledger fill:** an entry's rule fills from 0 to its score in 320ms the first time the entry scrolls into view.
- **Counts:** the answer's count (320ms) and "Showing N of M" (200ms) count to their new value.
- **List moves:** when a sort or filter changes the list, entries slide to their new places in 180ms (FLIP, transform only) and new ones fade in.
- **Tabs:** the underline slides to the new tab in 240ms; the cloth fill changes at once.
- **Details:** disclosures open with a height transition (220ms) where the browser can size to auto, and at once elsewhere.
- **Loading rows:** a 1.6s opacity pulse.
- **Buttons and chips:** a 150ms colour change on hover and a 1px press.

**The Rest Rule.** With `prefers-reduced-motion: reduce` everything is drawn in its final state at once: no fill, no counting, no sliding, no pulse. No parallax, scroll-jacking, confetti or decorative loops in any mode.

### New tag
A small word, "New", in the accent with a 1px accent border and the standard radius, beside the score rule. Screen readers hear "New since your last visit". Never colour alone.

## Do's and Don'ts

### Do:
- **Do** keep every target at least 44px tall, including entry name links and summary rows.
- **Do** show the 2px accent focus ring with a 2px offset on every focusable element (on-cloth inside the band).
- **Do** hold AA contrast in light and dark; the built system measures its lowest text contrast at 5.57:1 in light (accent links on paper) and 6.95:1 in dark (band teal on cloth).
- **Do** put the ledger margin on every ranked entry, on the one fixed 0 to 100 scale with marks at 35 and 60, and print its key under each tally.
- **Do** right-align deadlines as a countdown in figures, amber clock within 14 days, and keep award sizes muted.
- **Do** set funder and entry names and the answer count in Source Serif 4, figures in IBM Plex Mono 500, and everything else in Atkinson Hyperlegible Next.
- **Do** give every filter chip its count and apply it at once; give the county map its list version.
- **Do** keep the profile column sticky and self-scrolling with Update matches pinned at its foot.
- **Do** switch the tabs to a 2x2 grid with short labels at 560px and below, and test every surface at 320px.
- **Do** write in plain words and sentence case, with verb buttons and no em dashes.

### Don't:
- **Don't** add a second accent hue, or use amber or red for anything but cautions and errors.
- **Don't** put entries in cards, fills, borders or shadows; they live on rules.
- **Don't** use the serif for labels or buttons, or the mono for anything but figures.
- **Don't** rescale the ledger rule per list or drop the 35 and 60 marks.
- **Don't** add motion that isn't in the Motion section, or any that runs under reduced motion.
- **Don't** put a side stripe on a note, or placeholder bars anywhere.
- **Don't** use cream or warm paper grounds, gradients, or decorative imagery.
- **Don't** use navy as a button fill; it is the band and the selected tab only.
