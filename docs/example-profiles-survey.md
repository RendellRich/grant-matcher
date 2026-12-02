# Example profiles: what the data holds and what each example returns

Written 2026-12-02 for the "Start from an example" menu (branch `claude/example-profiles-20261202`), and revised twice the same day after review. The menu went from 3 examples to 24. This note says what was counted, how a category earned an example, and which ones were merged, reworded or dropped (including libraries, rural, public safety and legal aid, which the data does not support on the bar below).

## What was counted

Everything here comes from the repository snapshot in `data/`, exported the way CI does it (`python -m grantmatch.export_web web/test-data --local`), so a reader can repeat it. Only free public data is involved.

| Source | Listings counted |
| --- | --- |
| Federal (Grants.gov, `data/opportunities.json.gz`) | 1,361 after the export's dedup; 1,041 are posted or forecasted with a close date of 2026-12-02 or later |
| Florida programs (state catalog plus the hand-kept county, city, United Way and community foundation calls in `data/local-FL.json`) | 1,335 |
| Other states' programs (the state catalog files and `data/local-*.json`, 335 hand-kept calls in all) | 520, in 47 states |
| Florida foundations (`data/foundations/FL.json.gz` and `data/community/FL.json.gz`) | 5,197 (4,584 private, 271 community, 221 public, 121 United Way or federated) |
| Local funder directory (`data/funders.json.gz`, `funders-XX.json`) | 1,264 in 52 places; shown beside results, never scored, so not used here |

Foundation files for the other 49 states are not in `data/` (the monthly job keeps them in the `data-latest` release), so the scorer runs below use Florida. An older local export in `web/public/data` (2026-11-18) holds 60 foundation files, 103,727 records and 30,944 distinct EINs; it was not scored because it is stale and partial. All 24 examples use Florida for that reason, as the first three always did.

## How the counts were made

1. **Listings by cause (Table 1).** Keyword counts, not scores. For each cause I took the app's own key word groups (`web/src/terms.json` focus areas and populations, the words that tick a box on the form) and counted the listings whose text names any of them, with the scorer's own word matcher (`grantmatch/match.py`, words match at the start of a word). Federal text is title and description only; its eligibility text was left out because it names tribes, churches and schools in nearly every notice. Two causes the app has no group for, tribal and technology, use words I added (marked "ad hoc"). These are rough: one listing can count under several causes, and a word is not a topic. They show where the data is thick or thin; they did not decide anything alone.
2. **What each candidate example returns (Table 2).** The deciding measure. Each candidate profile (made-up mission, key words, funding areas, Florida) was embedded with the same model the browser uses and ranked with the real TypeScript scorer (`rankAll` in `web/src/rank.ts`) on the exported data, with the page's usual starting answers and the date 2026-12-02. "Strong" is 60 and up, "Possible" 35 to 59, as the page counts them. The scorer was not changed.
3. **Two on-topic measures.** A match's "why it fits" line ("Mentions ..." or "Past grants mention ...") lists the profile's key words it names (the first five at most, so a count here errs low).
   - *Names a non-generic key word.* The first filter drops words that say who is served or how, not what the work is: families, family, youth, children, child, students, student, community, communities, volunteers, volunteer, low-income, training, adults, neighborhood, neighborhoods, teens, parents, residents, education, young adults, school, elementary, after school, start-up, workshops, outreach, leadership. The same list is in `web/test/examples.test.ts`, which uses this measure.
   - *Names a cause word.* The second, stricter filter, and the one the bar uses: the match must name one of a short list of words that name the example's own cause (Table 3). The first filter alone let words like "culture", "elders" and "housing" count for an example about something else. The cause words are hand-picked from each example's own key words, so they live in this note, not in the data.

The federal column is why Table 2 reads the way it does: no example got a Strong federal match on this snapshot (federal notices for small groups sit in Possible or lower), so Strong matches come from Florida programs and foundations. Federal still adds Possible matches for several causes (mental health, addiction, seniors, environment).

## The bar for "a meaningful number of real listings"

An example is added when, on the real scorer and this data, its profile returns:

- at least **3 Strong matches that name a cause word**, and
- at least **30 Strong or Possible matches that name a cause word**.

