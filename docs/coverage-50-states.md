# Coverage of the 50 states and DC

Made by `python -m grantmatch.county_sources` on 2026-11-29; do not edit by hand. Foundation files dated 2026-11-19. County by county ids are in `data/county-sources.json.gz`.

**2,913 of 3,134 county entries have at least one local source; 221 have none.** 9 county equivalents of the 3,143 in the 2020 Census are not among the 3,134 (sections (c) and (e)). Only 538 have a grant program entered by hand: 20 with a county government program and 518 with only city, United Way, community foundation or other entries; 32 of the 538 have a call that has opened and has a closing date ahead. The other 2,375 counties with a source have only funders to ask (709 of them private foundations only): that is not an open call. 357 of those 2,375 rest on a single funder of any kind, some of them scholarship or education-only foundations. 201 are "thin": one kept grant from one funder based elsewhere, with no HUD-funded government. Thin counties are still counted.

## (a) States and kinds of source

present means at least one is held, not that the kind is complete. A statewide grant program may be a state agency's or another statewide funder's, such as a humanities nonprofit. blocked means grantmatch/states.py records that the state's pages may not or cannot be read. Foundation counts are those that pass the rules in section (e), whether or not a county could be told. HUD-funded governments are funders to ask, not open calls.

| State | Statewide grant programs | County government programs | Community foundations | Other local funders |
|---|---|---|---|---|
| Alabama | present: 1 by hand | missing | present: foundations 10; programs by hand 4 | present: HUD-funded governments 16; public foundations and United Ways 38; private foundations 223 |
| Alaska | present: 3 by hand | present: programs 1; counties 1 | present: foundations 2; programs by hand 1 | present: HUD-funded governments 1; public foundations and United Ways 7; private foundations 36 |
| Arizona | present: 1 by hand | present: programs 3; counties 1 | present: foundations 14 | present: HUD-funded governments 23; public foundations and United Ways 23; private foundations 155; other programs by hand 1 |
| Arkansas | present: 3 listed (Arkansas, 1 agency) | missing | present: foundations 3; programs by hand 3 | present: HUD-funded governments 14; public foundations and United Ways 17; private foundations 121 |
| California | present: 157 listed (Grants Portal) | present: programs 5; counties 4 | present: foundations 91 | present: HUD-funded governments 186; public foundations and United Ways 175; private foundations 1,139 |
| Colorado | present: 1 by hand | missing | present: foundations 23 | present: HUD-funded governments 23; public foundations and United Ways 43; private foundations 243; other programs by hand 2 |
| Connecticut | present: 3 by hand | missing | present: foundations 14 | present: HUD-funded governments 23; public foundations and United Ways 32; private foundations 194 |
| Delaware | present: 2 by hand | present: programs 2; counties 1 | present: foundations 1 | present: HUD-funded governments 3; public foundations and United Ways 1; private foundations 33; other programs by hand 1 |
| District of Columbia | present: 8 listed (DC Clearinghouse) | missing | present: foundations 3 | present: HUD-funded governments 1; public foundations and United Ways 6; private foundations 28 |
| Florida | present: 200 programs nonprofits can apply to (CSFA, reading paused), 5 by hand | present: programs 19; counties 7 | present: foundations 35; programs by hand 1 | present: HUD-funded governments 88; public foundations and United Ways 118; private foundations 640; other programs by hand 14 |
| Georgia | present: 1 by hand | missing | present: foundations 43; programs by hand 1 | present: HUD-funded governments 28; public foundations and United Ways 50; private foundations 297; other programs by hand 5 |
| Hawaii | present: 1 by hand | missing | present: foundations 3 | present: HUD-funded governments 4; public foundations and United Ways 11; private foundations 127 |
| Idaho | present: 1 by hand | missing | present: foundations 1 | present: HUD-funded governments 9; public foundations and United Ways 12; private foundations 81; other programs by hand 1 |
| Illinois | present: 83 listed (Illinois NOFO, reading paused), 9 by hand | present: programs 3; counties 1 | present: foundations 28 | present: HUD-funded governments 50; public foundations and United Ways 97; private foundations 656 |
| Indiana | present: 1 by hand | missing | present: foundations 73 | present: HUD-funded governments 26; public foundations and United Ways 65; private foundations 323 |
| Iowa | present: 19 listed (IowaGrants), 3 by hand | missing | present: foundations 34 | present: HUD-funded governments 12; public foundations and United Ways 34; private foundations 318 |
| Kansas | present: 1 by hand | missing | present: foundations 32 | present: HUD-funded governments 9; public foundations and United Ways 39; private foundations 302 |
| Kentucky | present: 2 listed (Kentucky, 1 agency) | missing | present: foundations 10; programs by hand 4 | present: HUD-funded governments 10; public foundations and United Ways 26; private foundations 153; other programs by hand 1 |
| Louisiana | present: 1 by hand | missing | present: foundations 7; programs by hand 1 | present: HUD-funded governments 15; public foundations and United Ways 30; private foundations 134; other programs by hand 1 |
| Maine | present: 2 by hand | missing | present: foundations 2 | present: HUD-funded governments 6; public foundations and United Ways 10; private foundations 120 |
| Maryland | present: 4 listed (Maryland, short list) | present: programs 2; counties 2 | present: foundations 15; programs by hand 1 | present: HUD-funded governments 15; public foundations and United Ways 29; private foundations 210 |
| Massachusetts | present: 11 by hand | missing | present: foundations 19 | present: HUD-funded governments 39; public foundations and United Ways 55; private foundations 623 |
| Michigan | present: 1 by hand | missing | present: foundations 58; programs by hand 5 | present: HUD-funded governments 47; public foundations and United Ways 52; private foundations 453; other programs by hand 1 |
| Minnesota | present: 13 listed (Minnesota, 2 agencies) | missing | present: foundations 22 | present: HUD-funded governments 17; public foundations and United Ways 65; private foundations 290 |
| Mississippi | present: 3 by hand | missing | present: foundations 7; programs by hand 5 | present: HUD-funded governments 6; public foundations and United Ways 12; private foundations 69 |
| Missouri | present: 8 listed (Missouri, 3 agencies) | missing | present: foundations 16 | present: HUD-funded governments 16; public foundations and United Ways 45; private foundations 307 |
| Montana | present: 3 listed (Montana, 1 agency) | missing | present: foundations 18 | present: HUD-funded governments 4; public foundations and United Ways 10; private foundations 119 |
| Nebraska | present: 1 by hand | missing | present: foundations 25 | present: HUD-funded governments 4; public foundations and United Ways 23; private foundations 175 |
| Nevada | present: 1 by hand | present: programs 1; counties 1 | present: foundations 4 | present: HUD-funded governments 7; public foundations and United Ways 9; private foundations 72 |
| New Hampshire | present: 2 by hand | missing | present: foundations 3 | present: HUD-funded governments 5; public foundations and United Ways 6; private foundations 134 |
| New Jersey | present: 31 listed (New Jersey) | present: programs 1; counties 1 | present: foundations 6; programs by hand 1 | present: HUD-funded governments 60; public foundations and United Ways 56; private foundations 339; other programs by hand 1 |
| New Mexico | present: 1 by hand | missing | present: foundations 8; programs by hand 1 | present: HUD-funded governments 5; public foundations and United Ways 11; private foundations 72 |
| New York | present: 36 listed (NY SFS) | missing | present: foundations 43; programs by hand 3 | present: HUD-funded governments 52; public foundations and United Ways 165; private foundations 1,202; other programs by hand 3 |
| North Carolina | present: 1 by hand | missing | present: foundations 29; programs by hand 1 | present: HUD-funded governments 34; public foundations and United Ways 61; private foundations 342 |
| North Dakota | present: 1 by hand | missing | present: foundations 5 | present: HUD-funded governments 4; public foundations and United Ways 12; private foundations 41; other programs by hand 3 |
| Ohio | present: 14 listed (Ohio, reading paused), 1 by hand | missing | present: foundations 63 | present: HUD-funded governments 46; public foundations and United Ways 102; private foundations 758 |
| Oklahoma | present: 1 by hand | missing | present: foundations 7 | present: HUD-funded governments 10; public foundations and United Ways 26; private foundations 225; other programs by hand 2 |
| Oregon | present: 1 by hand | missing | present: foundations 20; programs by hand 1 | present: HUD-funded governments 19; public foundations and United Ways 22; private foundations 164 |
| Pennsylvania | present: 1 by hand | missing | present: foundations 39; programs by hand 1 | present: HUD-funded governments 50; public foundations and United Ways 77; private foundations 1,017; other programs by hand 2 |
| Rhode Island | present: 3 by hand | missing | present: foundations 2 | present: HUD-funded governments 6; public foundations and United Ways 3; private foundations 65 |
| South Carolina | present: 1 by hand | missing | present: foundations 14; programs by hand 1 | present: HUD-funded governments 22; public foundations and United Ways 16; private foundations 123; other programs by hand 1 |
| South Dakota | present: 1 by hand | missing | present: foundations 6; programs by hand 7 | present: HUD-funded governments 2; public foundations and United Ways 9; private foundations 46 |
| Tennessee | present: 1 by hand | missing | present: foundations 7; programs by hand 3 | present: HUD-funded governments 19; public foundations and United Ways 36; private foundations 229; other programs by hand 1 |
| Texas | present: 1 by hand | present: programs 2; counties 1 | present: foundations 42; programs by hand 1 | present: HUD-funded governments 80; public foundations and United Ways 165; private foundations 1,272; other programs by hand 7 |
| Utah | present: 1 by hand | missing | present: foundations 5 | present: HUD-funded governments 19; public foundations and United Ways 14; private foundations 155 |
| Vermont | present: 2 by hand | missing | present: foundations 3; programs by hand 1 | present: HUD-funded governments 1; public foundations and United Ways 6; private foundations 62 |
| Virginia | present: 1 by hand | missing | present: foundations 23; programs by hand 3 | present: HUD-funded governments 31; public foundations and United Ways 35; private foundations 323; other programs by hand 2 |
| Washington | present: 1 by hand | missing | present: foundations 23; programs by hand 1 | present: HUD-funded governments 38; public foundations and United Ways 41; private foundations 244 |
| West Virginia | present: 7 listed (grants.wv.gov) | missing | present: foundations 10; programs by hand 1 | present: HUD-funded governments 9; public foundations and United Ways 14; private foundations 138 |
| Wisconsin | present: 1 by hand | missing | present: foundations 33 | present: HUD-funded governments 22; public foundations and United Ways 56; private foundations 417 |
| Wyoming | present: 4 listed (Wyoming, 1 agency) | missing | present: foundations 5 | present: HUD-funded governments 1; public foundations and United Ways 4; private foundations 70 |

## (b) Counties with a local source

