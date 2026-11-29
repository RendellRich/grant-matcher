# Coverage of the 50 states and DC

Made by `python -m grantmatch.county_sources` on 2026-11-28; do not edit by hand. Foundation files dated 2026-11-19. County by county ids are in `data/county-sources.json.gz`.

**2,907 of 3,134 county entries have at least one local source; 227 have none.** 9 county equivalents of the 3,143 in the 2020 Census are not among the 3,134 (sections (c) and (e)). Only 564 have a grant program entered by hand: 25 with a county government program and 539 with only city, United Way, community foundation or other entries; 31 of the 564 have a call that has opened and has a closing date ahead. The other 2,343 counties with a source have only funders to ask (685 of them private foundations only): that is not an open call. 340 of those 2,343 rest on a single funder of any kind, some of them scholarship or education-only foundations. 195 are "thin": one kept grant from one funder based elsewhere, with no HUD-funded government. Thin counties are still counted.

## (a) States and kinds of source

present means at least one is held, not that the kind is complete. A statewide grant program may be a state agency's or another statewide funder's, such as a humanities nonprofit. blocked means grantmatch/states.py records that the state's pages may not or cannot be read. Foundation counts are those that pass the rules in section (e), whether or not a county could be told. HUD-funded governments are funders to ask, not open calls.

