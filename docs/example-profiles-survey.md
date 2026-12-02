# Example profiles: what the data holds and what each example returns

Written 2026-12-02 for the "Start from an example" menu (branch `claude/example-profiles-20261202`), and revised the same day after review. The menu went from 3 examples to 28. This note says what was counted, how a category earned an example, and which ones were merged, reworded or dropped.

## What was counted

Everything here comes from the repository snapshot in `data/`, exported the way CI does it (`python -m grantmatch.export_web web/test-data --local`), so a reader can repeat it. Only free public data is involved.

| Source | Listings counted |
| --- | --- |
| Federal (Grants.gov, `data/opportunities.json.gz`) | 1,361 after the export's dedup; 1,041 are posted or forecasted with a close date of 2026-12-02 or later |
| Florida programs (state catalog plus the hand-kept county, city, United Way and community foundation calls in `data/local-FL.json`) | 1,335 |
| Other states' programs (the state catalog files and `data/local-*.json`, 335 hand-kept calls in all) | 520, in 47 states |
| Florida foundations (`data/foundations/FL.json.gz` and `data/community/FL.json.gz`) | 5,197 (4,584 private, 271 community, 221 public, 121 United Way or federated) |
| Local funder directory (`data/funders.json.gz`, `funders-XX.json`) | 1,264 in 52 places; shown beside results, never scored, so not used here |

Foundation files for the other 49 states are not in `data/` (the monthly job keeps them in the `data-latest` release), so the scorer runs below use Florida. An older local export in `web/public/data` (2026-11-18) holds 60 foundation files, 103,727 records and 30,944 distinct EINs; it was not scored because it is stale and partial. All 28 examples use Florida for that reason, as the first three always did.

## How the counts were made

1. **Listings by cause (Table 1).** Keyword counts, not scores. For each cause I took the app's own key word groups (`web/src/terms.json` focus areas and populations, the words that tick a box on the form) and counted the listings whose text names any of them, with the scorer's own word matcher (`grantmatch/match.py`, words match at the start of a word). Federal text is title and description only; its eligibility text was left out because it names tribes, churches and schools in nearly every notice. Two causes the app has no group for, tribal and technology, use words I added (marked "ad hoc"). These are rough: one listing can count under several causes, and a word is not a topic. They show where the data is thick or thin; they did not decide anything alone.
2. **What each candidate example returns (Table 2).** The deciding measure. Each candidate profile (made-up mission, key words, funding areas, Florida) was embedded with the same model the browser uses and ranked with the real TypeScript scorer (`rankAll` in `web/src/rank.ts`) on the exported data, with the page's usual starting answers and the date 2026-12-02. "Strong" is 60 and up, "Possible" 35 to 59, as the page counts them. The scorer was not changed.
3. **"Names a key word that is not generic".** A match counts as on topic when its "why it fits" line ("Mentions ..." or "Past grants mention ...") names at least one of the profile's key words outside this list of words that say who is served or how, not what the work is: families, family, youth, children, child, students, student, community, communities, volunteers, volunteer, low-income, training, adults, neighborhood, neighborhoods, teens, parents, residents, education, young adults, school, elementary, after school, start-up, workshops, outreach, leadership. (The first version of this survey counted any named key word, which let "families" and "youth" hide matches that were not about the cause. The same list is in `web/test/examples.test.ts`.) The line shows at most the first five words a match names, so a match whose only non-generic word came sixth is not counted; the count errs low.

The federal column is why Table 2 reads the way it does: no example got a Strong federal match on this snapshot (federal notices for small groups sit in Possible or lower), so Strong matches come from Florida programs and foundations. Federal still adds Possible matches for several causes (mental health, addiction, seniors, sports, environment).

## The bar for "a meaningful number of real listings"

An example is added when, on the real scorer and this data, its profile returns:

- at least **3 Strong matches that name a non-generic key word**, and
- at least **30 Strong or Possible matches that name a non-generic key word**.

Why these numbers: a free visitor sees the 3 best matches and a free account the 10 best in each list, so 3 Strong on-topic matches is the least that makes the first screen honest; 30 on-topic Strong or Possible matches is a few screens of reading, enough to show what the page does with a profile. All 28 examples in the menu clear it (lowest: 3 Strong and 32 Strong or Possible on topic).