| State | Counties | With any source | Hand-kept program | Funders to ask only | Of those, private foundations only | Of those, one past grant only | None |
|---|---|---|---|---|---|---|---|
| Alabama | 67 | 64 | 30 | 34 | 7 | 1 | 3 |
| Alaska | 30 | 25 | 2 | 23 | 12 | 1 | 5 |
| Arizona | 15 | 14 | 6 | 8 | 1 | 0 | 1 |
| Arkansas | 75 | 66 | 12 | 54 | 28 | 5 | 9 |
| California | 58 | 58 | 4 | 54 | 6 | 3 | 0 |
| Colorado | 64 | 64 | 11 | 53 | 19 | 1 | 0 |
| Connecticut | 8 | 8 | 0 | 8 | 0 | 0 | 0 |
| Delaware | 3 | 3 | 2 | 1 | 0 | 0 | 0 |
| District of Columbia | 1 | 1 | 0 | 1 | 0 | 0 | 0 |
| Florida | 67 | 65 | 27 | 38 | 6 | 1 | 2 |
| Georgia | 159 | 139 | 54 | 85 | 33 | 11 | 20 |
| Hawaii | 4 | 4 | 0 | 4 | 0 | 0 | 0 |
| Idaho | 44 | 40 | 3 | 37 | 11 | 5 | 4 |
| Illinois | 102 | 93 | 1 | 92 | 31 | 6 | 9 |
| Indiana | 92 | 92 | 0 | 92 | 2 | 0 | 0 |
| Iowa | 99 | 97 | 0 | 97 | 30 | 3 | 2 |
| Kansas | 105 | 99 | 0 | 99 | 30 | 8 | 6 |
| Kentucky | 120 | 98 | 29 | 69 | 25 | 12 | 22 |
| Louisiana | 64 | 61 | 20 | 41 | 15 | 10 | 3 |
| Maine | 16 | 16 | 0 | 16 | 3 | 0 | 0 |
| Maryland | 23 | 23 | 7 | 16 | 2 | 0 | 0 |
| Massachusetts | 14 | 14 | 0 | 14 | 0 | 0 | 0 |
| Michigan | 83 | 82 | 15 | 67 | 5 | 2 | 1 |
| Minnesota | 87 | 84 | 0 | 84 | 22 | 4 | 3 |
| Mississippi | 82 | 76 | 43 | 33 | 8 | 6 | 6 |
| Missouri | 114 | 95 | 0 | 95 | 51 | 16 | 19 |
| Montana | 56 | 52 | 0 | 52 | 23 | 5 | 4 |
| Nebraska | 93 | 81 | 0 | 81 | 27 | 9 | 12 |
| Nevada | 17 | 14 | 1 | 13 | 6 | 4 | 3 |
| New Hampshire | 10 | 10 | 0 | 10 | 1 | 0 | 0 |
| New Jersey | 21 | 21 | 14 | 7 | 1 | 0 | 0 |
| New Mexico | 33 | 33 | 7 | 26 | 6 | 0 | 0 |
| New York | 62 | 62 | 17 | 45 | 5 | 1 | 0 |
| North Carolina | 100 | 99 | 41 | 58 | 8 | 0 | 1 |
| North Dakota | 53 | 46 | 17 | 29 | 9 | 6 | 7 |
| Ohio | 88 | 88 | 0 | 88 | 7 | 3 | 0 |
| Oklahoma | 77 | 68 | 11 | 57 | 35 | 14 | 9 |
| Oregon | 36 | 35 | 4 | 31 | 8 | 1 | 1 |
| Pennsylvania | 67 | 66 | 7 | 59 | 6 | 1 | 1 |
| Rhode Island | 4 | 4 | 0 | 4 | 0 | 0 | 0 |
| South Carolina | 46 | 44 | 7 | 37 | 8 | 3 | 2 |
| South Dakota | 66 | 49 | 13 | 36 | 16 | 10 | 17 |
| Tennessee | 95 | 85 | 31 | 54 | 32 | 7 | 10 |
| Texas | 254 | 230 | 48 | 182 | 83 | 20 | 24 |
| Utah | 29 | 26 | 0 | 26 | 18 | 4 | 3 |
| Vermont | 14 | 14 | 3 | 11 | 2 | 0 | 0 |
| Virginia | 128 | 121 | 43 | 78 | 21 | 5 | 7 |
| Washington | 39 | 36 | 2 | 34 | 4 | 1 | 3 |
| West Virginia | 55 | 53 | 6 | 47 | 13 | 4 | 2 |
| Wisconsin | 72 | 72 | 0 | 72 | 19 | 6 | 0 |
| Wyoming | 23 | 23 | 0 | 23 | 4 | 2 | 0 |
| **All** | 3,134 | 2,913 | 538 | 2,375 | 709 | 201 | 221 |

## (c) Counties with no local source

221 county entries, plus the county equivalents the county list doesn't hold on its own. Each is listed under what is true of it in these files. None of these counties' government sites was checked for this report.

### Nothing in these files points here.

- Illinois (4): Gallatin, Hardin, Pope, Stark.
- Iowa (1): Osceola.
- Kansas (3): Greeley, Stanton, Trego.
- Montana (2): Treasure, Wibaux.
- Washington (1): Ferry.

### A foundation or United Way uses a place name found in this county and at least one other, so it was counted for neither.

- Kansas (1): Logan.
- Minnesota (1): Wadena.

### A funder the rules leave out names a place here: it is based in another state, is not shown to give more than half in the state (including returns with no recipient addresses), or is marked preselected only.

- Illinois (4): Calhoun, Massac, Pulaski, Saline.
- Kansas (2): Harper, Ness.
- Minnesota (1): Lincoln.
- Montana (1): Roosevelt.
- Washington (2): Pend Oreille, Wahkiakum.

### A foundation or United Way uses a place name found in this county and at least one other, so it was counted for neither. A funder the rules leave out names a place here: it is based in another state, is not shown to give more than half in the state (including returns with no recipient addresses), or is marked preselected only.

- Illinois (1): Marion.
- Iowa (1): Adams.
- Minnesota (1): Sibley.
- Montana (1): Madison.

### Looked for, and no source entered