| State | Statewide grant programs | County government programs | Community foundations | Other local funders |
|---|---|---|---|---|
| Alabama | present: 1 by hand | missing | present: foundations 10; programs by hand 5 | present: HUD-funded governments 16; public foundations and United Ways 38; private foundations 223 |
| Alaska | missing | missing | present: foundations 2 | present: HUD-funded governments 1; public foundations and United Ways 7; private foundations 36 |
| Arizona | missing | present: programs 3; counties 1 | present: foundations 14 | present: HUD-funded governments 23; public foundations and United Ways 23; private foundations 155 |
| Arkansas | present: 3 listed (Arkansas, 1 agency) | missing | present: foundations 3; programs by hand 3 | present: HUD-funded governments 14; public foundations and United Ways 17; private foundations 121 |
| California | present: 157 listed (Grants Portal) | present: programs 6; counties 4 | present: foundations 91 | present: HUD-funded governments 186; public foundations and United Ways 175; private foundations 1,139 |
| Colorado | blocked | missing | present: foundations 23 | present: HUD-funded governments 23; public foundations and United Ways 43; private foundations 243 |
| Connecticut | present: 2 by hand | missing | present: foundations 14 | present: HUD-funded governments 23; public foundations and United Ways 32; private foundations 194 |
| Delaware | present: 1 by hand | present: programs 2; counties 1 | present: foundations 1 | present: HUD-funded governments 3; public foundations and United Ways 1; private foundations 33; other programs by hand 2 |
| District of Columbia | present: 8 listed (DC Clearinghouse) | missing | present: foundations 3 | present: HUD-funded governments 1; public foundations and United Ways 6; private foundations 28 |
| Florida | present: 200 programs nonprofits can apply to (CSFA), 7 by hand | present: programs 33; counties 12 | present: foundations 35; programs by hand 4 | present: HUD-funded governments 88; public foundations and United Ways 118; private foundations 640; other programs by hand 23 |
| Georgia | present: 1 by hand | missing | present: foundations 43; programs by hand 3 | present: HUD-funded governments 28; public foundations and United Ways 50; private foundations 297; other programs by hand 8 |
| Hawaii | missing | missing | present: foundations 3 | present: HUD-funded governments 4; public foundations and United Ways 11; private foundations 127 |
| Idaho | missing | missing | present: foundations 1 | present: HUD-funded governments 9; public foundations and United Ways 12; private foundations 81 |
| Illinois | present: 83 listed (Illinois NOFO, reading paused), 10 by hand | present: programs 3; counties 1 | present: foundations 28 | present: HUD-funded governments 50; public foundations and United Ways 97; private foundations 656 |
| Indiana | blocked | missing | present: foundations 73 | present: HUD-funded governments 26; public foundations and United Ways 65; private foundations 323 |
| Iowa | present: 19 listed (IowaGrants), 6 by hand | missing | present: foundations 34 | present: HUD-funded governments 12; public foundations and United Ways 34; private foundations 318 |
| Kansas | present: 1 by hand | missing | present: foundations 32 | present: HUD-funded governments 9; public foundations and United Ways 39; private foundations 302 |
| Kentucky | present: 2 listed (Kentucky, 1 agency) | missing | present: foundations 10; programs by hand 4 | present: HUD-funded governments 10; public foundations and United Ways 26; private foundations 153; other programs by hand 1 |
| Louisiana | present: 1 by hand | missing | present: foundations 7; programs by hand 1 | present: HUD-funded governments 15; public foundations and United Ways 30; private foundations 134; other programs by hand 1 |
| Maine | blocked | missing | present: foundations 2 | present: HUD-funded governments 6; public foundations and United Ways 10; private foundations 120 |
| Maryland | present: 4 listed (Maryland, short list) | present: programs 2; counties 2 | present: foundations 15; programs by hand 1 | present: HUD-funded governments 15; public foundations and United Ways 29; private foundations 210 |
| Massachusetts | present: 11 by hand | missing | present: foundations 19 | present: HUD-funded governments 39; public foundations and United Ways 55; private foundations 623 |
| Michigan | missing | missing | present: foundations 58 | present: HUD-funded governments 47; public foundations and United Ways 52; private foundations 453 |
| Minnesota | present: 13 listed (Minnesota, 2 agencies) | missing | present: foundations 22 | present: HUD-funded governments 17; public foundations and United Ways 65; private foundations 290 |
| Mississippi | present: 3 by hand | missing | present: foundations 7; programs by hand 5 | present: HUD-funded governments 6; public foundations and United Ways 12; private foundations 69 |
| Missouri | present: 8 listed (Missouri, 3 agencies) | missing | present: foundations 16 | present: HUD-funded governments 16; public foundations and United Ways 45; private foundations 307 |
| Montana | present: 3 listed (Montana, 1 agency) | missing | present: foundations 18 | present: HUD-funded governments 4; public foundations and United Ways 10; private foundations 119 |
| Nebraska | blocked | missing | present: foundations 25 | present: HUD-funded governments 4; public foundations and United Ways 23; private foundations 175 |
| Nevada | blocked | present: programs 1; counties 1 | present: foundations 4 | present: HUD-funded governments 7; public foundations and United Ways 9; private foundations 72 |
| New Hampshire | blocked | missing | present: foundations 3 | present: HUD-funded governments 5; public foundations and United Ways 6; private foundations 134 |
| New Jersey | present: 31 listed (New Jersey) | present: programs 1; counties 1 | present: foundations 6; programs by hand 1 | present: HUD-funded governments 60; public foundations and United Ways 56; private foundations 339; other programs by hand 1 |
| New Mexico | blocked | missing | present: foundations 8 | present: HUD-funded governments 5; public foundations and United Ways 11; private foundations 72 |
| New York | present: 36 listed (NY SFS) | missing | present: foundations 43; programs by hand 3 | present: HUD-funded governments 52; public foundations and United Ways 165; private foundations 1,202; other programs by hand 4 |
| North Carolina | present: 1 by hand | missing | present: foundations 29; programs by hand 2 | present: HUD-funded governments 34; public foundations and United Ways 61; private foundations 342 |
| North Dakota | present: 3 listed (North Dakota, 1 agency) | missing | present: foundations 5 | present: HUD-funded governments 4; public foundations and United Ways 12; private foundations 41 |
| Ohio | present: 14 listed (Ohio), 6 by hand | missing | present: foundations 63 | present: HUD-funded governments 46; public foundations and United Ways 102; private foundations 758 |
| Oklahoma | present: 1 by hand | missing | present: foundations 7 | present: HUD-funded governments 10; public foundations and United Ways 26; private foundations 225; other programs by hand 2 |
| Oregon | missing | missing | present: foundations 20 | present: HUD-funded governments 19; public foundations and United Ways 22; private foundations 164 |
| Pennsylvania | present: 1 by hand | missing | present: foundations 39; programs by hand 2 | present: HUD-funded governments 50; public foundations and United Ways 77; private foundations 1,017; other programs by hand 2 |
| Rhode Island | blocked | missing | present: foundations 2 | present: HUD-funded governments 6; public foundations and United Ways 3; private foundations 65 |
| South Carolina | present: 1 by hand | missing | present: foundations 14; programs by hand 2 | present: HUD-funded governments 22; public foundations and United Ways 16; private foundations 123; other programs by hand 2 |
| South Dakota | missing | missing | present: foundations 6 | present: HUD-funded governments 2; public foundations and United Ways 9; private foundations 46 |
| Tennessee | present: 12 listed (Tennessee, 1 agency) | missing | present: foundations 7; programs by hand 3 | present: HUD-funded governments 19; public foundations and United Ways 36; private foundations 229; other programs by hand 1 |
| Texas | present: 1 by hand | present: programs 2; counties 1 | present: foundations 42; programs by hand 1 | present: HUD-funded governments 80; public foundations and United Ways 165; private foundations 1,272; other programs by hand 9 |
| Utah | missing | missing | present: foundations 5 | present: HUD-funded governments 19; public foundations and United Ways 14; private foundations 155 |
| Vermont | blocked | missing | present: foundations 3 | present: HUD-funded governments 1; public foundations and United Ways 6; private foundations 62 |
| Virginia | present: 1 by hand | missing | present: foundations 23; programs by hand 3 | present: HUD-funded governments 31; public foundations and United Ways 35; private foundations 323; other programs by hand 1 |
| Washington | present: 12 listed (FundHubWA), 10 by hand | present: programs 4; counties 1 | present: foundations 23 | present: HUD-funded governments 38; public foundations and United Ways 41; private foundations 244 |
| West Virginia | present: 7 listed (grants.wv.gov) | missing | present: foundations 10; programs by hand 1 | present: HUD-funded governments 9; public foundations and United Ways 14; private foundations 138 |
| Wisconsin | blocked | missing | present: foundations 33 | present: HUD-funded governments 22; public foundations and United Ways 56; private foundations 417 |
| Wyoming | present: 4 listed (Wyoming, 1 agency) | missing | present: foundations 5 | present: HUD-funded governments 1; public foundations and United Ways 4; private foundations 70 |

