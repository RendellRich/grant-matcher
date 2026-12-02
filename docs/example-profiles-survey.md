# Example profiles: what the data holds and what each example returns

Written 2026-12-02 for the "Start from an example" menu (branch `claude/example-profiles-20261202`). The menu went from 3 examples to 32. This note says what was counted, how a category earned an example, and which ones were merged or skipped.

## What was counted

Everything here comes from the repository snapshot in `data/`, exported the way CI does it (`python -m grantmatch.export_web web/test-data --local`), so a reader can repeat it. Only free public data is involved.

| Source | Listings counted |
| --- | --- |
| Federal (Grants.gov, `data/opportunities.json.gz`) | 1,361 after the export's dedup; 1,041 are posted or forecasted with a close date of 2026-12-02 or later |
| Florida programs (state catalog plus the hand-kept county, city, United Way and community foundation calls in `data/local-FL.json`) | 1,335 |
| Other states' programs (the state catalog files and `data/local-*.json`, 335 hand-kept calls in all) | 520, in 47 states |
| Florida foundations (`data/foundations/FL.json.gz` and `data/community/FL.json.gz`) | 5,197 (4,584 private, 271 community, 221 public, 121 United Way or federated) |
| Local funder directory (`data/funders.json.gz`, `funders-XX.json`) | 1,264 in 52 places; shown beside results, never scored, so not used here |

Foundation files for the other 49 states are not in `data/` (the monthly job keeps them in the `data-latest` release), so the scorer runs below use Florida. An older local export in `web/public/data` (2026-11-18) holds 60 foundation files, 103,727 records and 30,944 distinct EINs; it was not scored because it is stale and partial. All 32 examples use Florida for that reason, as the first three always did.

## How the counts were made

1. **Listings by cause (Table 1).** Keyword counts, not scores. For each cause I took the app's own key word groups (`web/src/terms.json` focus areas and populations, the words that tick a box on the form) and counted the listings whose text names any of them, with the scorer's own word matcher (`grantmatch/match.py`, words match at the start of a word). Federal text is title and description only; its eligibility text was left out because it names tribes, churches and schools in nearly every notice. Two causes the app has no group for, tribal and technology, use words I added (marked "ad hoc"). These are rough: one listing can count under several causes, and a word is not a topic. They show where the data is thick or thin; they did not decide anything alone.
2. **What each candidate example returns (Table 2).** The deciding measure. Each candidate profile (made-up mission, key words, funding areas, Florida) was embedded with the same model the browser uses and ranked with the real TypeScript scorer (`rankAll` in `web/src/rank.ts`) on the exported data, with the page's usual starting answers and the date 2026-12-02. "Strong" is 60 and up, "Possible" 35 to 59, as the page counts them. "Names its words" counts the matches whose reason line says they mention the profile's key words or related ones, which separates a match on topic from a broad funder that scored well on size and place alone. The scorer was not changed.

The federal column is why Table 2 reads the way it does: no example got a Strong federal match on this snapshot (federal notices for small groups sit in Possible or lower), so Strong matches come from Florida programs and foundations. Federal still adds Possible matches for several causes (mental health, addiction, seniors, sports, environment).

## The bar for "a meaningful number of real listings"

An example is added when, on the real scorer and this data, its profile returns:

- at least **3 Strong matches that name its words**, and
- at least **40 Strong or Possible matches that name its words**.

Why these numbers: a free visitor sees the 3 best matches and a free account the 10 best in each list, so 3 Strong on-topic matches is the least that makes the first screen honest; 40 on-topic Strong or Possible matches is a few screens of reading, enough to show what the page does with a profile. Every example in the menu cleared it, and one category did not (see Skipped). The test (`web/test/examples.test.ts`) uses a looser floor so a data refresh does not break the build: **at least 2 Strong and at least 40 Strong or Possible matches for every example**, against the measured lowest of 4 and 128.

## Table 1: listings by cause (keyword counts, 2026-12-02)

Counts of listings that name the cause's words. Federal is the 1,041 live listings; the others are all listings in the file. "Words" says where the word list came from.