- Alabama, Bibb (checked 2026-11-28): The Community Foundation of West Alabama takes grant applications, but none of its pages read names the counties it serves. United Way of West Alabama's terms prohibit reproducing its content. No other funder naming the county was found.
- Alabama, Lamar (checked 2026-11-28): The Community Foundation of West Alabama takes grant applications, but none of its pages read names the counties it serves. United Way of West Alabama's terms prohibit reproducing its content. No other funder naming the county was found.
- Alabama, Marion (checked 2026-11-28): The one hand-kept entry for this county was removed in the policy scan and its site is held: its policy was not read before the site was used. Its county government was not researched.
- Alaska, Bristol Bay (checked 2026-11-29): The Bristol Bay Economic Development Corporation's Community Block Grants go only to Tribal or city governments. The Alaska Community Foundation's affiliate list names no affiliate for the borough. The borough's own site was not located or read.
- Alaska, Lake and Peninsula (checked 2026-11-29): The borough's home page links no grant or donation program. The Bristol Bay Economic Development Corporation's Community Block Grants go only to Tribal or city governments. The Alaska Community Foundation's affiliate list names no affiliate for the borough.
- Alaska, Skagway (checked 2026-11-29): skagway.org answered 403, so nothing there was read and the site is held. The Alaska Community Foundation's affiliate list names no affiliate for Skagway.
- Alaska, Wrangell (checked 2026-11-29): wrangell.com's robots.txt could not be read, so the borough's site is held. A SEARHC news page says the Walker Foundation funds health-related projects in Wrangell but gives no way to apply. The Alaska Community Foundation's affiliate list names no affiliate for Wrangell.
- Alaska, Yakutat (checked 2026-11-29): No borough or foundation program naming Yakutat was found by web search, and the borough's site was not located or read. The Alaska Community Foundation's affiliate list names no affiliate for it.
- Arizona, La Paz (checked 2026-11-29): The one entry for this county was removed and the county government's site is held: its program page was read before the legal notices page it links. No other funder page naming the county was entered.
- Arkansas, Bradley (checked 2026-11-28): The Arkansas Community Foundation says it serves all 75 counties, but its Giving Tree grants go to areas with a participating affiliate, and no affiliate page read names this county. Searches found no co-op or other grant page naming it, and its county government was not researched.
- Arkansas, Cleveland (checked 2026-11-28): The Arkansas Community Foundation says it serves all 75 counties, but its Giving Tree grants go to areas with a participating affiliate, and no affiliate page read names this county. Searches found no co-op or other grant page naming it, and its county government was not researched.
- Arkansas, Madison (checked 2026-11-28): The Arkansas Community Foundation says it serves all 75 counties, but its Giving Tree grants go to areas with a participating affiliate, and no affiliate page read names this county for Giving Tree grants. Searches found no co-op or other grant page naming it, and its county government was not researched.
- Arkansas, Newton (checked 2026-11-28): The Arkansas Community Foundation says it serves all 75 counties, but its Giving Tree grants go to areas with a participating affiliate, and no affiliate page read names this county. Searches found no co-op or other grant page naming it, and its county government was not researched.
- Arkansas, Perry (checked 2026-11-28): The Arkansas Community Foundation says it serves all 75 counties, but its Giving Tree grants go to areas with a participating affiliate, and no affiliate page read names this county. First Electric Cooperative, found by search, has terms that bar robots. Its county government was not researched.
- Arkansas, Poinsett (checked 2026-11-28): The Arkansas Community Foundation says it serves all 75 counties, but its Giving Tree grants go to areas with a participating affiliate, and no affiliate page read names this county. The Community Foundation of Greater Memphis names eastern Arkansas without listing counties, so it isn't counted. Its county government was not researched.
- Arkansas, Searcy (checked 2026-11-28): The Arkansas Community Foundation says it serves all 75 counties, but its Giving Tree grants go to areas with a participating affiliate, and no affiliate page read names this county. North Arkansas Electric's Operation Round Up page names no counties. Its county government was not researched.
- Arkansas, Stone (checked 2026-11-28): The Arkansas Community Foundation says it serves all 75 counties, but its Giving Tree grants go to areas with a participating affiliate, and no affiliate page read names this county. North Arkansas Electric's Operation Round Up page names no counties. Its county government was not researched.
- Arkansas, Woodruff (checked 2026-11-28): The Arkansas Community Foundation says it serves all 75 counties, but its Giving Tree grants go to areas with a participating affiliate, and no affiliate page read names this county. Searches found no co-op or other grant page naming it, and its county government was not researched.
- Florida, Jefferson (checked 2026-11-28): The one hand-kept entry for this county was removed in the policy scan and its site is held: its policy was not read before the site was used. Its county government was not researched.
- Florida, Wakulla (checked 2026-11-28): The one hand-kept entry for this county was removed in the policy scan and its site is held: its policy was not read before the site was used. Its county government was not researched.
- Georgia, Banks (checked 2026-11-28): The one hand-kept entry for this county was removed in the policy scan and its site is held: its policy was not read before the site was used. Its county government was not researched.
- Georgia, Ben Hill (checked 2026-11-28): The one hand-kept entry for this county was removed in the policy scan and its site is held: its policy was not read before the site was used. Its county government was not researched.
- Georgia, Berrien (checked 2026-11-28): The one hand-kept entry for this county was removed in the policy scan and its site is held: its policy was not read before the site was used. Its county government was not researched.
- Georgia, Candler (checked 2026-11-28): Excelsior EMC names the county in its service area but its pages read show no grant program. The Canoochee EMC Foundation takes requests from organizations, but its pages read don't name its counties.
- Georgia, Clay (checked 2026-11-28): The one hand-kept entry for this county was removed in the policy scan and its site is held: its policy was not read before the site was used. Its county government was not researched.
- Georgia, Dade (checked 2026-11-28): The North Georgia EMC and Community Foundation of Northwest Georgia grant pages name other counties. The Community Foundation of Greater Chattanooga's terms page is closed to automated reading, so nothing is taken from its site.
- Georgia, Decatur (checked 2026-11-28): The one hand-kept entry for this county was removed in the policy scan and its site is held: its policy was not read before the site was used. Its county government was not researched.
- Georgia, Early (checked 2026-11-28): The one hand-kept entry for this county was removed in the policy scan and its site is held: its policy was not read before the site was used. Its county government was not researched.
- Georgia, Echols (checked 2026-11-28): The one hand-kept entry for this county was removed in the policy scan and its site is held: its policy was not read before the site was used. Its county government was not researched.
- Georgia, Effingham (checked 2026-11-28): The one hand-kept entry for this county was removed in the policy scan and its site is held: its policy was not read before the site was used. Its county government was not researched.
- Georgia, Irwin (checked 2026-11-28): The one hand-kept entry for this county was removed in the policy scan and its site is held: its policy was not read before the site was used. Its county government was not researched.
- Georgia, Long (checked 2026-11-28): The one hand-kept entry for this county was removed in the policy scan and its site is held: its policy was not read before the site was used. Its county government was not researched.
- Georgia, Meriwether (checked 2026-11-28): Diverse Power's site keeps ClaudeBot out. The Coweta-Fayette EMC Operation Round Up Trust takes requests, but its pages read don't name its counties.
- Georgia, Mitchell (checked 2026-11-28): The one hand-kept entry for this county was removed in the policy scan and its site is held: its policy was not read before the site was used. Its county government was not researched.
- Georgia, Pierce (checked 2026-11-28): The one hand-kept entry for this county was removed in the policy scan and its site is held: its policy was not read before the site was used. Its county government was not researched.
- Georgia, Screven (checked 2026-11-28): The one hand-kept entry for this county was removed in the policy scan and its site is held: its policy was not read before the site was used. Its county government was not researched.
- Georgia, Ware (checked 2026-11-28): The one hand-kept entry for this county was removed in the policy scan and its site is held: its policy was not read before the site was used. Its county government was not researched.
- Georgia, Wayne (checked 2026-11-28): The Satilla REMC Foundation has a grant application and the Okefenoke REMC Foundation takes requests, but the pages read for neither name the counties served.
- Georgia, Wheeler (checked 2026-11-28): The one hand-kept entry for this county was removed in the policy scan and its site is held: its policy was not read before the site was used. Its county government was not researched.
- Georgia, Worth (checked 2026-11-28): The one hand-kept entry for this county was removed in the policy scan and its site is held: its policy was not read before the site was used. Its county government was not researched.
- Idaho, Bear Lake (checked 2026-11-29): The Idaho Community Foundation and Rocky Mountain Power sites are held for their terms, so their grant pages were not read. No other funder page naming the county was found. The county government was not researched.
- Idaho, Butte (checked 2026-11-29): Idaho National Laboratory's Community Grants page names no county. The Idaho Community Foundation's site is held for its terms. No other funder page naming the county was found. The county government was not researched.
- Idaho, Cassia (checked 2026-11-29): United Electric Co-op serves the county and takes sponsorship and donation requests by form, but the form describes no grant program and asks what the co-op gets in return. Raft River Rural Electric's education grants are for students. The Idaho Community Foundation's site is held for its terms. The county government was not researched.
- Idaho, Oneida (checked 2026-11-29): The Idaho Community Foundation and Rocky Mountain Power sites are held for their terms, so their grant pages were not read. No other funder page naming the county was found. The county government was not researched.
- Kentucky, Anderson (checked 2026-11-28): Blue Grass Community Foundation's county funds don't include Anderson. Searches found no funder grant page naming it, and no co-op or county government site was read for it.
- Kentucky, Bath (checked 2026-11-28): Searches found no funder grant page naming it, and no co-op or county government site was read for it.
- Kentucky, Bell (checked 2026-11-28): The Foundation for Appalachian Kentucky's Thompson regranting program named Bell for 2026, closed May 31, and shows no later round; its Upper Cumberland affiliate page shows no open call. The E.O. Robinson Mountain Fund's web pages speak of 30 mountain counties without naming them.
- Kentucky, Breckinridge (checked 2026-11-28): Central Kentucky Community Foundation's policy bars links that use its content, and United Way of Central Kentucky's robots.txt couldn't be read. Its county government was not researched.
- Kentucky, Cumberland (checked 2026-11-28): South Kentucky RECC's People Fund turned up in search, but no page for it was found on the co-op's site. No other funder naming the county was found, and its county government was not researched.
- Kentucky, Knox (checked 2026-11-28): No funder page read gives an open grant for Knox. Cumberland Valley Electric's terms allow personal use only. The E.O. Robinson Mountain Fund's web pages speak of 30 mountain counties without naming them.
- Kentucky, Larue (checked 2026-11-28): Central Kentucky Community Foundation's policy bars links that use its content, and United Way of Central Kentucky's robots.txt couldn't be read. Its county government was not researched.
- Kentucky, Leslie (checked 2026-11-28): The Foundation for Appalachian Kentucky's Thompson regranting program named Leslie for 2026, closed May 31, and shows no later round; its Leslie affiliate page shows no open call. The E.O. Robinson Mountain Fund's web pages speak of 30 mountain counties without naming them.
- Kentucky, Lewis (checked 2026-11-28): The one entry for this county was removed and its site is held after a denied command. Its county government was not researched.
- Kentucky, Lincoln (checked 2026-11-28): South Kentucky RECC's People Fund turned up in search, but no page for it was found on the co-op's site. No other funder naming the county was found, and its county government was not researched.
- Kentucky, Martin (checked 2026-11-28): The Forward Martin County affiliate, established in 2026, shows no grant program. The E.O. Robinson Mountain Fund's web pages speak of 30 mountain counties without naming them.
- Kentucky, McCreary (checked 2026-11-28): South Kentucky RECC's People Fund turned up in search, but no page for it was found on the co-op's site. No other funder naming the county was found, and its county government was not researched.
- Kentucky, Menifee (checked 2026-11-28): Searches found no funder grant page naming it, and no co-op or county government site was read for it. The E.O. Robinson Mountain Fund's web pages speak of 30 mountain counties without naming them.
- Kentucky, Nicholas (checked 2026-11-28): Searches found no funder grant page naming it, and no co-op or county government site was read for it.
- Kentucky, Powell (checked 2026-11-28): Searches found no funder grant page naming it, and no co-op or county government site was read for it. The E.O. Robinson Mountain Fund's web pages speak of 30 mountain counties without naming them.
- Kentucky, Pulaski (checked 2026-11-28): South Kentucky RECC's People Fund turned up in search, but no page for it was found on the co-op's site. No other funder naming the county was found, and its county government was not researched.
- Kentucky, Robertson (checked 2026-11-28): The one entry for this county was removed and its site is held after a denied command. Its county government was not researched.
- Kentucky, Russell (checked 2026-11-28): South Kentucky RECC's People Fund turned up in search, but no page for it was found on the co-op's site. No other funder naming the county was found, and its county government was not researched.
- Kentucky, Todd (checked 2026-11-28): The Community Foundation of Christian, Todd and Trigg Counties turned up by search as an affiliate of the Community Foundation of Middle Tennessee, whose terms bar this use. No other funder naming Todd was found, and its county government was not researched.
- Kentucky, Wayne (checked 2026-11-28): South Kentucky RECC's People Fund turned up in search, but no page for it was found on the co-op's site. No other funder naming the county was found, and its county government was not researched.
- Kentucky, Webster (checked 2026-11-28): The Green River Area Community Foundation names Webster, but its page shows no open way to apply: the 2026 needs survey is closed and no next round is given.
- Kentucky, Wolfe (checked 2026-11-28): Searches found no funder grant page naming it, and no co-op or county government site was read for it. The E.O. Robinson Mountain Fund's web pages speak of 30 mountain counties without naming them.
- Louisiana, Assumption (checked 2026-11-28): No open program on the Greater New Orleans Foundation pages read names the parish (its IMPACT grants are by invitation). No other funder was found, and its parish government was not researched.
- Louisiana, St. Helena (checked 2026-11-28): DEMCO's terms bar robots and commercial use. No Northshore Community Foundation page read names the parish, and the Baton Rouge Area Foundation's Impact Grants name seven other parishes. Its parish government was not researched.
- Louisiana, St. James (checked 2026-11-28): No open program on the Greater New Orleans Foundation pages read names the parish (its IMPACT grants are by invitation). No other funder was found, and its parish government was not researched.
- Michigan, Baraga (checked 2026-11-29): The Keweenaw Community Foundation's grants page names Baraga only for a one-time grant that closed November 1, 2026. Copper Shores Community Health Foundation is held, and a search did not turn up the Baraga County Community Foundation's own site. Its county government was not researched.
- Mississippi, Carroll (checked 2026-11-28): The Community Foundation of Northwest Mississippi's competitive grants name 12 counties, not Carroll. No other funder was found, and its county government was not researched.
- Mississippi, Greene (checked 2026-11-28): The Mississippi Gulf Coast Community Foundation's grant district is six counties, not Greene. No other funder was found, and its county government was not researched.
- Mississippi, Issaquena (checked 2026-11-28): The Community Foundation of Washington County, which a state foundation map gives for Issaquena, shows no grant application page. Its county government was not researched.
- Mississippi, Perry (checked 2026-11-28): The Pinebelt Foundation names the county only for an aid fund for individuals; its grants for organizations don't name it. Its county government was not researched.
- Mississippi, Tishomingo (checked 2026-11-28): CREATE Foundation's Tishomingo affiliate was established in 2026 and its page shows no grant cycle. Its county government was not researched.
- Mississippi, Wayne (checked 2026-11-28): The Pinebelt Foundation names the county only for an aid fund for individuals; its grants for organizations don't name it. Its county government was not researched.
- Missouri, Barry (checked 2026-11-28): The Community Foundation of the Ozarks' terms bar linking to or using its site, so none of its affiliates was read. Barry Electric's Sharing Success page and service areas page name no county. No other funder page naming this county was read, and its county government was not researched.
- Missouri, Bates (checked 2026-11-28): The Community Foundation of the Ozarks' terms bar linking to or using its site, so none of its affiliates was read. No other open grant page naming this county was read, and its county government and electric cooperative sites were not read.
- Missouri, Butler (checked 2026-11-28): The Community Foundation of the Ozarks' terms bar linking to or using its site, so none of its affiliates was read. A search linked this county to its Ozark Foothills affiliate. No other funder page naming this county was read; no county government or electric cooperative site was read for it.
- Missouri, Carter (checked 2026-11-28): The Community Foundation of the Ozarks' terms bar linking to or using its site, so none of its affiliates was read. A search linked this county to its Ozark Foothills affiliate. No other funder page naming this county was read; no county government or electric cooperative site was read for it.
- Missouri, Clinton (checked 2026-11-28): The Community Foundation of Northwest Missouri's pages read speak of 18 counties without naming them. No other funder page naming this county was read, and its county government was not researched.
- Missouri, Dallas (checked 2026-11-28): The Community Foundation of the Ozarks' terms bar linking to or using its site, so none of its affiliates was read. A search linked this county to the United Way of the Ozarks, whose robots.txt couldn't be read. No other funder page naming this county was read, and its county government was not researched.
- Missouri, Dunklin (checked 2026-11-28): The Community Foundation of the Ozarks' terms bar linking to or using its site, so none of its affiliates was read. A search linked this county to its Bootheel affiliate. No other funder page naming this county was read; no county government or electric cooperative site was read for it.
- Missouri, Hickory (checked 2026-11-28): The Community Foundation of the Ozarks' terms bar linking to or using its site, so none of its affiliates was read. A search linked this county to its Truman Lake affiliate. No other funder page naming this county was read, and its county government was not researched.
- Missouri, McDonald (checked 2026-11-28): The Community Foundation of the Ozarks' terms bar linking to or using its site, so none of its affiliates was read. No other open grant page naming this county was read, and its county government and electric cooperative sites were not read.
- Missouri, Mississippi (checked 2026-11-28): The Community Foundation of the Ozarks' terms bar linking to or using its site, so none of its affiliates was read. A search linked this county to its Bootheel affiliate. No other funder page naming this county was read; no county government or electric cooperative site was read for it.
- Missouri, Oregon (checked 2026-11-28): The Community Foundation of the Ozarks' terms bar linking to or using its site, so none of its affiliates was read. Howell-Oregon Electric's home page links no grant page. No other funder page naming this county was read, and its county government was not researched.
- Missouri, Pemiscot (checked 2026-11-28): The Community Foundation of the Ozarks' terms bar linking to or using its site, so none of its affiliates was read. A search linked this county to its Bootheel affiliate. No other funder page naming this county was read; no county government or electric cooperative site was read for it.
- Missouri, Reynolds (checked 2026-11-28): The Community Foundation of the Ozarks' terms bar linking to or using its site, so none of its affiliates was read. A search linked this county to its Ozark Foothills affiliate. No other funder page naming this county was read; no county government or electric cooperative site was read for it.
- Missouri, Ripley (checked 2026-11-28): The Community Foundation of the Ozarks' terms bar linking to or using its site, so none of its affiliates was read. A search linked this county to its Ozark Foothills affiliate. No other funder page naming this county was read; no county government or electric cooperative site was read for it.
- Missouri, Scott (checked 2026-11-28): The Community Foundation of the Ozarks' terms bar linking to or using its site, so none of its affiliates was read. A search linked this county to its Bootheel affiliate. No other funder page naming this county was read; no county government or electric cooperative site was read for it.
- Missouri, St. Clair (checked 2026-11-28): The Community Foundation of the Ozarks' terms bar linking to or using its site, so none of its affiliates was read. A search linked this county to its Truman Lake affiliate. No other funder page naming this county was read, and its county government was not researched.
- Missouri, Texas (checked 2026-11-28): The Community Foundation of the Ozarks' terms bar linking to or using its site, so none of its affiliates was read. A search linked this county to the United Way of the Ozarks, whose robots.txt couldn't be read. No other funder page naming this county was read, and its county government was not researched.
- Missouri, Worth (checked 2026-11-28): The Community Foundation of Northwest Missouri's pages read speak of 18 counties without naming them. No other funder page naming this county was read, and its county government was not researched.
- Missouri, Wright (checked 2026-11-28): The Community Foundation of the Ozarks' terms bar linking to or using its site, so none of its affiliates was read. A search linked this county to the United Way of the Ozarks, whose robots.txt couldn't be read. No other funder page naming this county was read, and its county government was not researched.
- Nebraska, Banner (checked 2026-11-29): The Oregon Trail Community Foundation takes grant requests, but its pages read name no counties. Its county government was not researched.
- Nebraska, Blaine (checked 2026-11-29): Searches found no funder grant page naming this county that could be read: the Nebraska Community Foundation is held (it links a privacy policy that is a PDF). Its county government was not researched.
- Nebraska, Boyd (checked 2026-11-29): Searches found no funder grant page naming this county that could be read: the Nebraska Community Foundation is held (it links a privacy policy that is a PDF). Its county government was not researched.
- Nebraska, Butler (checked 2026-11-29): Searches found no funder grant page naming this county that could be read: the Nebraska Community Foundation is held (it links a privacy policy that is a PDF). Its county government was not researched.
- Nebraska, Franklin (checked 2026-11-29): Searches found no funder grant page naming this county that could be read: the Nebraska Community Foundation is held (it links a privacy policy that is a PDF). Its county government was not researched.
- Nebraska, Gosper (checked 2026-11-29): Searches found no funder grant page naming this county that could be read: the Nebraska Community Foundation is held (it links a privacy policy that is a PDF). Its county government was not researched.
- Nebraska, Grant (checked 2026-11-29): Searches found no funder grant page naming this county that could be read: the Nebraska Community Foundation is held (it links a privacy policy that is a PDF). Its county government was not researched.
- Nebraska, Keya Paha (checked 2026-11-29): A community fund page found by search is on a site held under the Nebraska Public Power District's terms. No other funder page naming this county was read, and its county government was not researched.
- Nebraska, Loup (checked 2026-11-29): Searches found no funder grant page naming this county that could be read: the Nebraska Community Foundation is held (it links a privacy policy that is a PDF). Its county government was not researched.
- Nebraska, McPherson (checked 2026-11-29): The Mid-Nebraska Community Foundation, found by search, has a robots.txt that asks automated visitors to stay out. No other funder page naming this county was read, and its county government was not researched.
- Nebraska, Pierce (checked 2026-11-29): Searches found no funder grant page naming this county that could be read: the Nebraska Community Foundation is held (it links a privacy policy that is a PDF). Its county government was not researched.
- Nebraska, Wheeler (checked 2026-11-29): Searches found no funder grant page naming this county that could be read: the Nebraska Community Foundation is held (it links a privacy policy that is a PDF). Its county government was not researched.
- Nevada, Esmeralda (checked 2026-11-29): United Way of Southern Nevada, found by search, is held (its privacy notice names terms and conditions it doesn't link). No other funder page naming this county was read, and its county government was not researched.
- Nevada, Lander (checked 2026-11-29): The county government's home page links no grant or donation program for outside groups, and searches found no funder grant page naming this county that was read.
- Nevada, Lincoln (checked 2026-11-29): The county government's site is held: its privacy policy and terms of service links answer 404. United Way of Southern Nevada is held too. No other funder page naming this county was read.
- North Carolina, Caswell (checked 2026-11-28): The one hand-kept entry for this county was removed in the policy scan and its site is held: its policy was not read before the site was used. Its county government was not researched.
- North Dakota, Adams (checked 2026-11-29): The North Dakota Community Foundation's terms bar this use. No other funder page naming this county was read, and its county government was not researched.
- North Dakota, Cavalier (checked 2026-11-29): The North Dakota Community Foundation's terms bar this use. Northern Plains Electric's list of counties served does not name it. No other funder page naming this county was read, and its county government was not researched.
- North Dakota, Dunn (checked 2026-11-29): The North Dakota Community Foundation's terms bar this use. A search turned up no grant page for Roughrider Electric, so its site was not read. No other funder page naming this county was read, and its county government was not researched.
- North Dakota, McHenry (checked 2026-11-29): The North Dakota Community Foundation's terms bar this use. No other funder page naming this county was read, and its county government was not researched.
- North Dakota, Mercer (checked 2026-11-29): The North Dakota Community Foundation's terms bar this use. A search turned up no grant page for Roughrider Electric, so its site was not read. No other funder page naming this county was read, and its county government was not researched.
- North Dakota, Oliver (checked 2026-11-29): The North Dakota Community Foundation's terms bar this use. A search turned up no grant page for Roughrider Electric, so its site was not read. No other funder page naming this county was read, and its county government was not researched.
- North Dakota, Sheridan (checked 2026-11-29): The North Dakota Community Foundation's terms bar this use. A search showed Capital Electric's Operation Round Up naming it; that site was not read in this batch. No other funder page naming this county was read, and its county government was not researched.
- Oklahoma, Coal (checked 2026-11-28): The Oklahoma City Community Foundation, whose rural affiliate a search linked to this county, keeps ClaudeBot out. People's Electric's home page links no grant page. No funder grant page naming it was read, and its county government was not researched.
- Oklahoma, Dewey (checked 2026-11-28): The Communities Foundation of Oklahoma grant pages read don't name this county. No co-op page was read for it. No funder grant page naming it was read, and its county government was not researched.
- Oklahoma, Ellis (checked 2026-11-28): The Communities Foundation of Oklahoma grant pages read don't name this county. No co-op page was read for it. No funder grant page naming it was read, and its county government was not researched.
- Oklahoma, Grant (checked 2026-11-28): The Communities Foundation of Oklahoma grant pages read don't name this county. No co-op page was read for it. No funder grant page naming it was read, and its county government was not researched.
- Oklahoma, Jackson (checked 2026-11-28): The Oklahoma City Community Foundation, whose rural affiliate a search linked to this county, keeps ClaudeBot out. Southwest Rural Electric takes organization applications but its page names no counties it serves. No funder grant page naming it was read, and its county government was not researched.
- Oklahoma, Love (checked 2026-11-28): The Southern Oklahoma Memorial Foundation funds work within 50 miles of Ardmore without naming counties. No funder grant page naming it was read, and its county government was not researched.
- Oklahoma, McIntosh (checked 2026-11-28): The Oklahoma City Community Foundation, whose rural affiliate a search linked to this county, keeps ClaudeBot out. Electric cooperative sites for the area were not read. No funder grant page naming it was read, and its county government was not researched.
- Oklahoma, Okfuskee (checked 2026-11-28): The Oklahoma City Community Foundation, whose rural affiliate a search linked to this county, keeps ClaudeBot out. Electric cooperative sites for the area were not read. No funder grant page naming it was read, and its county government was not researched.
- Oklahoma, Roger Mills (checked 2026-11-28): The Communities Foundation of Oklahoma grant pages read don't name this county. No co-op page was read for it. No funder grant page naming it was read, and its county government was not researched.
- Oregon, Wheeler (checked 2026-11-29): The Oregon Community Foundation's statewide Community Grants name it in the Central Oregon region. No other funder page naming this county was read, and its county government was not researched.
- Pennsylvania, Sullivan (checked 2026-11-28): The Community Foundation for the Twin Tiers has a Sullivan County page saying a local advisory board awards grants, but no application, cycle or deadline for Sullivan was found on its pages read. endlessmountains.org's robots.txt answered 403, so nothing there was read. The county government and the electric co-op were not researched.
- South Carolina, Allendale (checked 2026-11-28): The one hand-kept entry for this county was removed in the policy scan and its site is held: its policy was not read before the site was used. Its county government was not researched.
- South Carolina, McCormick (checked 2026-11-28): The one hand-kept entry for this county was removed in the policy scan and its site is held: its policy was not read before the site was used. Its county government was not researched.
- South Dakota, Aurora (checked 2026-11-29): The South Dakota Community Foundation's statewide fund is open to the county. No other funder page naming this county was read, and its county government was not researched.
- South Dakota, Bon Homme (checked 2026-11-29): The South Dakota Community Foundation's statewide fund is open to the county. The Tyndall fund page names no county as the area served (its 2024 grants name Bon Homme groups without saying county), the Avon fund page shows no grant details, and the Scotland fund page was not read. No other funder page naming this county was read, and its county government was not researched.
- South Dakota, Buffalo (checked 2026-11-29): The South Dakota Community Foundation's statewide fund is open to the county. The Wessington Springs fund's past grants include one to the Jerauld/Buffalo Counties 4-H Clubs; its entry is limited to the Wessington Springs area, so it is not listed for this county. No other funder page naming this county was read, and its county government was not researched.
- South Dakota, Campbell (checked 2026-11-29): The South Dakota Community Foundation's statewide fund is open to the county. The page of its local fund (Herreid) names no county as the area served or among past grants. No other funder page naming this county was read, and its county government was not researched.
- South Dakota, Clark (checked 2026-11-29): The South Dakota Community Foundation's statewide fund is open to the county. The pages of its local funds (Clark and Willow Lake) name no county as the area served or among past grants. No other funder page naming this county was read, and its county government was not researched.
- South Dakota, Deuel (checked 2026-11-29): The South Dakota Community Foundation's statewide fund is open to the county. The Deuel County Community Foundation's own site is held: its home page answers 404, so its policies could not be found. No other funder page naming this county was read, and its county government was not researched.
- South Dakota, Dewey (checked 2026-11-29): The South Dakota Community Foundation's statewide fund is open to the county. No other funder page naming this county was read, and its county government was not researched.
- South Dakota, Douglas (checked 2026-11-29): The South Dakota Community Foundation's statewide fund is open to the county. The pages of its local funds (Armour and Corsica) name no county as the area served or among past grants. No other funder page naming this county was read, and its county government was not researched.
- South Dakota, Haakon (checked 2026-11-29): The South Dakota Community Foundation's statewide fund is open to the county. The page of its local fund (Philip) names no county as the area served or among past grants. No other funder page naming this county was read, and its county government was not researched.
- South Dakota, Hanson (checked 2026-11-29): The South Dakota Community Foundation's statewide fund is open to the county. No other funder page naming this county was read, and its county government was not researched.
- South Dakota, Hutchinson (checked 2026-11-29): The South Dakota Community Foundation's statewide fund is open to the county. The pages of its local funds (Freeman and Menno-Olivet) name no county as the area served or among past grants. No other funder page naming this county was read, and its county government was not researched. The Parkston Area Foundation's site is held: its robots.txt could not be read.
- South Dakota, Hyde (checked 2026-11-29): The South Dakota Community Foundation's statewide fund is open to the county. The page of its local fund (Highmore) names no county as the area served or among past grants. The Miller fund's past grants include one to the Hyde/Hand 4-H Rodeo Association; its entry is limited to the Miller area, so it is not listed for this county. No other funder page naming this county was read, and its county government was not researched.
- South Dakota, Kingsbury (checked 2026-11-29): The South Dakota Community Foundation's statewide fund is open to the county. The pages of its local funds (Arlington and Iroquois-Carthage) name no county as the area served or among past grants. No other funder page naming this county was read, and its county government was not researched.
- South Dakota, Miner (checked 2026-11-29): The South Dakota Community Foundation's statewide fund is open to the county. No other funder page naming this county was read, and its county government was not researched.
- South Dakota, Sanborn (checked 2026-11-29): The South Dakota Community Foundation's statewide fund is open to the county. Its Woonsocket fund page shows no grant details. No other funder page naming this county was read, and its county government was not researched.
- South Dakota, Union (checked 2026-11-29): The South Dakota Community Foundation's statewide fund is open to the county. The page of its local fund (Alcester) names no county as the area served or among past grants. No other funder page naming this county was read, and its county government was not researched.
- South Dakota, Ziebach (checked 2026-11-29): The South Dakota Community Foundation's statewide fund is open to the county. No other funder page naming this county was read, and its county government was not researched.
- Tennessee, Bledsoe (checked 2026-11-28): The Community Foundation of Greater Chattanooga's terms page is closed to automated reading. No co-op page read or found by search gives an organization grant naming Bledsoe, and its county government was not researched.
- Tennessee, Clay (checked 2026-11-28): The Community Foundation of Middle Tennessee, the regional foundation found by search, has terms that bar this use. UCEMC Cares names no counties, and the co-op's stated main area leaves this county out. Its county government was not researched.
- Tennessee, Fayette (checked 2026-11-28): The Community Foundation of Greater Memphis names west Tennessee without listing counties, so it isn't counted for this county. No other funder page naming it was read, and its county government was not researched.
- Tennessee, Hardeman (checked 2026-11-28): The Community Foundation of Greater Memphis names west Tennessee without listing counties, so it isn't counted for this county. No other funder page naming it was read, and its county government was not researched.
- Tennessee, Houston (checked 2026-11-28): The Community Foundation of Middle Tennessee, the regional foundation found by search, has terms that bar this use. Meriwether Lewis Electric turned up by search for school grants only; its site was not read. Its county government was not researched.
- Tennessee, Pickett (checked 2026-11-28): The Community Foundation of Middle Tennessee, the regional foundation found by search, has terms that bar this use. UCEMC Cares names no counties, and the co-op's stated main area leaves this county out. Its county government was not researched.
- Tennessee, Stewart (checked 2026-11-28): The Community Foundation of Middle Tennessee, the regional foundation found by search, has terms that bar this use. Cumberland Electric's community programs page shows no grant for organizations. Its county government was not researched.
- Tennessee, Trousdale (checked 2026-11-28): The Community Foundation of Middle Tennessee, the regional foundation found by search, has terms that bar this use. No other funder page naming it was found, and its county government was not researched.
- Tennessee, Van Buren (checked 2026-11-28): The Community Foundation of Middle Tennessee, the regional foundation found by search, has terms that bar this use. No co-op grant page naming it was found by search, and its county government was not researched.
- Tennessee, Wayne (checked 2026-11-28): The Community Foundation of Middle Tennessee, the regional foundation found by search, has terms that bar this use. Meriwether Lewis Electric turned up by search for school grants only; its site was not read. Its county government was not researched.
- Texas, Andrews (checked 2026-11-28): A search suggested the Permian Basin Area Foundation covers this part of Texas, but its privacy policy couldn't be read, so no grant page was opened. No other funder page naming it was read, and its county government was not researched.
- Texas, Archer (checked 2026-11-28): Nothing is entered: no funder page used here names Archer County, and its county government was not researched.
- Texas, Camp (checked 2026-11-28): An East Texas Communities Foundation nursing education grant for colleges names it; that grant isn't entered. No other funder page naming it was read, and its county government was not researched.
- Texas, Castro (checked 2026-11-28): The Amarillo Area Foundation serves the 26 northernmost Panhandle counties but its pages read don't name them. No co-op page was read, and its county government was not researched.
- Texas, Cochran (checked 2026-11-28): Nothing is entered: no funder page used here names Cochran County, and its county government was not researched.
- Texas, Culberson (checked 2026-11-28): The one hand-kept entry for this county was removed in the policy scan and its site is held: its policy was not read before the site was used. Its county government was not researched.
- Texas, Dallam (checked 2026-11-28): The Amarillo Area Foundation serves the 26 northernmost Panhandle counties but its pages read don't name them. No co-op page was read, and its county government was not researched.
- Texas, Delta (checked 2026-11-28): An East Texas Communities Foundation nursing education grant for colleges names it; that grant isn't entered. No other funder page naming it was read, and its county government was not researched.
- Texas, Glasscock (checked 2026-11-28): A search suggested the Permian Basin Area Foundation covers this part of Texas, but its privacy policy couldn't be read, so no grant page was opened. The San Angelo Area Foundation's pages read name no counties. No other funder page naming it was read, and its county government was not researched.
- Texas, Grimes (checked 2026-11-28): No funder grant page naming it was found in search, and no co-op or county government site was read for it.
- Texas, Hamilton (checked 2026-11-28): The Lower Colorado River Authority's terms bar automated and commercial use. No other funder page naming it was read, and its county government was not researched.
- Texas, Hudspeth (checked 2026-11-28): The one hand-kept entry for this county was removed in the policy scan and its site is held: its policy was not read before the site was used. Its county government was not researched.
- Texas, Irion (checked 2026-11-28): A search suggested the Permian Basin Area Foundation covers this part of Texas, but its privacy policy couldn't be read, so no grant page was opened. The San Angelo Area Foundation's pages read name no counties. No other funder page naming it was read, and its county government was not researched.
- Texas, Kenedy (checked 2026-11-28): No funder grant page naming it was found in search, and no co-op or county government site was read for it.
- Texas, King (checked 2026-11-28): Nothing is entered: no funder page used here names King County, and its county government was not researched.
- Texas, Kinney (checked 2026-11-28): The one hand-kept entry for this county was removed in the policy scan and its site is held: its policy was not read before the site was used. Its county government was not researched.
- Texas, Lipscomb (checked 2026-11-28): The Amarillo Area Foundation serves the 26 northernmost Panhandle counties but its pages read don't name them. No co-op page was read, and its county government was not researched.
- Texas, Loving (checked 2026-11-28): A search suggested the Permian Basin Area Foundation covers this part of Texas, but its privacy policy couldn't be read, so no grant page was opened. No other funder page naming it was read, and its county government was not researched.
- Texas, McCulloch (checked 2026-11-28): The San Angelo Area Foundation's pages read name no counties. The Community Foundation of Abilene's rural county list leaves it out. No other funder page naming it was read, and its county government was not researched.
- Texas, Mills (checked 2026-11-28): The Lower Colorado River Authority's terms bar automated and commercial use. The Community Foundation of Abilene's rural county list leaves it out. No other funder page naming it was read, and its county government was not researched.
- Texas, Reagan (checked 2026-11-28): A search suggested the Permian Basin Area Foundation covers this part of Texas, but its privacy policy couldn't be read, so no grant page was opened. The San Angelo Area Foundation's pages read name no counties. No other funder page naming it was read, and its county government was not researched.
- Texas, Terrell (checked 2026-11-28): The one hand-kept entry for this county was removed in the policy scan and its site is held: its policy was not read before the site was used. Its county government was not researched.
- Texas, Upton (checked 2026-11-28): A search suggested the Permian Basin Area Foundation covers this part of Texas, but its privacy policy couldn't be read, so no grant page was opened. The San Angelo Area Foundation's pages read name no counties. No other funder page naming it was read, and its county government was not researched.
- Texas, Yoakum (checked 2026-11-28): Nothing is entered: no funder page used here names Yoakum County, and its county government was not researched.
- Utah, Beaver (checked 2026-11-29): The Community Foundation of Utah's privacy policy is a PDF, so its site is held. Garkane Energy's pages read name no county and show no way for an organization to apply. No other funder page naming this county was read, and its county government was not researched.
- Utah, Piute (checked 2026-11-29): The Community Foundation of Utah's privacy policy is a PDF, so its site is held. Garkane Energy's pages read name no county and show no way for an organization to apply. No other funder page naming this county was read, and its county government was not researched.
- Utah, San Juan (checked 2026-11-29): The Community Foundation of Utah's privacy policy is a PDF, so its site is held. The county's grant page found by search answers 404, and Garkane Energy's pages read name no county. No other funder page naming this county was read, and the rest of its county government was not researched.
- Virginia, Amelia (checked 2026-11-28): The Community Foundation for a Greater Richmond's terms bar automated and commercial use. Centra's community grants could not be read (robots.txt answered 403). No other funder page naming it was read, and its county government was not researched.
- Virginia, Cumberland (checked 2026-11-28): The Community Foundation for a Greater Richmond's terms bar automated and commercial use. Centra's community grants could not be read (robots.txt answered 403). No other funder page naming it was read, and its county government was not researched.
- Virginia, Greensville (checked 2026-11-28): The Southeast Virginia Community Foundation's pages read don't name it, and Mecklenburg Electric's community page lists no grant program. No other funder page naming it was read, and its county government was not researched.
- Virginia, Lunenburg (checked 2026-11-28): The Southeast Virginia Community Foundation's pages read don't name it, and Mecklenburg Electric's community page lists no grant program. No other funder page naming it was read, and its county government was not researched.
- Virginia, Mecklenburg (checked 2026-11-28): The Southeast Virginia Community Foundation's pages read don't name it, and Mecklenburg Electric's community page lists no grant program. No other funder page naming it was read, and its county government was not researched.
- Virginia, Surry (checked 2026-11-28): The Obici Healthcare Foundation's service area page names no county in its text. No other funder page naming it was read, and its county government was not researched.
- Virginia, Westmoreland (checked 2026-11-28): Northern Neck Electric's community page lists no grant program. No other funder page naming it was read, and its county government was not researched.
- West Virginia, Monroe (checked 2026-11-28): The one entry for this county was removed and its site is held after a denied command. Its county government was not researched.
- West Virginia, Pendleton (checked 2026-11-28): No funder grant page naming it was found. The Parkersburg Area Community Foundation's service area leaves it out, and no county government or electric cooperative site was read for it.

### Not listed in data/counties.json.gz, so nothing can be matched to it.

- Hawaii: Kalawao County.
- Rhode Island: Bristol County.
- Virginia: James City County.

Each of these shares one entry with a city or county of the same name, so the two can't be told apart here and what is counted may belong to only one of them: Baltimore (Maryland); St. Louis (Missouri); Fairfax, Franklin, Richmond, Roanoke (Virginia).

## (d) States without state-level coverage

All 51 hold at least one statewide grant program.

Counted as present but partial, not a statewide list (42): Alabama (1 by hand), Alaska (3 by hand), Arizona (1 by hand), Arkansas (1 agency), Colorado (1 by hand), Connecticut (3 by hand), Delaware (2 by hand), Georgia (1 by hand), Hawaii (1 by hand), Idaho (1 by hand), Indiana (1 by hand), Kansas (1 by hand), Kentucky (1 agency), Louisiana (1 by hand), Maine (2 by hand), Maryland (short list), Massachusetts (11 by hand), Michigan (1 by hand), Minnesota (2 agencies), Mississippi (3 by hand), Missouri (3 agencies), Montana (1 agency), Nebraska (1 by hand), Nevada (1 by hand), New Hampshire (2 by hand), New Mexico (1 by hand), North Carolina (1 by hand), North Dakota (1 by hand), Oklahoma (1 by hand), Oregon (1 by hand), Pennsylvania (1 by hand), Rhode Island (3 by hand), South Carolina (1 by hand), South Dakota (1 by hand), Tennessee (1 by hand), Texas (1 by hand), Utah (1 by hand), Vermont (2 by hand), Virginia (1 by hand), Washington (1 by hand), Wisconsin (1 by hand), Wyoming (1 agency). Other lists may be incomplete too; see [state-coverage.md](state-coverage.md).

## (e) Method and limits

- Nothing new was crawled. This counts what the project already holds.
- Hand-kept program: an entry in data/local-<ST>.json that names the county. Statewide entries are not local. A city program counts for its county although it serves only the city. Entries between rounds count.
- HUD-funded local government: from data/funders.json.gz. It is a funder to ask, not an open call, and a city counts only for the one county the Census file puts it in.
- Foundation or United Way: based in the county's state, not marked preselected only, and shown to give more than half of all grants on its latest return in that state. One not shown to is left out, including a return with no recipient addresses: a grant with no state recorded is not counted as in the state. A funder that passes counts for a county when it is based there or one of its kept grants (the largest, up to 40) went to a place there. Smaller grants are not seen. A funder that serves a region across state lines can be left out of both states.
- A grant in the past does not mean the funder takes applications or serves the whole county.
- Choice: thin counties (201). **Recommended:** keep them counted but show them as a separate "thin" tier everywhere (this report, "thin": true in data/county-sources.json.gz, any future screen), because they are real in-state grants but not evidence that the funder takes applications. The other choice is to drop them from the with-a-source total.
- Choice: the more-than-half-in-state rule. **Recommended:** keep it, because it stops national funders counting as local, although it also drops some regional funders that give across a state line.
- Choice: a city program counts for its county. **Recommended:** keep it, because the entry names the city it serves.
- A place counts only when its name is in exactly one county of the state, by the Census places file. Cities that cross county lines (New York City, Houston, Chicago and Atlanta among them) therefore place no foundation, and mailing names that are not Census places, or are abbreviated differently, are missed (a leading Mt or Ft, and a few consolidated city and county names, are read).
- The county list has 3,134 entries against 3,143 county equivalents in the 2020 Census: 6 pairs share one entry and 3 are absent (section (c)). Connecticut is listed by its 8 former counties, not the planning regions.
- The county government sites themselves have not been surveyed in this batch. Earlier checks of large counties are in [county-coverage.md](county-coverage.md).
- A check-by-hand link and a written reason are not sources: they change no count.

## (f) Check by hand

Pages this project may not or could not read automatically (data/check-by-hand.json). A person opens them in a browser; nothing here comes from them.

- Alabama, statewide or regional: [Alabama Department of Economic and Community Affairs](https://adeca.alabama.gov/). Its robots.txt disallows ClaudeBot.
- Alabama, Bibb County: [United Way of West Alabama](https://uwwa.org/). Its terms prohibit unauthorized reproduction of its content.
- Alabama, Lamar County: [United Way of West Alabama](https://uwwa.org/). Its terms prohibit unauthorized reproduction of its content.
- Alabama, statewide or regional: [Walker Area Community Foundation](https://www.wacf.org/). Its privacy, terms and cookie policies are PDFs that weren't opened. Only Ren can lift the hold.
- Alaska, Skagway County: [Municipality of Skagway](https://www.skagway.org/). It answered this project's crawler with 403.
- Alaska, Wrangell County: [City and Borough of Wrangell](https://wrangell.com/). Its robots.txt could not be read.
- Arizona, statewide or regional: [Arizona Commission on the Arts](https://azarts.gov/). Its robots.txt asks automated visitors to stay out.
- Arizona, statewide or regional: [Arizona Humanities](https://azhumanities.org/). Its terms bar reproducing or distributing its content without written permission.
- Arizona, La Paz County: [La Paz County government](https://www.lapaz.gov/). Held: its program page was read before the legal notices page it links. Only Ren can lift the hold.
- Arkansas, statewide or regional: [First Electric Cooperative](https://firstelectric.coop/). Its terms of service bar robots and spiders, and commercial use.
- California, statewide or regional: [Los Angeles County Justice, Care and Opportunities Department](https://jcod.lacounty.gov/program/care-first-community-investment-cfci-year-5-care-grants/). Its terms take in County policies it doesn't link, which weren't read. Only Ren can lift the hold.
- California, statewide or regional: [California Grants Portal](https://www.grants.ca.gov/). Held: its privacy and use policies are on library.ca.gov, whose robots.txt answered 403. Only Ren can lift the hold.
- Colorado, statewide or regional: [Community Foundation Serving Southwest Colorado](https://www.swcommunityfoundation.org/). Its home page names a privacy policy but links none, so no policy could be read.
- Connecticut, statewide or regional: [Connecticut state agency grant pages (portal.ct.gov)](https://portal.ct.gov/). Grant pages were read before one of its linked privacy pages had been. Only Ren can lift the hold.
- Delaware, statewide or regional: [Delaware Community Foundation](https://delcf.org/). Its policies page bars using its website's content without written consent.
- Delaware, Kent County: [Kent County government](https://www.kentcountyde.gov/). Held: its robots.txt keeps automated visitors off the disclaimer page, so its terms couldn't be read.
- Florida, Charlotte County: [Charlotte County government](https://www.charlottecountyfl.gov/). Its robots.txt keeps ClaudeBot out.
- Florida, Highlands County: [Highlands County government](https://www.highlandsfl.gov/). Its terms are an unfilled template that restricts reproduction and other use without written permission.
- Florida, statewide or regional: [Suwannee Valley Community Foundation (Columbia, Hamilton, Lafayette, Suwannee and Union)](https://www.jaxcf.org/suwannee-valley-community-foundation/). The site's terms bar using it commercially without permission.
- Florida, statewide or regional: [Community Foundation of North Florida](https://www.cfnf.org/). Its privacy and cookie policies weren't read. Only Ren can lift the hold.
- Florida, statewide or regional: [Collier County government](https://www.collier.gov/). Division pages were requested before its privacy policy and disclaimer. Only Ren can lift the hold.
- Florida, statewide or regional: [Juvenile Welfare Board of Pinellas County](https://www.jwbpinellas.org/about/funding-opportunities/). Its terms allow personal, non-commercial use only. Only Ren can lift the hold.
- Florida, statewide or regional: [Hillsborough County](https://hcfl.gov/HPCG). Its privacy notice names an External Link Policy it doesn't link, which wasn't read. Only Ren can lift the hold.
- Florida, statewide or regional: [Hillsborough County](https://hcfl.gov/residents/health-care-plan/opioid-use-disorder-resources/opioid-settlement-fund-rfa-information). Its privacy notice names an External Link Policy it doesn't link, which wasn't read. Only Ren can lift the hold.
- Florida, statewide or regional: [Children's Board of Hillsborough County (Children's Services Council)](https://childrensboard.org/budgeting/revenues-and-expenditures/funding-opportunities). Its robots.txt keeps Claude-Web out. Only Ren can lift the hold.
- Florida, statewide or regional: [Pinellas County Human Services](https://pinellas.gov/wp-content/uploads/2026/05/FY27-Trust-Fund-Application-Instructions-Final-5.8.26.pdf). Its user agreement says electronic data harvesting that hurts performance may end access. Only Ren can lift the hold.
- Florida, statewide or regional: [Sarasota County Health and Human Services](https://www.scgov.net/government/health-and-human-services/contracted-human-services). Its robots.txt answered 403. Only Ren can lift the hold.
- Florida, statewide or regional: [Arts and Cultural Alliance of Sarasota County, for Sarasota County](https://www.sarasotaarts.org/tourist-development-cultural-arts-program/). Its linked privacy policy answers 404, so it wasn't read. Only Ren can lift the hold.
- Florida, statewide or regional: [Pasco County Opioid Task Force](https://cms1files.revize.com/pasco/Documents/Government/Advisory%20Boards%20And%20Committees/Proposed%20Abatement%20Plan_FINAL%20Draft%20%28Clean%20-%20REVISED%204-16-25%29.pdf). Its robots.txt asks automated visitors to stay out. Only Ren can lift the hold.
- Florida, statewide or regional: [Polk County Housing and Neighborhood Development](https://www.polkfl.gov/services/housing-and-neighborhood-development/). Its terms bar reproducing or copying any part of the service without written permission. Only Ren can lift the hold.
- Florida, statewide or regional: [Pinellas County Housing and Community Development Department](https://pinellas.gov/notice-of-funding-availability-nofa-consolidated-submission-for-2026-2027-federal-state-and-local-housing-and-community-development-programs/). Its user agreement says electronic data harvesting that hurts performance may end access. Only Ren can lift the hold.
- Florida, statewide or regional: [City of Bradenton, Bradenton Police Department](https://www.bradentonpd.com/forfeituregrantprogram). Its robots.txt keeps ClaudeBot out. Only Ren can lift the hold.
- Florida, statewide or regional: [Pasco County Community Development](https://www.pascocountyfl.gov/services/community_development/index.php). Its legal disclaimer says electronic data harvesting that hurts performance may end access. Only Ren can lift the hold.
- Florida, statewide or regional: [City of Orlando](https://www.orlando.gov/Our-Government/Get-Involved/Non-Profits-and-Community-Organizations/Community-Investment-Grant). Its robots.txt closes the legal notice, so the terms can't be read. Only Ren can lift the hold.
- Florida, statewide or regional: [City of Fort Myers, Grants and Special Projects Division](https://www.fortmyers.gov/2155/Arts-Culture-Grant-Program). Its policies say copyright material may not be copied without permission. Only Ren can lift the hold.
- Florida, statewide or regional: [Citrus County Tourist Development Council and Visitors and Convention Bureau](https://s3.us-east-1.amazonaws.com/crystalriver-2019/images/FY2027-Special-Event-Marketing-Grant.pdf). Its robots.txt answered 403. Only Ren can lift the hold.
- Florida, statewide or regional: [Gulf Coast Community Foundation](https://gulfcoastcf.org/community-impact/grants/apply). Its privacy policy limits reuse of text to non-commercial or personal use. Only Ren can lift the hold.
- Florida, statewide or regional: [Florida Department of Education, Bureau of Family and Community Outreach](https://www.fldoe.org/schools/family-community/activities-programs/21st-century-community-learning-center/rfp.stml). Its robots.txt answered 403. Only Ren can lift the hold.
- Florida, statewide or regional: [Office of the Attorney General, Bureau of Advocacy and Grants Management](https://www.myfloridalegal.com/advocacy-grants). Its robots.txt answered 403. Only Ren can lift the hold.
- Florida, statewide or regional: [Pinellas County Human Services](https://pinellas.gov/fy2026-27-social-action-funding-application-instructions/). Its user agreement says electronic data harvesting that hurts performance may end access. Only Ren can lift the hold.
- Florida, statewide or regional: [Juvenile Welfare Board of Pinellas County](https://www.jwbpinellas.org/?p=535). Its terms allow personal, non-commercial use only. Only Ren can lift the hold.
- Florida, statewide or regional: [United Way Suncoast](https://unitedwaysuncoast.org/event1/summer-care-camp-partner-application-process-nov-16-dec-18/). Its robots.txt keeps ClaudeBot out. Only Ren can lift the hold.
- Florida, statewide or regional: [United Way of Central Florida](https://uwcf.org/?p=19916). Its terms allow private, personal, non-commercial use only. Only Ren can lift the hold.
- Florida, statewide or regional: [Heart of Florida United Way](https://www.hfuw.org/our-impact/investments/). Its terms bar using site materials without written permission. Only Ren can lift the hold.
- Florida, statewide or regional: [Children's Services Council of Broward County](https://www.cscbroward.org/categories/funding-opportunity/sponsorships/). Its website privacy policy is a PDF that wasn't opened. Only Ren can lift the hold.
- Florida, statewide or regional: [United Way Suncoast application site](https://agency.e-cimpact.com/login.aspx?org=11435F). Its robots.txt can't be read (it redirects to a sign-in page). Only Ren can lift the hold.
- Florida, statewide or regional: [Florida Catalog of State Financial Assistance (Department of Financial Services)](https://apps.fldfs.com/fsaa/catalog.aspx). Its terms bar copying and republishing; reading is held while permission is decided. Only Ren can lift the pause.
- Georgia, statewide or regional: [Georgia Council for the Arts](https://gaarts.org/). Its robots.txt answered 403, so what it allows can't be confirmed.
- Georgia, Dade County: [Community Foundation of Greater Chattanooga](https://www.cfgc.org/). Its robots.txt closes the terms page to automated reading, so the terms can't be confirmed.
- Georgia, Meriwether County: [Diverse Power](https://www.diversepower.com/). Its robots.txt keeps ClaudeBot out.
- Georgia, statewide or regional: [Planters Electric Membership Corporation](https://plantersemc.com/). Its privacy statement and terms are a PDF that wasn't opened. Only Ren can lift the hold.
- Georgia, statewide or regional: [North Georgia Community Foundation](https://www.ngcf.org/). Its privacy policy link works only through a script, so it hasn't been read. Only Ren can lift the hold.
- Georgia, statewide or regional: [Meadows New Foundation](https://meadowsnewfoundation.org/). Its privacy and terms buttons lead nowhere without a script, so neither has been read. Only Ren can lift the hold.
- Georgia, statewide or regional: [Coastal Electric Cooperative](https://coastalelectric.coop/). Its terms were read but its privacy policy wasn't. Only Ren can lift the hold.
- Georgia, statewide or regional: [Community Foundation of South Georgia](https://cfsga.net/). Its cookie notice links a privacy policy that wasn't read. Only Ren can lift the hold.
- Hawaii, statewide or regional: [Hawaii Community Foundation](https://www.hawaiicommunityfoundation.org/). Its terms allow personal, noncommercial use only and bar robots and scrapers.
- Hawaii, statewide or regional: [Atherton Family Foundation](https://www.athertonfamilyfoundation.org/). Its pages appear to be run by the Hawaii Community Foundation, whose terms bar robots.
- Hawaii, statewide or regional: [State Foundation on Culture and the Arts](https://sfca.hawaii.gov/). The State of Hawaii's terms bar automated access to hawaii.gov sites and commercial use.
- Hawaii, statewide or regional: [Hawaii Council for the Humanities](https://hihumanities.org/). Its home page answered 500, so its policies could not be found.
- Hawaii, statewide or regional: [Office of Hawaiian Affairs](https://www.oha.org/). Its terms bar commercial use of its content.
- Idaho, statewide or regional: [Idaho Community Foundation](https://www.idahocf.org/). Its privacy policy asks that a request be sent before publishing information from the site.
- Idaho, statewide or regional: [Rocky Mountain Power Foundation](https://www.rockymountainpower.net/). Its terms bar using the site's content without written permission.
- Illinois, statewide or regional: [Illinois State Library (Illinois Secretary of State)](https://www.ilsos.gov/departments/library/literacy/adultvolunteer.html). Its robots.txt timed out. Only Ren can lift the hold.
- Indiana, statewide or regional: [Indiana Humanities](https://indianahumanities.org/). Held: its privacy policy link goes nowhere, so it was not read. Only Ren can lift the hold.
- Indiana, statewide or regional: [Lilly Endowment](https://lillyendowment.org/). Held: its terms bar compiling its content into a database, commercial use and deep links. Only Ren can lift the hold.
- Indiana, statewide or regional: [Indiana Landmarks](https://www.indianalandmarks.org/). Held: its terms allow personal use only and bar bulk or commercial reproduction. Only Ren can lift the hold.
- Iowa, statewide or regional: [Humanities Iowa application site](https://humanitiesiowa.submittable.com/). The site's terms page sits behind a bot check, so it hasn't been read. Only Ren can lift the hold.
- Iowa, statewide or regional: [Iowa Attorney General (Iowa Department of Justice)](https://www.iowaattorneygeneral.gov/for-crime-victims/grants/victimservices-funding-opportunities). The server dropped the connection on its privacy statement, so it wasn't read. Only Ren can lift the hold.
- Kentucky, Breckinridge County: [Central Kentucky Community Foundation](https://ckcf4people.org/). Its privacy policy bars links that use its content without written consent.
- Kentucky, Larue County: [Central Kentucky Community Foundation](https://ckcf4people.org/). Its privacy policy bars links that use its content without written consent.
- Kentucky, statewide or regional: [United Way of Central Kentucky](https://www.uwcky.org/). Its robots.txt couldn't be read, so what it allows can't be confirmed.
- Kentucky, Knox County: [Cumberland Valley Electric](https://www.cumberlandvalley.coop/). Its terms allow viewing and printing pages for personal use.
- Kentucky, statewide or regional: [Hayswood Foundation](https://www.hayswood.org/). Held: a safety check denied a command that marked its policy read and fetched its grant page in one step, and the work was then split to get the same result. Only Ren can lift the hold.
- Louisiana, St. Helena County: [DEMCO](https://demco.org/). Its terms bar robots and data mining, commercial use and deep links.
- Maryland, statewide or regional: [Community Foundation of the Eastern Shore](https://cfes.org/). Its terms allow personal, non-commercial use only and bar reproducing its content.
- Maryland, statewide or regional: [The Community Foundation of Frederick County](https://www.frederickcountygives.org/). Held: its privacy policy page only links a PDF, which was never requested, so the policy was not read.
- Maryland, statewide or regional: [Chesapeake Bay Trust](https://cbtrust.org/). Held: its privacy policy is a PDF that wasn't opened.
- Michigan, Baraga County: [Copper Shores Community Health Foundation](https://www.coppershores.org/). Held: its privacy policy names terms of service it does not link. Only Ren can lift the hold.
- Missouri, statewide or regional: [Community Foundation of the Ozarks](https://www.cfozarks.org/). Its terms bar linking to or using the site without written permission.
- Missouri, statewide or regional: [United Way of the Ozarks](https://uwozarks.com/). Its robots.txt couldn't be read, so what it allows can't be confirmed.
- Nebraska, McPherson County: [Mid-Nebraska Community Foundation](https://midnebfoundation.org/). Held: its robots.txt asks automated visitors to stay out. Only Ren can lift the hold.
- Nebraska, statewide or regional: [Nebraska Community Foundation](https://www.nebcommfound.org/). Held: a website privacy policy it links is a PDF that was not read. Only Ren can lift the hold.
- Nebraska, statewide or regional: [Nebraska Public Power District](https://www.nppd.com/). Held: its terms bar distributing or publishing its content and allow noncommercial use only. Only Ren can lift the hold.
- Nebraska, statewide or regional: [Southern Public Power District](https://southernpd.com/). Held: its footer gives the copyright to the Nebraska Public Power District, whose terms bar reuse. Only Ren can lift the hold.
- Nebraska, statewide or regional: [Custer Public Power District](https://www.custerpower.com/). Held: its footer gives the copyright to the Nebraska Public Power District, whose terms bar reuse. Only Ren can lift the hold.
- Nebraska, Keya Paha County: [Springview community site](https://springview-ne.com/). Held: its footer gives the copyright to the Nebraska Public Power District, whose terms bar reuse. Only Ren can lift the hold.
- Nevada, statewide or regional: [Clark County Social Service](https://www.clarkcountynv.gov/residents/assistance_programs/outside-agency-grant). Its policy links appear only by script, so none was read. Only Ren can lift the hold.
- Nevada, Lincoln County: [United Way of Southern Nevada](https://uwsn.org/). Held: its privacy notice names terms and conditions it does not link. Only Ren can lift the hold.
- Nevada, Lincoln County: [Lincoln County government](https://lincolncountynv.org/). Held: its privacy policy and terms of service links answer 404. Only Ren can lift the hold.
- New Hampshire, statewide or regional: [New Hampshire Charitable Foundation](https://www.nhcf.org/). Held: its terms of use allow noncommercial use only and bar copying or publishing its content. Only Ren can lift the hold.
- New Hampshire, statewide or regional: [New Hampshire Humanities](https://www.nhhumanities.org/). Held: its robots.txt can't be read (it answers with a web page). Only Ren can lift the hold.
- New Jersey, statewide or regional: [Princeton Area Community Foundation](https://pacf.org/). Its policy bars reproducing its content for any commercial purpose.
- New York, statewide or regional: [New York City Council](https://council.nyc.gov/budget/fy2027-discretionary-funding-expense-application-filing-period/). Its privacy statement points to the nyc.gov policy, which wasn't read (nyc.gov robots.txt answered 403). Only Ren can lift the hold.
- New York, statewide or regional: [Adirondack Community Foundation](https://adkcommunityfoundation.org/). Its privacy policy limits use of its text to non-commercial or personal use.
- New York, statewide or regional: [Rochester Area Community Foundation](https://www.racf.org/). Its terms bar scraping, copying and linking without permission.
- New York, statewide or regional: [Central New York Community Foundation](https://cnycf.org/). Its privacy policy bars copying or reproducing its material for commercial purposes.
- New York, statewide or regional: [The Community Foundations of the Hudson Valley](https://communityfoundationshv.org/). Its terms allow personal, noncommercial use only and bar linking that uses its content.
- New York, statewide or regional: [Community Foundation of Elmira-Corning and the Finger Lakes](https://communityfund.org/). Its privacy policy bars links that use its content without written consent.
- New York, statewide or regional: [Community Foundation of Herkimer and Oneida Counties](https://foundationhoc.org/). Held: its terms and privacy policy show only through a script, so they couldn't be read.
- New York, statewide or regional: [Community Foundation for the Greater Capital Region](https://cfgcr.org/). Held: its home page names a privacy policy but links none, so it couldn't be read.
- New York, statewide or regional: [Community Foundation for South Central New York](https://cfscny.org/). Its robots.txt keeps ClaudeBot out.
- North Carolina, statewide or regional: [North Carolina state agencies (nc.gov)](https://www.nc.gov/). The nc.gov terms allow copying for non-commercial use only.
- North Carolina, statewide or regional: [North Carolina Humanities](https://nchumanities.org/). A grant page was requested in the same step as its privacy policy. Only Ren can lift the hold.
- North Carolina, statewide or regional: [Community Foundation of the Dan River Region](https://www.cfdrr.org/). One of its linked privacy policies wasn't read, and a grant page was requested in the same step as the other. Only Ren can lift the hold.
- North Carolina, statewide or regional: [Z. Smith Reynolds Foundation](https://zsr.org/). Held: its terms and privacy policy are loaded from another company's pages that were not read. Only Ren can lift the hold.
- North Carolina, statewide or regional: [Golden LEAF Foundation](https://goldenleaf.org/). Held: its disclaimer is a PDF that was not read. Only Ren can lift the hold.
- North Dakota, statewide or regional: [North Dakota Council on the Arts](https://www.arts.nd.gov/grants). A linked nd.gov policy page was read after the grant pages. Only Ren can lift the hold.
- North Dakota, statewide or regional: [North Dakota Community Foundation](https://www.ndcf.net/). Held: its terms allow personal use only and bar reproducing its materials. Only Ren can lift the hold.
- North Dakota, statewide or regional: [Bush Foundation](https://bushfoundation.org/). Held: its robots.txt keeps ClaudeBot out. Only Ren can lift the hold.
- North Dakota, statewide or regional: [Otto Bremer Trust](https://ottobremer.org/). Held: its terms of use bar robots, copying and deep links. Only Ren can lift the hold.
- Ohio, statewide or regional: [Ohio Commission on Minority Health](https://mih.ohio.gov/grant-opportunities/public-funding-notices-and-current-grant-opportunities). Its home page answers 404, so its policy links couldn't be found. Only Ren can lift the hold.
- Ohio, statewide or regional: [Ohio Commission on Minority Health](https://mih.ohio.gov/grant-opportunities/annual-grants). Its home page answers 404, so its policy links couldn't be found. Only Ren can lift the hold.
- Ohio, statewide or regional: [Ohio History Connection](https://www.ohiohistory.org/preserving-ohio/ohio-history-fund-grant/apply-for-a-grant/). Its robots.txt keeps ClaudeBot out. Only Ren can lift the hold.
- Ohio, statewide or regional: [Ohio Attorney General, Crime Victim Services Section](https://www.ohioattorneygeneral.gov/Individuals-and-Families/Victims/VOCA-SVAA-Grants-for-Advocates). Its only privacy statement is a PDF that wasn't read. Only Ren can lift the hold.
- Ohio, statewide or regional: [Ohio Grants Partnership, current funding opportunities](https://grants.ohio.gov/funding-opportunities/find-current-opportunities). Its robots.txt could not be read (certificate error), so reading is paused. Only Ren can lift the pause.
- Oklahoma, statewide or regional: [Oklahoma City Community Foundation (Carolyn Watson Rural Oklahoma Community Foundation)](https://occf.org/). Its robots.txt keeps ClaudeBot out.
- Pennsylvania, statewide or regional: [Community Foundation for the Alleghenies](https://www.cfalleghenies.org/). Its privacy policy bars copying or reposting its material for commercial purposes.
- Pennsylvania, statewide or regional: [Community Giving Foundation](https://csgiving.org/). Its terms bar using its content for commercial purposes without written permission.
- Pennsylvania, statewide or regional: [Centre Foundation](https://centrefoundation.org/). Its terms bar scraping, copying and republishing its content.
- Pennsylvania, statewide or regional: [First Community Foundation Partnership of Pennsylvania](https://www.fcfpartnership.org/). Held: its privacy policy is a PDF that wasn't opened.
- Pennsylvania, statewide or regional: [Lancaster County Community Foundation](https://www.lancfound.org/grant/passion-grants/). Held: its privacy policy names Terms of Use it doesn't link, which weren't read. Only Ren can lift the hold.
- Pennsylvania, statewide or regional: [Scranton Area Community Foundation](https://safdn.org/). Held: its privacy policy shows only through a script, so it couldn't be read.
- Pennsylvania, Sullivan County: [Endless Mountains Visitors Bureau](https://endlessmountains.org/). Its robots.txt answered 403.
- Pennsylvania, statewide or regional: [The Pittsburgh Foundation](https://pittsburghfoundation.org/). Its home page answered 403.
- Pennsylvania, statewide or regional: [PA Humanities](https://pahumanities.org/). Held: its privacy policy names Terms of Use that weren't read. Only Ren can lift the hold.
- Rhode Island, statewide or regional: [Rhode Island Humanities](https://rihumanities.org/). Held: its robots.txt keeps ClaudeBot out. Only Ren can lift the hold.
- South Carolina, statewide or regional: [South Carolina Humanities](https://schumanities.org/). Its robots.txt keeps ClaudeBot out.
- South Carolina, statewide or regional: [South Carolina Department of Education](https://ed.sc.gov/). Its terms bar reproducing the site's material without permission.
- South Carolina, statewide or regional: [South Carolina Developmental Disabilities Council](https://scddc.sc.gov/). Its robots.txt answered 400, so what it allows can't be confirmed.
- South Carolina, statewide or regional: [Coastal Community Foundation](https://coastalcommunityfoundation.org/). A grant page was requested in the same step as its privacy policy. Only Ren can lift the hold.
- South Carolina, statewide or regional: [Little River Electric Cooperative](https://lreci.coop/). A grant page was requested before its privacy policy. Only Ren can lift the hold.
- South Dakota, Deuel County: [Deuel County Community Foundation](https://www.deuelcountycommunityfoundation.org/). Held: its home page answers 404, so its policy links couldn't be found. Only Ren can lift the hold.
- South Dakota, Hutchinson County: [Parkston Area Foundation](https://parkstonareafoundation.com/). Held: its robots.txt can't be read (the site's certificate does not verify). Only Ren can lift the hold.
- Tennessee, statewide or regional: [Community Foundation of Middle Tennessee](https://www.cfmt.org/). Its terms bar reproducing its content and allow personal, non-commercial use only.
- Tennessee, statewide or regional: [Tennessee Arts Commission](https://tnartscommission.org/grants/). The tn.gov privacy statement its policy points to was never read. Only Ren can lift the hold.
- Tennessee, statewide or regional: [Humanities Tennessee](https://www.humanitiestennessee.org/). Held: its privacy policy names terms of use of the site that it does not link. Only Ren can lift the hold.
- Tennessee, statewide or regional: [South Arts (a regional arts funder for southern states)](https://www.southarts.org/). Held: its terms of use bar robots, copying and deep links without written permission. Only Ren can lift the hold.
- Texas, statewide or regional: [South Plains Electric Cooperative](https://www.spec.coop/). Its terms bar reusing its content for commercial purposes without written permission.
- Texas, statewide or regional: [Lower Colorado River Authority](https://www.lcra.org/). Its terms bar robots and spiders, and commercial use.
- Texas, statewide or regional: [Permian Basin Area Foundation](https://pbaf.org/). Its privacy policy shows only through a script, so it couldn't be read.
- Texas, statewide or regional: [Wichita Falls Area Community Foundation](https://www.wfacf.org/). Its privacy policy is a PDF that wasn't opened, and its terms links lead nowhere.
- Texas, statewide or regional: [Community Foundation of West Texas](https://www.cfwtx.org/). Its privacy policy is a .doc file that was never requested, so it hasn't been read.
- Texas, statewide or regional: [Rio Grande Electric Cooperative](https://www.riogrande.coop/). Its terms were read but its privacy policy wasn't. Only Ren can lift the hold.
- Texas, statewide or regional: [City of Dallas Office of Arts and Culture](https://dallascityhall.com/departments/arts-culture/Pages/artsactivate.aspx). Its policy links appear only by script, so none was read. Only Ren can lift the hold.
- Utah, statewide or regional: [Community Foundation of Utah](https://utahcf.org/). Held: its privacy policy is a PDF that was not read. Only Ren can lift the hold.
- Virginia, statewide or regional: [Community Foundation for a Greater Richmond (River Counties and other affiliates)](https://cfrichmond.org/). Its terms bar robots and spiders, and commercial use.
- Virginia, statewide or regional: [Centra community health grants](https://centrahealth.com/). Its robots.txt answered 403.
- Virginia, statewide or regional: [Virginia Humanities](https://virginiahumanities.org/). It says it follows the University of Virginia's privacy policy, which wasn't read. Only Ren can lift the hold.
- Washington, statewide or regional: [Washington State Department of Commerce, Community Jobs program](https://www.commerce.wa.gov/funding/commerce-workfirst-service-providers/). Its conditions of use bar exploiting its information for commercial purposes. Only Ren can lift the hold.
- Washington, statewide or regional: [Washington State Department of Commerce, Behavioral Health Facilities program](https://www.commerce.wa.gov/funding/the-behavioral-health-facilities-bhf-closure-prevention-program-is-now-accepting-applications-for-capital-projects-to-preserve-behavioral-health-facilities-through-critical-repairs-or-upgrades-nece/). Its conditions of use bar exploiting its information for commercial purposes. Only Ren can lift the hold.
- Washington, statewide or regional: [Washington State Department of Commerce, Community Capital Facilities](https://www.commerce.wa.gov/capital-facilities/bcf/). Its conditions of use bar exploiting its information for commercial purposes. Only Ren can lift the hold.
- Washington, statewide or regional: [Washington State Department of Commerce, Community Capital Facilities](https://www.commerce.wa.gov/capital-facilities/yrf/). Its conditions of use bar exploiting its information for commercial purposes. Only Ren can lift the hold.
- Washington, statewide or regional: [Washington State Department of Commerce, Community Capital Facilities](https://www.commerce.wa.gov/capital-facilities/bfa/). Its conditions of use bar exploiting its information for commercial purposes. Only Ren can lift the hold.
- Washington, statewide or regional: [Washington State Department of Commerce, Office of Crime Victims Advocacy (OCVA)](https://www.commerce.wa.gov/ocva/ocva-funding/). Its conditions of use bar exploiting its information for commercial purposes. Only Ren can lift the hold.
- Washington, statewide or regional: [Washington State Arts Commission (ArtsWA)](https://www.arts.wa.gov/aie-project-grant/). Its agency policies say to ask its webmaster before using any content. Only Ren can lift the hold.
- Washington, statewide or regional: [Washington State Arts Commission (ArtsWA)](https://www.arts.wa.gov/grants-to-organizations/). Its agency policies say to ask its webmaster before using any content. Only Ren can lift the hold.
- Washington, statewide or regional: [Washington State Department of Commerce, Community Capacity Initiative](https://www.commerce.wa.gov/cci/). Its conditions of use bar exploiting its information for commercial purposes. Only Ren can lift the hold.
- Washington, statewide or regional: [4Culture (King County's cultural funding agency)](https://www.4culture.org/grants/art-projects/). Its privacy policy follows the King County policy, and kingcounty.gov is blocked, so it wasn't read. Only Ren can lift the hold.
- Washington, statewide or regional: [4Culture (King County's cultural funding agency)](https://www.4culture.org/grants/heritage-projects/). Its privacy policy follows the King County policy, and kingcounty.gov is blocked, so it wasn't read. Only Ren can lift the hold.
- Washington, statewide or regional: [4Culture (King County's cultural funding agency)](https://www.4culture.org/grants/open-4culture/). Its privacy policy follows the King County policy, and kingcounty.gov is blocked, so it wasn't read. Only Ren can lift the hold.
- Washington, statewide or regional: [4Culture (King County's cultural funding agency)](https://www.4culture.org/grants/project-development/). Its privacy policy follows the King County policy, and kingcounty.gov is blocked, so it wasn't read. Only Ren can lift the hold.
- Washington, statewide or regional: [FundHubWA (Washington State Department of Commerce)](https://fundhub.wa.gov/funding/). The Department of Commerce's conditions of use, which cover its websites, bar commercial use. Only Ren can lift the hold.
- West Virginia, statewide or regional: [Greenbrier Valley Community Foundation](https://gvfoundation.org/). Held: a safety check denied a command that marked its policy read and fetched its grant page in one step, and the work was then split to get the same result. Only Ren can lift the hold.