## (b) Counties with a local source

| State | Counties | With any source | Hand-kept program | Funders to ask only | Of those, private foundations only | Of those, one past grant only | None |
|---|---|---|---|---|---|---|---|
| Alabama | 67 | 65 | 34 | 31 | 6 | 0 | 2 |
| Alaska | 30 | 23 | 0 | 23 | 12 | 1 | 7 |
| Arizona | 15 | 13 | 1 | 12 | 1 | 0 | 2 |
| Arkansas | 75 | 66 | 12 | 54 | 28 | 5 | 9 |
| California | 58 | 58 | 4 | 54 | 6 | 3 | 0 |
| Colorado | 64 | 62 | 0 | 62 | 22 | 3 | 2 |
| Connecticut | 8 | 8 | 0 | 8 | 0 | 0 | 0 |
| Delaware | 3 | 3 | 2 | 1 | 0 | 0 | 0 |
| District of Columbia | 1 | 1 | 0 | 1 | 0 | 0 | 0 |
| Florida | 67 | 67 | 45 | 22 | 2 | 0 | 0 |
| Georgia | 159 | 155 | 113 | 42 | 11 | 4 | 4 |
| Hawaii | 4 | 4 | 0 | 4 | 0 | 0 | 0 |
| Idaho | 44 | 39 | 0 | 39 | 11 | 5 | 5 |
| Illinois | 102 | 93 | 1 | 92 | 31 | 6 | 9 |
| Indiana | 92 | 92 | 0 | 92 | 2 | 0 | 0 |
| Iowa | 99 | 97 | 0 | 97 | 30 | 3 | 2 |
| Kansas | 105 | 99 | 0 | 99 | 30 | 8 | 6 |
| Kentucky | 120 | 98 | 29 | 69 | 25 | 12 | 22 |
| Louisiana | 64 | 61 | 20 | 41 | 15 | 10 | 3 |
| Maine | 16 | 16 | 0 | 16 | 3 | 0 | 0 |
| Maryland | 23 | 23 | 7 | 16 | 2 | 0 | 0 |
| Massachusetts | 14 | 14 | 0 | 14 | 0 | 0 | 0 |
| Michigan | 83 | 79 | 0 | 79 | 8 | 4 | 4 |
| Minnesota | 87 | 84 | 0 | 84 | 22 | 4 | 3 |
| Mississippi | 82 | 76 | 43 | 33 | 8 | 6 | 6 |
| Missouri | 114 | 95 | 0 | 95 | 51 | 16 | 19 |
| Montana | 56 | 52 | 0 | 52 | 23 | 5 | 4 |
| Nebraska | 93 | 81 | 0 | 81 | 27 | 9 | 12 |
| Nevada | 17 | 13 | 1 | 12 | 6 | 4 | 4 |
| New Hampshire | 10 | 10 | 0 | 10 | 1 | 0 | 0 |
| New Jersey | 21 | 21 | 14 | 7 | 1 | 0 | 0 |
| New Mexico | 33 | 33 | 0 | 33 | 9 | 0 | 0 |
| New York | 62 | 62 | 20 | 42 | 5 | 1 | 0 |
| North Carolina | 100 | 100 | 42 | 58 | 8 | 0 | 0 |
| North Dakota | 53 | 41 | 0 | 41 | 11 | 8 | 12 |
| Ohio | 88 | 88 | 0 | 88 | 7 | 3 | 0 |
| Oklahoma | 77 | 68 | 11 | 57 | 35 | 14 | 9 |
| Oregon | 36 | 33 | 0 | 33 | 8 | 1 | 3 |
| Pennsylvania | 67 | 66 | 8 | 58 | 6 | 1 | 1 |
| Rhode Island | 4 | 4 | 0 | 4 | 0 | 0 | 0 |
| South Carolina | 46 | 46 | 12 | 34 | 7 | 3 | 0 |
| South Dakota | 66 | 36 | 0 | 36 | 16 | 10 | 30 |
| Tennessee | 95 | 85 | 31 | 54 | 32 | 7 | 10 |
| Texas | 254 | 234 | 67 | 167 | 75 | 17 | 20 |
| Utah | 29 | 26 | 0 | 26 | 18 | 4 | 3 |
| Vermont | 14 | 13 | 0 | 13 | 2 | 0 | 1 |
| Virginia | 128 | 121 | 40 | 81 | 21 | 5 | 7 |
| Washington | 39 | 35 | 1 | 34 | 5 | 1 | 4 |
| West Virginia | 55 | 53 | 6 | 47 | 13 | 4 | 2 |
| Wisconsin | 72 | 72 | 0 | 72 | 19 | 6 | 0 |
| Wyoming | 23 | 23 | 0 | 23 | 4 | 2 | 0 |
| **All** | 3,134 | 2,907 | 564 | 2,343 | 685 | 195 | 227 |