The test (`web/test/examples.test.ts`) uses looser floors so a data refresh does not break the build: **at least 2 Strong, at least 40 Strong or Possible, and at least 10 on topic for every example**. It also runs a nonsense profile (made-up words, the Youth reading program's vector) and requires that it rank 40 or more matches by size and place but fewer than 10 on topic, so the on-topic floor is shown to catch a broken example when the size floors cannot.

## Table 1: listings by cause (keyword counts, 2026-12-02)

Counts of listings that name the cause's words. Federal is the 1,041 live listings; the others are all listings in the file. "Words" says where the word list came from. The table covers every cause considered, including ones that did not get an example.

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

## Applicant types

Listings by who applies, from the same data. Most of these are counts of words or of the type boxes a notice ticks, and most federal notices tick nearly every type, so read them as rough. "Not possible" means the data cannot say, and why.

| Applicant type | What the data holds | Example |
| --- | --- | --- |
| New nonprofits (no 501(c)(3) yet) | 611 of the 1,041 live federal notices tick "nonprofits without 501(c)(3) status" and 653 tick nonprofits with it; 43 tick only the 501(c)(3) kind. Only 25 federal notices and 8 Florida programs say "501(c)(3)" in their text; 621 of the 5,197 Florida foundations say it in how to apply. | Brand-new nonprofit |
| Fiscal sponsorship | Not possible to count listings open to a sponsored project: no notice or program has a field for it. Text search finds 0 federal notices, 0 Florida programs and 4 Florida foundations naming a fiscal sponsor or fiscal agent. The scorer only changes points and cautions for it. | Fiscal sponsor project |
| Schools and parent-teacher groups | 551 of 1,041 live federal notices tick school districts (mostly all-types notices). Text search for PTA, parent-teacher, school foundation, classroom, teacher grant, school supplies or teacher: 12 federal notices, 30 Florida programs, 132 Florida foundations. A public school is a government applicant; see below. | School parent-teacher group |
| Churches and congregations | Text search for church, congregation, parish, synagogue, mosque or faith-based: 2 federal notices, 2 Florida programs, 178 Florida foundations (in the grants they made). 206 foundations' restriction text mentions religious, church or faith, which can rule a church in or out. Table 1's Faith-based row uses the app's wider word list. | Church community outreach |
| Municipalities | 629 live federal notices tick state governments, 620 counties and 618 cities or townships. Not possible to say how many fit a city: the profile has no government applicant answer, so the scorer cannot rank for one. | None (see Dropped) |

## Table 2: what each example returns (Florida, real scorer)

Strong and Strong-or-Possible are totals across federal, Florida programs and foundations. "On topic" is the number of those that name a non-generic key word (see How the counts were made, item 3). "By list" is on-topic Strong-or-Possible for federal / Florida programs / foundations (a foundation that publishes how to apply is counted once, in the foundations list).

| Group | Example | Strong | Strong, on topic | Strong or Possible | Strong or Possible, on topic | On topic by list |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| Children, youth and schools | Youth reading program (`literacy`) | 7 | 4 | 208 | 32 | 0 / 4 / 28 |
| Children, youth and schools | Youth mentoring (`mentoring`) | 18 | 15 | 263 | 74 | 0 / 6 / 68 |
| Children, youth and schools | STEM and robotics clubs (`stem`) | 23 | 12 | 232 | 55 | 3 / 1 / 51 |
| Children, youth and schools | Girls and young women (`girls`) | 13 | 13 | 230 | 116 | 0 / 6 / 110 |
| Health and wellbeing | Free community health clinic (`clinic`) | 8 | 4 | 215 | 96 | 15 / 8 / 73 |
| Health and wellbeing | Mental health counseling (`mental`) | 19 | 12 | 255 | 95 | 19 / 12 / 64 |
| Health and wellbeing | Addiction recovery support (`recovery`) | 18 | 8 | 305 | 85 | 32 / 13 / 40 |
| Health and wellbeing | Disability and special needs (`disability`) | 13 | 5 | 254 | 50 | 3 / 8 / 39 |
| Basic needs and housing | Community food pantry (`food`) | 35 | 18 | 273 | 85 | 0 / 1 / 84 |
| Basic needs and housing | Homeless shelter and housing (`housing`) | 13 | 12 | 280 | 114 | 5 / 11 / 98 |
| Basic needs and housing | Senior services (`seniors`) | 14 | 10 | 261 | 89 | 13 / 15 / 61 |
| Basic needs and housing | Veteran support (`veterans`) | 15 | 13 | 247 | 97 | 5 / 15 / 77 |
| Basic needs and housing | Disaster relief and recovery (`disaster`) | 34 | 17 | 310 | 75 | 1 / 10 / 64 |
| Safety and justice | Domestic violence survivors (`dv`) | 22 | 12 | 290 | 113 | 13 / 11 / 89 |
| Safety and justice | Legal aid and reentry (`legal`) | 12 | 4 | 207 | 38 | 3 / 6 / 29 |
| Safety and justice | Neighborhood safety (`safety`) | 17 | 6 | 261 | 36 | 0 / 10 / 26 |
| Community and economy | Job training (`workforce`) | 10 | 4 | 216 | 44 | 3 / 16 / 25 |
| Community and economy | Rural community development (`rural`) | 24 | 11 | 256 | 83 | 3 / 9 / 71 |
| Arts, culture and recreation | Youth arts program (`arts`) | 16 | 10 | 177 | 78 | 1 / 11 / 66 |
| Arts, culture and recreation | Library programs (`library`) | 7 | 3 | 184 | 43 | 2 / 5 / 36 |
| Arts, culture and recreation | Historic preservation (`historic`) | 9 | 8 | 163 | 51 | 1 / 10 / 40 |
| Arts, culture and recreation | Youth sports and recreation (`sports`) | 22 | 6 | 232 | 51 | 1 / 0 / 50 |
| Environment and animals | Land and water conservation (`environment`) | 27 | 18 | 291 | 118 | 14 / 22 / 82 |
| Environment and animals | Animal shelter and rescue (`animals`) | 28 | 14 | 243 | 49 | 5 / 1 / 43 |
| Who you are | School parent-teacher group (`pta`) | 9 | 4 | 224 | 42 | 1 / 6 / 35 |
| Who you are | Church community outreach (`church`) | 18 | 11 | 293 | 87 | 0 / 1 / 86 |
| Who you are | Brand-new nonprofit (`newnp`) | 10 | 7 | 147 | 34 | 2 / 1 / 31 |
| Who you are | Fiscal sponsor project (`sponsored`) | 7 | 6 | 128 | 57 | 0 / 10 / 47 |

Lowest and highest: Strong 7 to 35; Strong on topic 3 to 18; Strong or Possible 128 to 310; Strong or Possible on topic 32 to 118.

The top ten of each list were read for the examples that review flagged. Legal aid and reentry has weak federal matches (the best are reentry, elder-law and unaccompanied-children notices that name few of its words), but its Florida programs are on topic (post-release services, courts, diversion, eviction) and the bar is met. Rural community development ranks on rural, agriculture, food and community development words. The Brand-new nonprofit's Florida programs are mostly off topic for an animal rescue (no Florida program names animal rescue), while its top foundations are animal funders; it is kept because its job is to show a new group's cautions, and it clears the bar on foundations.

## Merged, reworded and dropped

Numbers use the same on-topic measure and snapshot: Strong / Strong on topic / Strong or Possible / Strong or Possible on topic.

| Candidate | Numbers | What happened |
| --- | --- | --- |
| Native American community program (`tribal`) | 8 / 4 / 219 / 51 | dropped: see below |
| Digital skills and access (`tech`) | 5 / 2 / 138 / 13 | dropped: see below |
| Civic engagement (`civic`) | 13 / 2 / 216 / 12 | dropped: see below |
| Immigrants and refugees (`immigrants`) | 8 / 0 / 223 / 16 | dropped: see below |
| Small business and entrepreneurs (best of 3 wordings) | 4 / 2 / 172 / 14 | dropped: below the bar |
| Early learning and school readiness | 10 / 3 / 191 / 26 | merged into Youth reading program (same funders: school readiness, tutoring, reading) |
| Autism and special needs family support | 13 / 6 / 271 / 51 | merged into Disability and special needs (the app has one group for both) |
| Museum and cultural center | 11 / 11 / 148 / 49 | merged into Historic preservation (same listings; its mission now names the museum) |
| Church community outreach, first wording | 6 / 6 / 205 / 74 | replaced by the second wording, kept as `church` |
| Brand-new nonprofit, food pantry wording | 4 / 2 / 155 / 40 | reworded to an animal rescue (10 / 7 / 147 / 34); its top Florida programs were "Family Café" and a pre-school program, matching on "families" |
| School parent-teacher group, first wording | 11 / 2 / 222 / 25 | reworded to teacher grants, arts, music and STEM (9 / 4 / 224 / 42) |
| Rural community development, first wording | 28 / 5 / 258 / 21 | reworded to rural, agriculture, broadband and food (24 / 11 / 256 / 83); it had ranked on "youth" and "training" |
| Neighborhood safety, first wording | 17 / 1 / 253 / 18 | reworded to violence and crime prevention, juvenile justice and mentoring (17 / 6 / 261 / 36) |

**Dropped, below the bar:**

- **Native American community program, Digital skills and access, Civic engagement, Immigrants and refugees** were in the first version of the menu and are gone. On the stricter measure each has under 3 Strong or under 30 Strong-or-Possible matches that name a non-generic key word, or ranks on words that are not the cause. Native American: no Florida program names tribal or Native terms (Table 1), and the on-topic matches named "culture", "elders" and "language"; with only Native words as key words it falls to 5. Digital skills: the federal matches were research notices and the Florida and foundation matches generic; sharper words (laptops, hotspots, digital divide) made it 1. Civic engagement: 4 federal and 2 Florida listings name the cause at all. Immigrants and refugees: 0 Florida programs and 2 federal notices name it, and the foundation matches are on "families" and "low-income". Sharper key words were tried for each and made the counts lower, not higher, because the scorer rewards the broad words too.
- **Small business and economic development.** Three wordings; the best had 2 Strong and 14 Strong-or-Possible on topic. A read of a sample of the listings that name small business or economic development shows mostly programs for companies, universities or governments (federal: research and embassy program statements; Florida: tax incentives, transport and city block grants), and few foundations name it (109 of 5,197). Workforce and Rural community development cover the nonprofit side of this (job training, main street and broadband work).

**Dropped, not something the scorer can model:**

- **Municipalities (cities, counties, public schools as applicants).** The profile asks "do you have 501(c)(3) status", with yes, pending and no. There is no government applicant answer, so a city filling the form would be scored as a nonprofit without status and shown "Requires 501(c)(3)" cautions on most results. An example built on that would teach the wrong thing. Adding a government applicant answer is a scoring change, which this work did not make.
- **Public schools.** Same reason. The "School parent-teacher group" example covers the nonprofit side; a school itself is a government applicant.

**Kept apart or together on purpose:**

- Rural is a population in the app, not a cause, and has its own example because it clears the bar and federal and state programs name it. Libraries and Historic preservation each have one although the app has a single "History, museums and libraries" group, because their listings differ (library programs against restoration and heritage grants).
- Technology and capacity building has no example now. Capacity building is a kind of support (a box under "What you are asking for"), not a cause, so an example's words cannot ask for it.
- Women and girls: two examples, because the listings differ a lot. "Girls and young women" is youth leadership and career programs; "Domestic violence survivors" (under Safety and justice) is shelter and victim services.
- Funding areas (the federal categories an example ticks) were checked against the app's list: no example uses Information and statistics or Other, which fit no cause here (the test enforces it).

## The menu

A native `select` with an `optgroup` per group, in this order, with "Start blank" last and outside the groups. The default stays Youth reading program (`literacy`); the keys `literacy`, `food` and `arts` are unchanged. Before a profile is started, the page shows buttons for those three and a "More examples (25)" button that opens the full form and puts the focus on the menu.

1. Children, youth and schools: Youth reading program, Youth mentoring, STEM and robotics clubs, Girls and young women
2. Health and wellbeing: Free community health clinic, Mental health counseling, Addiction recovery support, Disability and special needs
3. Basic needs and housing: Community food pantry, Homeless shelter and housing, Senior services, Veteran support, Disaster relief and recovery
4. Safety and justice: Domestic violence survivors, Legal aid and reentry, Neighborhood safety
5. Community and economy: Job training, Rural community development
6. Arts, culture and recreation: Youth arts program, Library programs, Historic preservation, Youth sports and recreation
7. Environment and animals: Land and water conservation, Animal shelter and rescue
8. Who you are: School parent-teacher group, Church community outreach, Brand-new nonprofit, Fiscal sponsor project

## Things to know

- Counts move with each data refresh (the federal list changes twice a day). The numbers above are one day's; the test floors are set well under them.
- A few broad-purpose funders rank near the top for many unrelated profiles (the foundation score rewards size and place as well as words). That is the scorer's behavior and was left alone; it is why the on-topic measure exists.
- The "Brand-new nonprofit" and "Fiscal sponsor project" examples set the profile's eligibility answers (501(c)(3) status, fiscal sponsor, founding year, budget size), not only the mission, so the page shows the cautions a new group would see. Choosing any other example puts those answers back to the usual ones.
- The Youth reading program, the default, has the thinnest on-topic count of the three originals (4 Strong, 32 Strong or Possible), because the data has few listings that name literacy, reading or tutoring. It is kept as the default by decision, not by this bar.