| Cause | Federal | Florida programs | Other states' programs | Florida foundations | Words |
| --- | ---: | ---: | ---: | ---: | --- |
| Youth development and after school | 72 | 32 | 11 | 320 | app: youth_mentoring + after_school |
| Education and literacy | 16 | 39 | 11 | 211 | app: literacy, tutoring, early_childhood |
| Disability and special needs | 46 | 115 | 10 | 239 | app: special_ed, disability_services, adhd_autism, dyslexia, speech |
| Health and mental health | 575 | 224 | 71 | 739 | app: health, social_emotional |
| Addiction and recovery | 61 | 83 | 20 | 116 | app: recovery |
| Food security | 13 | 30 | 3 | 331 | app: food |
| Housing and homelessness | 13 | 119 | 44 | 474 | app: housing |
| Arts and culture | 10 | 26 | 68 | 527 | app: arts |
| Environment | 169 | 206 | 179 | 372 | app: environment |
| Animals | 9 | 10 | 3 | 130 | app: animals |
| Seniors | 38 | 26 | 11 | 197 | app: seniors |
| Veterans | 7 | 79 | 4 | 201 | app: veterans |
| Workforce | 82 | 89 | 21 | 175 | app: workforce |
| Small business and economic development | 40 | 27 | 44 | 109 | app: community_dev |
| Legal aid, justice and public safety | 7 | 87 | 9 | 82 | app: legal_justice + 3 added words |
| Domestic violence and abuse | 19 | 46 | 7 | 104 | app: violence |
| Faith-based | 3 | 3 | 0 | 271 | app: faith |
| Rural | 26 | 19 | 24 | 36 | app: populations.rural |
| Tribal and Native American | 78 | 0 | 26 | 32 | ad hoc words (no app group) |
| Immigrant and refugee services | 2 | 0 | 0 | 90 | app: immigrants |
| Women and girls | 27 | 32 | 8 | 309 | app: populations.girls + "women" |
| STEM | 129 | 25 | 9 | 125 | app: stem |
| Sports and recreation | 17 | 32 | 59 | 220 | app: sports |
| Libraries | 15 | 4 | 2 | 97 | app: history_culture word "library" (split out) |
| Historic preservation and museums | 26 | 23 | 28 | 212 | app: history_culture words minus library |
| Disaster relief | 32 | 82 | 37 | 224 | app: disaster |
| Technology and capacity building | 164 | 49 | 34 | 158 | ad hoc words (no app group) |
| Civic engagement | 4 | 2 | 4 | 52 | app: civic |
| Early childhood | 8 | 25 | 5 | 77 | app: early_childhood |
| Family support | 12 | 45 | 0 | 65 | app: family |
Applicant types, from the same data: 611 of the 1,041 live federal listings are open to nonprofits without 501(c)(3) status and 653 to nonprofits with it (a listing can be open to both); 551 name school districts, 618 cities or townships, 620 counties and 629 state governments (most notices tick nearly every type, so these say little). None of the 1,041 federal or 1,335 Florida program listings mentions a fiscal sponsor or fiscal agent in its text; 4 Florida foundations do, in how to apply.

## Table 2: what each example returns (Florida, real scorer)

Strong and Strong-or-Possible are totals across federal, Florida programs and foundations. "By list" is Strong+Possible for federal / Florida programs / foundations (a foundation that publishes how to apply is counted once, in the foundations list).