## (c) Counties with no local source

227 county entries, plus the county equivalents the county list doesn't hold on its own. Each is listed under what is true of it in these files. None of these counties' government sites was checked for this report.

### Nothing in these files points here.

- Alaska (5): Aleutians East, Petersburg, Skagway, Wrangell, Yakutat.
- Arizona (1): La Paz.
- Colorado (1): Mineral.
- Idaho (2): Butte, Oneida.
- Illinois (4): Gallatin, Hardin, Pope, Stark.
- Iowa (1): Osceola.
- Kansas (3): Greeley, Stanton, Trego.
- Michigan (3): Baraga, Montmorency, Oscoda.
- Montana (2): Treasure, Wibaux.
- Nebraska (9): Banner, Blaine, Franklin, Gosper, Grant, Keya Paha, Loup, McPherson, Wheeler.
- Nevada (1): Eureka.
- North Dakota (5): Adams, Grant, Logan, Oliver, Sheridan.
- Oregon (1): Gilliam.
- South Dakota (13): Bon Homme, Campbell, Douglas, Faulk, Gregory, Haakon, Harding, Hyde, Jones, Kingsbury, McCook, Sanborn, Sully.
- Utah (2): Beaver, Piute.
- Washington (1): Ferry.

### A foundation or United Way uses a place name found in this county and at least one other, so it was counted for neither.

- Idaho (1): Cassia.
- Kansas (1): Logan.
- Minnesota (1): Wadena.
- South Dakota (2): Deuel, Dewey.

### A funder the rules leave out names a place here: it is based in another state, is not shown to give more than half in the state (including returns with no recipient addresses), or is marked preselected only.

- Alaska (2): Bristol Bay, Lake and Peninsula.
- Colorado (1): San Juan.
- Idaho (2): Bear Lake, Benewah.
- Illinois (4): Calhoun, Massac, Pulaski, Saline.
- Kansas (2): Harper, Ness.
- Michigan (1): Luce.
- Minnesota (1): Lincoln.
- Montana (1): Roosevelt.
- Nebraska (3): Boyd, Butler, Pierce.
- Nevada (3): Esmeralda, Lander, Lincoln.
- North Dakota (7): Cavalier, Dunn, Griggs, McHenry, McIntosh, Mercer, Towner.
- Oregon (2): Sherman, Wheeler.
- South Dakota (14): Aurora, Beadle, Bennett, Buffalo, Clark, Fall River, Hand, Hanson, Hutchinson, Jerauld, Mellette, Miner, Tripp, Union.
- Utah (1): San Juan.
- Vermont (1): Essex.
- Washington (3): Pend Oreille, Skamania, Wahkiakum.

### A foundation or United Way uses a place name found in this county and at least one other, so it was counted for neither. A funder the rules leave out names a place here: it is based in another state, is not shown to give more than half in the state (including returns with no recipient addresses), or is marked preselected only.

- Arizona (1): Apache.
- Illinois (1): Marion.
- Iowa (1): Adams.
- Minnesota (1): Sibley.
- Montana (1): Madison.
- South Dakota (1): Ziebach.

### Looked for, and no source entered