Why these numbers: a free visitor sees the 3 best matches and a free account the 10 best in each list, so 3 Strong on-topic matches is the least that makes the first screen honest; 30 on-topic Strong or Possible matches is a few screens of reading, enough to show what the page does with a profile. All 24 examples in the menu clear it (lowest: 3 Strong and 32 Strong or Possible naming a cause word). Counts are as measured; none were adjusted to clear the bar, and the candidates that did not clear it were dropped, not reworded until they did (see Dropped).

The test (`web/test/examples.test.ts`) uses looser floors so a data refresh does not break the build, and the non-generic measure because the cause words live here: **at least 2 Strong, at least 40 Strong or Possible, and at least 10 naming a non-generic key word for every example**. It also runs a nonsense profile (made-up words, the Youth reading program's vector) and requires that it rank 40 or more matches by size and place but fewer than 10 on topic, so the on-topic floor is shown to catch a broken example when the size floors cannot.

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

Strong and Strong-or-Possible are totals across federal, Florida programs and foundations. "Cause word" and "non-generic word" are the two measures under How the counts were made, item 3. "By list" is Strong-or-Possible naming a non-generic word, for federal / Florida programs / foundations (a foundation that publishes how to apply is counted once, in the foundations list).

| Group | Example | Strong | Strong or Possible | Strong, cause word | Strong or Possible, cause word | Strong or Possible, non-generic word | By list |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| Children, youth and schools | Youth reading program (`literacy`) | 7 | 208 | 4 | 32 | 32 | 0 / 4 / 28 |
| Children, youth and schools | Youth mentoring (`mentoring`) | 18 | 263 | 12 | 55 | 74 | 0 / 6 / 68 |
| Children, youth and schools | STEM and robotics clubs (`stem`) | 23 | 232 | 10 | 36 | 55 | 3 / 1 / 51 |
| Children, youth and schools | Girls and young women (`girls`) | 13 | 230 | 10 | 71 | 116 | 0 / 6 / 110 |
| Health and wellbeing | Free community health clinic (`clinic`) | 8 | 215 | 4 | 92 | 96 | 15 / 8 / 73 |
| Health and wellbeing | Mental health counseling (`mental`) | 19 | 255 | 11 | 83 | 95 | 19 / 12 / 64 |
| Health and wellbeing | Addiction recovery support (`recovery`) | 18 | 305 | 7 | 82 | 85 | 32 / 13 / 40 |
| Health and wellbeing | Disability and special needs (`disability`) | 13 | 254 | 5 | 41 | 50 | 3 / 8 / 39 |
| Basic needs, housing and work | Community food pantry (`food`) | 35 | 273 | 18 | 85 | 85 | 0 / 1 / 84 |
| Basic needs, housing and work | Homeless shelter and housing (`housing`) | 13 | 280 | 12 | 112 | 114 | 5 / 11 / 98 |
| Basic needs, housing and work | Senior services (`seniors`) | 14 | 261 | 9 | 62 | 89 | 13 / 15 / 61 |
| Basic needs, housing and work | Veteran support (`veterans`) | 15 | 247 | 10 | 58 | 97 | 5 / 15 / 77 |
| Basic needs, housing and work | Disaster relief and recovery (`disaster`) | 34 | 310 | 17 | 75 | 75 | 1 / 10 / 64 |
| Basic needs, housing and work | Domestic violence survivors (`dv`) | 22 | 290 | 9 | 67 | 113 | 13 / 11 / 89 |
| Basic needs, housing and work | Job training (`workforce`) | 10 | 216 | 4 | 44 | 44 | 3 / 16 / 25 |
| Arts, culture and recreation | Youth arts program (`arts`) | 16 | 177 | 10 | 78 | 78 | 1 / 11 / 66 |
| Arts, culture and recreation | Historic preservation (`historic`) | 9 | 163 | 6 | 46 | 51 | 1 / 10 / 40 |
| Arts, culture and recreation | Youth sports and recreation (`sports`) | 19 | 231 | 9 | 59 | 72 | 0 / 2 / 70 |
| Environment and animals | Land and water conservation (`environment`) | 27 | 291 | 18 | 118 | 118 | 14 / 22 / 82 |
| Environment and animals | Animal shelter and rescue (`animals`) | 28 | 243 | 14 | 49 | 49 | 5 / 1 / 43 |
| Who you are | School parent-teacher group (`pta`) | 9 | 224 | 4 | 42 | 42 | 1 / 6 / 35 |
| Who you are | Church community outreach (`church`) | 18 | 293 | 11 | 70 | 87 | 0 / 1 / 86 |
| Who you are | Brand-new nonprofit (`newnp`) | 3 | 112 | 3 | 45 | 46 | 0 / 9 / 37 |
| Who you are | Fiscal sponsor project (`sponsored`) | 7 | 128 | 6 | 57 | 57 | 0 / 10 / 47 |

Lowest and highest: Strong 3 to 35; Strong or Possible 112 to 310; Strong naming a cause word 3 to 18; Strong or Possible naming a cause word 32 to 118.

## Table 3: the cause words

The words that name each example's own cause, chosen from its key words; a match counts for Table 2's cause-word columns when its "why it fits" line names one of them.

| Example | Cause words |
| --- | --- |
| Youth reading program (`literacy`) | literacy, reading, tutoring |
| Youth mentoring (`mentoring`) | mentoring, mentors, youth development, at-risk youth, youth leadership, teen programs |
| STEM and robotics clubs (`stem`) | stem, robotics, coding, science education, math, engineering |
| Girls and young women (`girls`) | girls, young women, women, empowerment |
| Free community health clinic (`clinic`) | health care, free clinic, uninsured, primary care, dental, medical, prescriptions, chronic disease |
| Mental health counseling (`mental`) | mental health, counseling, behavioral health, trauma, peer support, suicide prevention |
| Addiction recovery support (`recovery`) | substance use, addiction, recovery, opioid, harm reduction, sobriety, treatment |
| Disability and special needs (`disability`) | people with disabilities, special needs, developmental disabilities, intellectual disabilities, autism, independent living, assistive technology, accessibility, supported employment |
| Community food pantry (`food`) | food insecurity, food bank, pantry, nutrition, hunger, meals |
| Homeless shelter and housing (`housing`) | homeless, shelter, affordable housing, rapid rehousing, housing, eviction prevention |
| Senior services (`seniors`) | seniors, older adults, aging, elderly, aging in place, caregivers |
| Veteran support (`veterans`) | veterans, military families, ptsd, transitioning service members |
| Disaster relief and recovery (`disaster`) | disaster relief, disaster recovery, emergency preparedness, hurricane, resilience, emergency response, rebuilding |
| Domestic violence survivors (`dv`) | domestic violence, survivors, victim services, sexual assault, human trafficking, shelter, hotline |
| Job training (`workforce`) | workforce, job training, employment, career readiness, job placement |
| Youth arts program (`arts`) | arts, music, art education, creative |
| Historic preservation (`historic`) | historic preservation, history, heritage, museum, restoration, historic buildings, cultural heritage |
| Youth sports and recreation (`sports`) | sports, youth sports, athletics, recreation, soccer, baseball, swimming, coaching, fitness, physical activity |
| Land and water conservation (`environment`) | conservation, environment, habitat restoration, clean water, watershed, wildlife, climate, recycling |
| Animal shelter and rescue (`animals`) | animal welfare, animal rescue, animal shelter, spay, neuter, pet adoption, veterinary, humane |
| School parent-teacher group (`pta`) | pta, parent-teacher, classroom supplies, teacher grants, field trips, public schools, enrichment, arts education, music education, stem, reading |
| Church community outreach (`church`) | church, ministry, faith-based |
| Brand-new nonprofit (`newnp`) | arts, music, theater, theatre, dance, art education |
| Fiscal sponsor project (`sponsored`) | arts, music, art education, murals |

The top ten of each list were read for the examples that review flagged. The Youth reading program, the default, still has Family Café, Family Finders and a pre-kindergarten program among its top ten Florida programs, matching on "children", "students" or "families"; a version with a narrower word list ("reading intervention" added, children, students and families taken out) had 5 Strong but only 28 Strong or Possible naming a cause word, below the bar, so the original text stays. The Brand-new nonprofit's Florida programs are on music, theater and youth words, and its top foundations are arts funders; it is kept because its job is to show a new group's cautions, and it clears the bar. Its top 30 matches overlap Fiscal sponsor project's by 11 and Youth arts program's by 10.

## Merged, reworded and dropped

Numbers use both measures on the same snapshot: Strong / Strong or Possible naming a cause word, then in brackets Strong / Strong or Possible naming a non-generic word.

| Candidate | Numbers | What happened |
| --- | --- | --- |
| Library programs | 1 / 23 (3 / 43) | dropped: below the bar |
| Rural community development (first wording) | 1 / 6 (5 / 21) | dropped: below the bar |
| Neighborhood safety (first wording) | 1 / 17 (1 / 18) | dropped: below the bar |
| Legal aid and reentry | 1 / 8 (4 / 38) | dropped: below the bar |
| Native American community program | 0 / 7 (4 / 51) | dropped: below the bar on cause words (it passed on non-generic words) |
| Digital skills and access | 0 / 3 (2 / 13) | dropped: below the bar |
| Civic engagement | 2 / 8 (2 / 12) | dropped: below the bar |
| Immigrants and refugees | 0 / 14 (0 / 16) | dropped: below the bar |
| Small business and entrepreneurs (best of 3 wordings) | 2 / 8 (2 / 14) | dropped: below the bar |
| Early learning and school readiness | 3 / 26 (3 / 26) | merged into Youth reading program (same funders: school readiness, tutoring, reading) |
| Autism and special needs family support | 6 / 50 (6 / 51) | merged into Disability and special needs (the app has one group for both) |
| Museum and cultural center | 11 / 44 (11 / 49) | merged into Historic preservation (same listings; its mission now names the museum) |
| Church community outreach, first wording | 3 / 45 (6 / 74) | replaced by the second wording, kept as `church` |
| Brand-new nonprofit, food wording | 0 / 0 (2 / 40); no cause word in its key words | reworded: its top Florida programs matched on "families" |
| Brand-new nonprofit, animal rescue wording | 7 / 34 (7 / 34) | reworded again: its top 30 matches overlapped Animal shelter and rescue's by 21 of 30; it is now a youth music and theater club |
| Youth sports and recreation, first wording | 5 / 42 (6 / 51) | reworded to soccer, baseball and swimming, words that recur in the data: 9 / 59 (10 / 72) |
| School parent-teacher group, first wording | 2 / 13 (2 / 25) | reworded to teacher grants, arts, music and STEM: 4 / 42 (4 / 42) |

**Dropped, below the bar (naming a cause word):**

- **Libraries (Library programs).** 1 Strong and 23 Strong or Possible name library, libraries, books or summer reading. Among the top six matches of each list only three name "library" (a federal newspaper program and two Florida library aid programs); no foundation does. Narrower key words ("library, libraries, books, summer reading", then "library, libraries") gave 1 / 25 and 0 / 17. Table 1 shows 97 foundations mention libraries, but the scorer ranks them below broad funders.
- **Rural community development.** 1 Strong and 6 Strong or Possible name rural, rural health, small towns or broadband. Two later wordings gave 1 / 8 and 1 / 7. In the first wording only 3 of the top 18 matches (a federal solid-waste program, Rural Health Networks and one foundation) name rural; the rest rank on agriculture, food or generic words.
- **Neighborhood safety.** 1 Strong and 17 Strong or Possible name violence or crime prevention, juvenile justice, public safety or conflict resolution. Its Florida programs are on topic (Youth Violence Prevention Mini-Grants, Delinquency Prevention, Diversion Services) but the scorer holds them at Possible, and few foundations name the words. Two narrower wordings gave 1 / 15.
- **Legal aid and reentry.** 1 Strong and 8 Strong or Possible name legal aid, legal services, reentry, criminal justice, eviction or formerly incarcerated; its non-generic matches were on "housing". Narrower wordings gave 0 / 7 and 0 / 18.
- **Native American community program.** It passed the non-generic count (4 Strong, 51 Strong or Possible) in the second version of this note but not the cause-word count: 0 Strong and 7 Strong or Possible name Native American, American Indian, tribal, indigenous or Alaska Native. The other on-topic matches named "culture", "elders", "language" and "wellness", and its top foundation matches (for example Carol Anne Halperin Minkin Family) matched on "culture, elders, families, youth". No Florida program names Native or tribal terms (Table 1), and Native-only key words gave 0 / 5. Table 1 counts 78 live federal listings that name tribal words, but they are federal listings (the top match is a tribal home visiting program) and none reaches Strong for a small nonprofit.
- **Digital skills and access** (0 / 3), **Civic engagement** (2 / 8) and **Immigrants and refugees** (0 / 14) have too few matches naming the cause. No Florida program names immigrants or refugees, and only 4 federal and 2 Florida listings name civic engagement (Table 1). Sharper key words made the counts lower, not higher, because the scorer rewards the broad words too.
- **Small business and economic development** (best of 3 wordings: 2 Strong, 8 Strong or Possible). A read of a sample of the listings that name small business or economic development shows mostly programs for companies, universities or governments (federal: research and embassy program statements; Florida: tax incentives, transport and city block grants), and few foundations name it (109 of 5,197).

For the people who use the menu this means: libraries, rural, public safety, legal aid, Native American, digital skills, civic, immigrant and refugee, and small business and economic development groups are not in it. Starting from the closest example and editing it still works; the survey would pass them if the data held more listings that name them.

**Dropped, not something the scorer can model:**

- **Municipalities (cities, counties, public schools as applicants).** The profile asks "do you have 501(c)(3) status", with yes, pending and no. There is no government applicant answer, so a city filling the form would be scored as a nonprofit without status and shown "Requires 501(c)(3)" cautions on most results. An example built on that would teach the wrong thing. Adding a government applicant answer is a scoring change, which this work did not make.
- **Public schools.** Same reason. The "School parent-teacher group" example covers the nonprofit side; a school itself is a government applicant.

**Kept apart or together on purpose:**

- Technology and capacity building has no example. Capacity building is a kind of support (a box under "What you are asking for"), not a cause, so an example's words cannot ask for it.
- Women and girls: "Girls and young women" is youth leadership and career programs; "Domestic violence survivors" (under Basic needs, housing and work) is shelter and victim services, and the listings differ a lot.
- Funding areas (the federal categories an example ticks) were checked against the app's list: no example uses Information and statistics or Other, which fit no cause here (the test enforces it).

## The menu

A native `select` with an `optgroup` per group, in this order, with "Start blank" last and outside the groups. The default stays Youth reading program (`literacy`); the keys `literacy`, `food` and `arts` are unchanged. Before a profile is started, the page shows buttons for those three and a "More examples (21)" button that opens the full form and puts the focus on the menu.

1. Children, youth and schools: Youth reading program, Youth mentoring, STEM and robotics clubs, Girls and young women
2. Health and wellbeing: Free community health clinic, Mental health counseling, Addiction recovery support, Disability and special needs
3. Basic needs, housing and work: Community food pantry, Homeless shelter and housing, Senior services, Veteran support, Disaster relief and recovery, Domestic violence survivors, Job training
4. Arts, culture and recreation: Youth arts program, Historic preservation, Youth sports and recreation
5. Environment and animals: Land and water conservation, Animal shelter and rescue
6. Who you are: School parent-teacher group, Church community outreach, Brand-new nonprofit, Fiscal sponsor project

## Things to know

- Counts move with each data refresh (the federal list changes twice a day). The numbers above are one day's; the test floors are set well under them.
- A few broad-purpose funders rank near the top for many unrelated profiles (the foundation score rewards size and place as well as words). That is the scorer's behavior and was left alone; it is why the on-topic measures exist.
- The "Brand-new nonprofit" and "Fiscal sponsor project" examples set the profile's eligibility answers (501(c)(3) status, fiscal sponsor, founding year, budget size), not only the mission, so the page shows the cautions a new group would see. Choosing any other example puts those answers back to the usual ones.
- The Youth reading program, the default, has the thinnest on-topic count of the three originals (4 Strong, 32 Strong or Possible naming a cause word), because the data has few listings that name literacy, reading or tutoring. It is kept as the default by decision, not by this bar.
- Youth sports and recreation and the Youth reading program rank mostly off topic on the federal and Florida programs lists (their top matches match on children or families); only the foundations list is on topic for sports. The critic flagged this in round 3 and it was left as is.