| Group | Example | Strong | Strong naming its words | Strong or Possible | Strong or Possible naming its words | By list (S+P) |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| Children, youth and schools | Youth reading program (`literacy`) | 7 | 6 | 208 | 132 | 0+2 / 0+47 / 7+152 |
| Children, youth and schools | Youth mentoring (`mentoring`) | 18 | 15 | 263 | 78 | 0+1 / 0+36 / 18+208 |
| Children, youth and schools | STEM and robotics clubs (`stem`) | 23 | 16 | 232 | 99 | 0+3 / 0+21 / 23+185 |
| Children, youth and schools | Girls and young women (`girls`) | 13 | 13 | 230 | 121 | 0+0 / 0+29 / 13+188 |
| Health and wellbeing | Free community health clinic (`clinic`) | 8 | 6 | 215 | 100 | 0+19 / 1+16 / 7+172 |
| Health and wellbeing | Mental health counseling (`mental`) | 19 | 16 | 255 | 135 | 0+30 / 0+17 / 19+189 |
| Health and wellbeing | Addiction recovery support (`recovery`) | 18 | 13 | 305 | 123 | 0+42 / 2+26 / 16+219 |
| Health and wellbeing | Disability and special needs (`disability`) | 13 | 5 | 254 | 50 | 0+6 / 0+44 / 13+191 |
| Basic needs and housing | Community food pantry (`food`) | 35 | 27 | 273 | 153 | 0+2 / 0+17 / 35+219 |
| Basic needs and housing | Homeless shelter and housing (`housing`) | 13 | 12 | 280 | 137 | 0+7 / 0+26 / 13+234 |
| Basic needs and housing | Senior services (`seniors`) | 14 | 10 | 261 | 89 | 0+28 / 0+32 / 14+187 |
| Basic needs and housing | Veteran support (`veterans`) | 15 | 13 | 247 | 97 | 0+7 / 0+24 / 15+201 |
| Basic needs and housing | Disaster relief and recovery (`disaster`) | 34 | 17 | 310 | 82 | 0+7 / 1+19 / 33+250 |
| Basic needs and housing | Immigrants and refugees (`immigrants`) | 8 | 6 | 223 | 117 | 0+9 / 0+30 / 8+176 |
| Safety and justice | Domestic violence survivors (`dv`) | 22 | 15 | 290 | 157 | 0+23 / 0+21 / 22+224 |
| Safety and justice | Legal aid and reentry (`legal`) | 12 | 5 | 207 | 42 | 0+11 / 1+29 / 11+155 |
| Safety and justice | Neighborhood safety (`safety`) | 17 | 10 | 253 | 104 | 0+1 / 1+26 / 16+209 |
| Community and economy | Job training (`workforce`) | 10 | 8 | 216 | 90 | 0+6 / 0+32 / 10+168 |
| Community and economy | Rural community development (`rural`) | 28 | 11 | 258 | 76 | 0+1 / 0+18 / 28+211 |
| Community and economy | Native American community (`tribal`) | 8 | 5 | 219 | 112 | 0+3 / 0+24 / 8+184 |
| Community and economy | Civic engagement (`civic`) | 13 | 7 | 216 | 62 | 0+3 / 1+25 / 12+175 |
| Community and economy | Digital skills and access (`tech`) | 5 | 4 | 138 | 54 | 0+1 / 0+16 / 5+116 |
| Arts, culture and recreation | Youth arts program (`arts`) | 16 | 13 | 177 | 111 | 0+3 / 3+19 / 13+139 |
| Arts, culture and recreation | Library programs (`library`) | 7 | 4 | 184 | 92 | 0+2 / 0+17 / 7+158 |
| Arts, culture and recreation | Historic preservation (`historic`) | 9 | 8 | 163 | 58 | 0+1 / 0+22 / 9+131 |
| Arts, culture and recreation | Youth sports and recreation (`sports`) | 22 | 11 | 232 | 103 | 0+18 / 0+11 / 22+181 |
| Environment and animals | Land and water conservation (`environment`) | 27 | 18 | 291 | 118 | 0+19 / 0+46 / 27+199 |
| Environment and animals | Animal shelter and rescue (`animals`) | 28 | 15 | 243 | 56 | 0+5 / 0+14 / 28+196 |
| Who you are | School parent-teacher group (`pta`) | 11 | 6 | 222 | 87 | 0+0 / 0+15 / 11+196 |
| Who you are | Church community outreach (`church`) | 18 | 14 | 293 | 132 | 0+3 / 0+19 / 18+253 |
| Who you are | Brand-new nonprofit (`newnp`) | 4 | 4 | 155 | 91 | 0+1 / 0+28 / 4+122 |
| Who you are | Fiscal sponsor project (`sponsored`) | 7 | 7 | 128 | 87 | 0+0 / 4+21 / 3+100 |
Lowest and highest: Strong 4 to 35; Strong or Possible 128 to 310; Strong naming its words 4 to 27. The two "who you are" examples that set eligibility answers (a pending 501(c)(3) with a 2026 founding year; no 501(c)(3) with a fiscal sponsor) return the fewest Strong matches, which is the scorer being honest: many funders ask for a 501(c)(3) letter or years of filings. They still clear the bar.

## Merged, replaced and skipped

Merged or replaced during drafting (numbers on the same snapshot):