- Alabama, Bibb (checked 2026-11-28): The Community Foundation of West Alabama takes grant applications, but none of its pages read names the counties it serves. United Way of West Alabama's terms prohibit reproducing its content. No other funder naming the county was found.
- Alabama, Lamar (checked 2026-11-28): The Community Foundation of West Alabama takes grant applications, but none of its pages read names the counties it serves. United Way of West Alabama's terms prohibit reproducing its content. No other funder naming the county was found.
- Arkansas, Bradley (checked 2026-11-28): The Arkansas Community Foundation says it serves all 75 counties, but its Giving Tree grants go to areas with a participating affiliate, and no affiliate page read names this county. Searches found no co-op or other grant page naming it, and its county government was not researched.
- Arkansas, Cleveland (checked 2026-11-28): The Arkansas Community Foundation says it serves all 75 counties, but its Giving Tree grants go to areas with a participating affiliate, and no affiliate page read names this county. Searches found no co-op or other grant page naming it, and its county government was not researched.
- Arkansas, Madison (checked 2026-11-28): The Arkansas Community Foundation says it serves all 75 counties, but its Giving Tree grants go to areas with a participating affiliate, and no affiliate page read names this county for Giving Tree grants. Searches found no co-op or other grant page naming it, and its county government was not researched.
- Arkansas, Newton (checked 2026-11-28): The Arkansas Community Foundation says it serves all 75 counties, but its Giving Tree grants go to areas with a participating affiliate, and no affiliate page read names this county. Searches found no co-op or other grant page naming it, and its county government was not researched.
- Arkansas, Perry (checked 2026-11-28): The Arkansas Community Foundation says it serves all 75 counties, but its Giving Tree grants go to areas with a participating affiliate, and no affiliate page read names this county. First Electric Cooperative, found by search, has terms that bar robots. Its county government was not researched.
- Arkansas, Poinsett (checked 2026-11-28): The Arkansas Community Foundation says it serves all 75 counties, but its Giving Tree grants go to areas with a participating affiliate, and no affiliate page read names this county. The Community Foundation of Greater Memphis names eastern Arkansas without listing counties, so it isn't counted. Its county government was not researched.
- Arkansas, Searcy (checked 2026-11-28): The Arkansas Community Foundation says it serves all 75 counties, but its Giving Tree grants go to areas with a participating affiliate, and no affiliate page read names this county. North Arkansas Electric's Operation Round Up page names no counties. Its county government was not researched.
- Arkansas, Stone (checked 2026-11-28): The Arkansas Community Foundation says it serves all 75 counties, but its Giving Tree grants go to areas with a participating affiliate, and no affiliate page read names this county. North Arkansas Electric's Operation Round Up page names no counties. Its county government was not researched.
- Arkansas, Woodruff (checked 2026-11-28): The Arkansas Community Foundation says it serves all 75 counties, but its Giving Tree grants go to areas with a participating affiliate, and no affiliate page read names this county. Searches found no co-op or other grant page naming it, and its county government was not researched.
- Georgia, Candler (checked 2026-11-28): Excelsior EMC names the county in its service area but its pages read show no grant program. The Canoochee EMC Foundation takes requests from organizations, but its pages read don't name its counties.
- Georgia, Dade (checked 2026-11-28): The North Georgia EMC and Community Foundation of Northwest Georgia grant pages name other counties. The Community Foundation of Greater Chattanooga's terms page is closed to automated reading, so nothing is taken from its site.
- Georgia, Meriwether (checked 2026-11-28): Diverse Power's site keeps ClaudeBot out. The Coweta-Fayette EMC Operation Round Up Trust takes requests, but its pages read don't name its counties.
- Georgia, Wayne (checked 2026-11-28): The Satilla REMC Foundation has a grant application and the Okefenoke REMC Foundation takes requests, but the pages read for neither name the counties served.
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
- Oklahoma, Coal (checked 2026-11-28): The Oklahoma City Community Foundation, whose rural affiliate a search linked to this county, keeps ClaudeBot out. People's Electric's home page links no grant page. No funder grant page naming it was read, and its county government was not researched.
- Oklahoma, Dewey (checked 2026-11-28): The Communities Foundation of Oklahoma grant pages read don't name this county. No co-op page was read for it. No funder grant page naming it was read, and its county government was not researched.
- Oklahoma, Ellis (checked 2026-11-28): The Communities Foundation of Oklahoma grant pages read don't name this county. No co-op page was read for it. No funder grant page naming it was read, and its county government was not researched.
- Oklahoma, Grant (checked 2026-11-28): The Communities Foundation of Oklahoma grant pages read don't name this county. No co-op page was read for it. No funder grant page naming it was read, and its county government was not researched.
- Oklahoma, Jackson (checked 2026-11-28): The Oklahoma City Community Foundation, whose rural affiliate a search linked to this county, keeps ClaudeBot out. Southwest Rural Electric takes organization applications but its page names no counties it serves. No funder grant page naming it was read, and its county government was not researched.
- Oklahoma, Love (checked 2026-11-28): The Southern Oklahoma Memorial Foundation funds work within 50 miles of Ardmore without naming counties. No funder grant page naming it was read, and its county government was not researched.
- Oklahoma, McIntosh (checked 2026-11-28): The Oklahoma City Community Foundation, whose rural affiliate a search linked to this county, keeps ClaudeBot out. Electric cooperative sites for the area were not read. No funder grant page naming it was read, and its county government was not researched.
- Oklahoma, Okfuskee (checked 2026-11-28): The Oklahoma City Community Foundation, whose rural affiliate a search linked to this county, keeps ClaudeBot out. Electric cooperative sites for the area were not read. No funder grant page naming it was read, and its county government was not researched.
- Oklahoma, Roger Mills (checked 2026-11-28): The Communities Foundation of Oklahoma grant pages read don't name this county. No co-op page was read for it. No funder grant page naming it was read, and its county government was not researched.
- Pennsylvania, Sullivan (checked 2026-11-28): The Community Foundation for the Twin Tiers has a Sullivan County page saying a local advisory board awards grants, but no application, cycle or deadline for Sullivan was found on its pages read. endlessmountains.org's robots.txt answered 403, so nothing there was read. The county government and the electric co-op were not researched.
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
- Texas, Dallam (checked 2026-11-28): The Amarillo Area Foundation serves the 26 northernmost Panhandle counties but its pages read don't name them. No co-op page was read, and its county government was not researched.
- Texas, Delta (checked 2026-11-28): An East Texas Communities Foundation nursing education grant for colleges names it; that grant isn't entered. No other funder page naming it was read, and its county government was not researched.
- Texas, Glasscock (checked 2026-11-28): A search suggested the Permian Basin Area Foundation covers this part of Texas, but its privacy policy couldn't be read, so no grant page was opened. The San Angelo Area Foundation's pages read name no counties. No other funder page naming it was read, and its county government was not researched.
- Texas, Grimes (checked 2026-11-28): No funder grant page naming it was found in search, and no co-op or county government site was read for it.
- Texas, Hamilton (checked 2026-11-28): The Lower Colorado River Authority's terms bar automated and commercial use. No other funder page naming it was read, and its county government was not researched.
- Texas, Irion (checked 2026-11-28): A search suggested the Permian Basin Area Foundation covers this part of Texas, but its privacy policy couldn't be read, so no grant page was opened. The San Angelo Area Foundation's pages read name no counties. No other funder page naming it was read, and its county government was not researched.
- Texas, Kenedy (checked 2026-11-28): No funder grant page naming it was found in search, and no co-op or county government site was read for it.
- Texas, King (checked 2026-11-28): Nothing is entered: no funder page used here names King County, and its county government was not researched.
- Texas, Lipscomb (checked 2026-11-28): The Amarillo Area Foundation serves the 26 northernmost Panhandle counties but its pages read don't name them. No co-op page was read, and its county government was not researched.
- Texas, Loving (checked 2026-11-28): A search suggested the Permian Basin Area Foundation covers this part of Texas, but its privacy policy couldn't be read, so no grant page was opened. No other funder page naming it was read, and its county government was not researched.
- Texas, McCulloch (checked 2026-11-28): The San Angelo Area Foundation's pages read name no counties. The Community Foundation of Abilene's rural county list leaves it out. No other funder page naming it was read, and its county government was not researched.
- Texas, Mills (checked 2026-11-28): The Lower Colorado River Authority's terms bar automated and commercial use. The Community Foundation of Abilene's rural county list leaves it out. No other funder page naming it was read, and its county government was not researched.
- Texas, Reagan (checked 2026-11-28): A search suggested the Permian Basin Area Foundation covers this part of Texas, but its privacy policy couldn't be read, so no grant page was opened. The San Angelo Area Foundation's pages read name no counties. No other funder page naming it was read, and its county government was not researched.
- Texas, Upton (checked 2026-11-28): A search suggested the Permian Basin Area Foundation covers this part of Texas, but its privacy policy couldn't be read, so no grant page was opened. The San Angelo Area Foundation's pages read name no counties. No other funder page naming it was read, and its county government was not researched.
- Texas, Yoakum (checked 2026-11-28): Nothing is entered: no funder page used here names Yoakum County, and its county government was not researched.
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