| Candidate | Strong | Strong naming its words | Strong or Possible | Strong or Possible naming its words | What happened |
| --- | ---: | ---: | ---: | ---: | --- |
| Early learning and school readiness | 10 | 5 | 191 | 91 | merged into Youth reading program (same funders: school readiness, tutoring, reading) |
| Autism and special needs family support | 13 | 7 | 271 | 64 | merged into Disability and special needs (the app has one group for both) |
| Museum and cultural center | 11 | 11 | 148 | 95 | merged into Historic preservation (same listings) |
| Church community outreach, first wording | 6 | 6 | 205 | 82 | replaced by the second wording kept as `church` |
| Small business and entrepreneurs (best of 3 wordings) | 4 | 3 | 172 | 19 | skipped: below the bar |
**Skipped, below the bar:**

- **Small business and economic development.** Three wordings; the best had 4 Strong (3 naming the words) and only 19 Strong or Possible matches that name the words, against 40 needed. A read of a sample of the listings that name small business or economic development shows mostly programs for companies, universities or governments (federal: research and embassy program statements; Florida: tax incentives, transport and city block grants), and few foundations name it (109 of 5,197). Workforce and Rural community development cover the nonprofit side of this (job training, main street and broadband work). Worth revisiting if a source for nonprofit economic development funders is added.

**Skipped, not something the scorer can model:**

- **Municipalities (cities, counties, public schools as applicants).** The profile asks "do you have 501(c)(3) status", with yes, pending and no. There is no government applicant answer, so a city filling the form would be scored as a nonprofit without status and shown "Requires 501(c)(3)" cautions on most results. An example built on that would teach the wrong thing. Adding a government applicant answer is a scoring change, which this work did not make.
- **Public schools.** Same reason. The "School parent-teacher group" example covers the nonprofit side (parent-teacher associations and school foundations); a school itself is a government applicant.

**Kept apart or together on purpose:**

- Rural is a population in the app, not a cause, and has its own example because it cleared the bar and federal and state programs name it. Libraries and Historic preservation each have one although the app has a single "History, museums and libraries" group, because their listings differ (library programs against restoration and heritage grants).
- Technology and capacity building: one example, built around digital skills and equipment. Capacity building is a kind of support (a box under "What you are asking for"), not a cause, so an example's words cannot ask for it; the form's own support type boxes do.
- Women and girls: two examples, because the listings differ a lot. "Girls and young women" is youth leadership and career programs; "Domestic violence survivors" (under Safety and justice) is shelter and victim services.

## The menu

A native `select` with an `optgroup` per group, in this order, with "Start blank" last and outside the groups. The default stays Youth reading program (`literacy`); the keys `literacy`, `food` and `arts` are unchanged. Before a profile is started, the page shows buttons for those three and a "More examples (29)" button that opens the full form, where the menu is.

1. Children, youth and schools: Youth reading program, Youth mentoring, STEM and robotics clubs, Girls and young women
2. Health and wellbeing: Free community health clinic, Mental health counseling, Addiction recovery support, Disability and special needs
3. Basic needs and housing: Community food pantry, Homeless shelter and housing, Senior services, Veteran support, Disaster relief and recovery, Immigrants and refugees
4. Safety and justice: Domestic violence survivors, Legal aid and reentry, Neighborhood safety
5. Community and economy: Job training, Rural community development, Native American community, Civic engagement, Digital skills and access
6. Arts, culture and recreation: Youth arts program, Library programs, Historic preservation, Youth sports and recreation
7. Environment and animals: Land and water conservation, Animal shelter and rescue
8. Who you are: School parent-teacher group, Church community outreach, Brand-new nonprofit, Fiscal sponsor project

## Things to know

- Counts move with each data refresh (the federal list changes twice a day). The numbers above are one day's; the test floors are set well under them.
- A few broad-purpose funders rank near the top for many unrelated profiles (the foundation score rewards size and place as well as words). That is the scorer's behavior and was left alone.
- The "Brand-new nonprofit" and "Fiscal sponsor project" examples set the profile's eligibility answers (501(c)(3) status, fiscal sponsor, founding year, budget size), not only the mission, so the page shows the cautions a new group would see. Choosing any other example puts those answers back to the usual ones.