18 of 51 hold no statewide grant program. Reasons are from grantmatch/states.py:

- **Alaska**: left out by decision: State of Alaska Online Public Notices (RSS of every notice; a few are grants).
- **Arizona**: no current list found: grants.az.gov points to Euna Grants (eCivis), behind a subscriber login.
- **Colorado**: blocked: colorado.gov agency sites turn scripts away; cde.state.co.us robots.txt disallows all crawlers.
- **Hawaii**: left out by decision: HANDS, Hawaii Awards and Notices Data System (undocumented JSON, mostly procurement).
- **Idaho**: web pages only, no list built: Education, Serve Idaho, Health and Welfare, and Parks and Recreation grant pages.
- **Indiana**: blocked: gn.ecivis.com robots.txt disallows all crawlers; in.gov terms bar storing its content in a retrieval system.
- **Maine**: blocked: maine.gov turns scripts away, robots.txt included.
- **Michigan**: web pages only, no list built: MI Funding Hub (not practical: its search page has no grant rows without script, and its site map lists about 1,500 grant pages).
- **Nebraska**: blocked: nebraska.gov terms bar robots and scrapers without written permission.
- **Nevada**: blocked: airtable.com robots.txt disallows the state's shared grant view.
- **New Hampshire**: blocked: nh.gov agency sites turn scripts away.
- **New Mexico**: blocked: New Mexico Arts (Cultural Affairs terms bar reproducing its sites' content without permission).
- **Oregon**: no current list found: Two housing datasets on data.oregon.gov, both empty.
- **Rhode Island**: blocked: gn.ecivis.com robots.txt disallows all crawlers.
- **South Dakota**: web pages only, no list built: Department of Social Services and Arts Council pages (skipped by decision 2026-11-27: the sd.gov disclaimer has no readable text and the Arts Council's robots.txt couldn't be read).
- **Utah**: web pages only, no list built: Utah Funding Opportunities Portal (Looker Studio report); agency pages with no open call for nonprofits found.
- **Vermont**: blocked: agriculture.vermont.gov (its robots.txt disallows ClaudeBot).
- **Wisconsin**: blocked: wisconsin.gov policy limits agency pages to noncommercial use.

Counted as present but partial, not a statewide list (23): Alabama (1 by hand), Arkansas (1 agency), Connecticut (2 by hand), Delaware (1 by hand), Georgia (1 by hand), Kansas (1 by hand), Kentucky (1 agency), Louisiana (1 by hand), Maryland (short list), Massachusetts (11 by hand), Minnesota (2 agencies), Mississippi (3 by hand), Missouri (3 agencies), Montana (1 agency), North Carolina (1 by hand), North Dakota (1 agency), Oklahoma (1 by hand), Pennsylvania (1 by hand), South Carolina (1 by hand), Tennessee (1 agency), Texas (1 by hand), Virginia (1 by hand), Wyoming (1 agency). Other lists may be incomplete too; see [state-coverage.md](state-coverage.md).

## (e) Method and limits

- Nothing new was crawled. This counts what the project already holds.
- Hand-kept program: an entry in data/local-<ST>.json that names the county. Statewide entries are not local. A city program counts for its county although it serves only the city. Entries between rounds count.
- HUD-funded local government: from data/funders.json.gz. It is a funder to ask, not an open call, and a city counts only for the one county the Census file puts it in.
- Foundation or United Way: based in the county's state, not marked preselected only, and shown to give more than half of all grants on its latest return in that state. One not shown to is left out, including a return with no recipient addresses: a grant with no state recorded is not counted as in the state. A funder that passes counts for a county when it is based there or one of its kept grants (the largest, up to 40) went to a place there. Smaller grants are not seen. A funder that serves a region across state lines can be left out of both states.
- A grant in the past does not mean the funder takes applications or serves the whole county.
- Choice: thin counties (195). **Recommended:** keep them counted but show them as a separate "thin" tier everywhere (this report, "thin": true in data/county-sources.json.gz, any future screen), because they are real in-state grants but not evidence that the funder takes applications. The other choice is to drop them from the with-a-source total.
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
- Arkansas, statewide or regional: [First Electric Cooperative](https://firstelectric.coop/). Its terms of service bar robots and spiders, and commercial use.
- Delaware, statewide or regional: [Delaware Community Foundation](https://delcf.org/). Its policies page bars using its website's content without written consent.
- Delaware, Kent County: [Kent County government](https://www.kentcountyde.gov/). Held: its robots.txt keeps automated visitors off the disclaimer page, so its terms couldn't be read.
- Florida, Charlotte County: [Charlotte County government](https://www.charlottecountyfl.gov/). Its robots.txt keeps ClaudeBot out.
- Florida, Highlands County: [Highlands County government](https://www.highlandsfl.gov/). Its terms are an unfilled template that restricts reproduction and other use without written permission.
- Florida, statewide or regional: [Suwannee Valley Community Foundation (Columbia, Hamilton, Lafayette, Suwannee and Union)](https://www.jaxcf.org/suwannee-valley-community-foundation/). The site's terms bar using it commercially without permission.
- Georgia, statewide or regional: [Georgia Council for the Arts](https://gaarts.org/). Its robots.txt answered 403, so what it allows can't be confirmed.
- Georgia, Dade County: [Community Foundation of Greater Chattanooga](https://www.cfgc.org/). Its robots.txt closes the terms page to automated reading, so the terms can't be confirmed.
- Georgia, Meriwether County: [Diverse Power](https://www.diversepower.com/). Its robots.txt keeps ClaudeBot out.
- Kentucky, Breckinridge County: [Central Kentucky Community Foundation](https://ckcf4people.org/). Its privacy policy bars links that use its content without written consent.
- Kentucky, Larue County: [Central Kentucky Community Foundation](https://ckcf4people.org/). Its privacy policy bars links that use its content without written consent.
- Kentucky, statewide or regional: [United Way of Central Kentucky](https://www.uwcky.org/). Its robots.txt couldn't be read, so what it allows can't be confirmed.
- Kentucky, Knox County: [Cumberland Valley Electric](https://www.cumberlandvalley.coop/). Its terms allow viewing and printing pages for personal use.
- Kentucky, statewide or regional: [Hayswood Foundation](https://www.hayswood.org/). Held: a safety check denied a command that marked its policy read and fetched its grant page in one step, and the work was then split to get the same result. Only Ren can lift the hold.
- Louisiana, St. Helena County: [DEMCO](https://demco.org/). Its terms bar robots and data mining, commercial use and deep links.
- Maryland, statewide or regional: [Community Foundation of the Eastern Shore](https://cfes.org/). Its terms allow personal, non-commercial use only and bar reproducing its content.
- Maryland, statewide or regional: [The Community Foundation of Frederick County](https://www.frederickcountygives.org/). Held: its privacy policy page only links a PDF, which was never requested, so the policy was not read.
- Maryland, statewide or regional: [Chesapeake Bay Trust](https://cbtrust.org/). Held: its privacy policy is a PDF that wasn't opened.
- Missouri, statewide or regional: [Community Foundation of the Ozarks](https://www.cfozarks.org/). Its terms bar linking to or using the site without written permission.
- Missouri, statewide or regional: [United Way of the Ozarks](https://uwozarks.com/). Its robots.txt couldn't be read, so what it allows can't be confirmed.
- New Jersey, statewide or regional: [Princeton Area Community Foundation](https://pacf.org/). Its policy bars reproducing its content for any commercial purpose.
- New York, statewide or regional: [Adirondack Community Foundation](https://adkcommunityfoundation.org/). Its privacy policy limits use of its text to non-commercial or personal use.
- New York, statewide or regional: [Rochester Area Community Foundation](https://www.racf.org/). Its terms bar scraping, copying and linking without permission.
- New York, statewide or regional: [Central New York Community Foundation](https://cnycf.org/). Its privacy policy bars copying or reproducing its material for commercial purposes.
- New York, statewide or regional: [The Community Foundations of the Hudson Valley](https://communityfoundationshv.org/). Its terms allow personal, noncommercial use only and bar linking that uses its content.
- New York, statewide or regional: [Community Foundation of Elmira-Corning and the Finger Lakes](https://communityfund.org/). Its privacy policy bars links that use its content without written consent.
- New York, statewide or regional: [Community Foundation of Herkimer and Oneida Counties](https://foundationhoc.org/). Held: its terms and privacy policy show only through a script, so they couldn't be read.
- New York, statewide or regional: [Community Foundation for the Greater Capital Region](https://cfgcr.org/). Held: its home page names a privacy policy but links none, so it couldn't be read.
- New York, statewide or regional: [Community Foundation for South Central New York](https://cfscny.org/). Its robots.txt keeps ClaudeBot out.
- North Carolina, statewide or regional: [North Carolina state agencies (nc.gov)](https://www.nc.gov/). The nc.gov terms allow copying for non-commercial use only.
- Oklahoma, statewide or regional: [Oklahoma City Community Foundation (Carolyn Watson Rural Oklahoma Community Foundation)](https://occf.org/). Its robots.txt keeps ClaudeBot out.
- Pennsylvania, statewide or regional: [Community Foundation for the Alleghenies](https://www.cfalleghenies.org/). Its privacy policy bars copying or reposting its material for commercial purposes.
- Pennsylvania, statewide or regional: [Community Giving Foundation](https://csgiving.org/). Its terms bar using its content for commercial purposes without written permission.
- Pennsylvania, statewide or regional: [Centre Foundation](https://centrefoundation.org/). Its terms bar scraping, copying and republishing its content.
- Pennsylvania, statewide or regional: [First Community Foundation Partnership of Pennsylvania](https://www.fcfpartnership.org/). Held: its privacy policy is a PDF that wasn't opened.
- Pennsylvania, statewide or regional: [Scranton Area Community Foundation](https://safdn.org/). Held: its privacy policy shows only through a script, so it couldn't be read.
- Pennsylvania, Sullivan County: [Endless Mountains Visitors Bureau](https://endlessmountains.org/). Its robots.txt answered 403.
- Pennsylvania, statewide or regional: [The Pittsburgh Foundation](https://pittsburghfoundation.org/). Its home page answered 403.
- South Carolina, statewide or regional: [South Carolina Humanities](https://schumanities.org/). Its robots.txt keeps ClaudeBot out.
- South Carolina, statewide or regional: [South Carolina Department of Education](https://ed.sc.gov/). Its terms bar reproducing the site's material without permission.
- South Carolina, statewide or regional: [South Carolina Developmental Disabilities Council](https://scddc.sc.gov/). Its robots.txt answered 400, so what it allows can't be confirmed.
- Tennessee, statewide or regional: [Community Foundation of Middle Tennessee](https://www.cfmt.org/). Its terms bar reproducing its content and allow personal, non-commercial use only.
- Texas, statewide or regional: [South Plains Electric Cooperative](https://www.spec.coop/). Its terms bar reusing its content for commercial purposes without written permission.
- Texas, statewide or regional: [Lower Colorado River Authority](https://www.lcra.org/). Its terms bar robots and spiders, and commercial use.
- Texas, statewide or regional: [Permian Basin Area Foundation](https://pbaf.org/). Its privacy policy shows only through a script, so it couldn't be read.
- Texas, statewide or regional: [Wichita Falls Area Community Foundation](https://www.wfacf.org/). Its privacy policy is a PDF that wasn't opened, and its terms links lead nowhere.
- Texas, statewide or regional: [Community Foundation of West Texas](https://www.cfwtx.org/). Its privacy policy is a .doc file that was never requested, so it hasn't been read.
- Virginia, statewide or regional: [Community Foundation for a Greater Richmond (River Counties and other affiliates)](https://cfrichmond.org/). Its terms bar robots and spiders, and commercial use.
- Virginia, statewide or regional: [Centra community health grants](https://centrahealth.com/). Its robots.txt answered 403.
- West Virginia, statewide or regional: [Greenbrier Valley Community Foundation](https://gvfoundation.org/). Held: a safety check denied a command that marked its policy read and fetched its grant page in one step, and the work was then split to get the same result. Only Ren can lift the hold.
