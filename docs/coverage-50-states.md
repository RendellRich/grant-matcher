# Coverage of the 50 states and DC

Made by `python -m grantmatch.county_sources` on 2026-11-28; do not edit by hand. Foundation files dated 2026-11-19. County by county ids are in `data/county-sources.json.gz`.

**2,849 of 3,134 county entries have at least one local source; 285 have none.** 9 county equivalents of the 3,143 in the 2020 Census are not among the 3,134 (sections (c) and (e)). Only 264 have a grant program entered by hand: 21 with a county government program and 243 with only city, United Way, community foundation or other entries; 10 of the 264 have a call that has opened and has a closing date ahead. The other 2,585 counties with a source have only funders to ask (774 of them private foundations only): that is not an open call. 384 of those 2,585 rest on a single funder of any kind, some of them scholarship or education-only foundations. 225 are "thin": one kept grant from one funder based elsewhere, with no HUD-funded government. Thin counties are still counted.

## (a) States and kinds of source

present means at least one is held, not that the kind is complete. A statewide grant program may be a state agency's or another statewide funder's, such as a humanities nonprofit. blocked means grantmatch/states.py records that the state's pages may not or cannot be read. Foundation counts are those that pass the rules in section (e), whether or not a county could be told. HUD-funded governments are funders to ask, not open calls.

| State | Statewide grant programs | County government programs | Community foundations | Other local funders |
|---|---|---|---|---|
| Alabama | present: 1 by hand | missing | present: foundations 10; programs by hand 5 | present: HUD-funded governments 16; public foundations and United Ways 38; private foundations 223 |
| Alaska | missing | missing | present: foundations 2 | present: HUD-funded governments 1; public foundations and United Ways 7; private foundations 36 |
| Arizona | missing | present: programs 3; counties 1 | present: foundations 14 | present: HUD-funded governments 23; public foundations and United Ways 23; private foundations 155 |
| Arkansas | present: 3 listed (Arkansas, 1 agency) | missing | present: foundations 3 | present: HUD-funded governments 14; public foundations and United Ways 17; private foundations 121 |
| California | present: 157 listed (Grants Portal) | present: programs 6; counties 4 | present: foundations 91 | present: HUD-funded governments 186; public foundations and United Ways 175; private foundations 1,139 |
| Colorado | blocked | missing | present: foundations 23 | present: HUD-funded governments 23; public foundations and United Ways 43; private foundations 243 |
| Connecticut | present: 2 by hand | missing | present: foundations 14 | present: HUD-funded governments 23; public foundations and United Ways 32; private foundations 194 |
| Delaware | missing | missing | present: foundations 1 | present: HUD-funded governments 3; public foundations and United Ways 1; private foundations 33 |
| District of Columbia | present: 8 listed (DC Clearinghouse) | missing | present: foundations 3 | present: HUD-funded governments 1; public foundations and United Ways 6; private foundations 28 |
| Florida | present: 200 programs nonprofits can apply to (CSFA), 7 by hand | present: programs 33; counties 12 | present: foundations 35; programs by hand 4 | present: HUD-funded governments 88; public foundations and United Ways 118; private foundations 640; other programs by hand 23 |
| Georgia | present: 1 by hand | missing | present: foundations 43; programs by hand 3 | present: HUD-funded governments 28; public foundations and United Ways 50; private foundations 297; other programs by hand 8 |
| Hawaii | missing | missing | present: foundations 3 | present: HUD-funded governments 4; public foundations and United Ways 11; private foundations 127 |
| Idaho | missing | missing | present: foundations 1 | present: HUD-funded governments 9; public foundations and United Ways 12; private foundations 81 |
| Illinois | present: 83 listed (Illinois NOFO, reading paused), 10 by hand | present: programs 3; counties 1 | present: foundations 28 | present: HUD-funded governments 50; public foundations and United Ways 97; private foundations 656 |
| Indiana | blocked | missing | present: foundations 73 | present: HUD-funded governments 26; public foundations and United Ways 65; private foundations 323 |
| Iowa | present: 19 listed (IowaGrants), 6 by hand | missing | present: foundations 34 | present: HUD-funded governments 12; public foundations and United Ways 34; private foundations 318 |
| Kansas | present: 1 by hand | missing | present: foundations 32 | present: HUD-funded governments 9; public foundations and United Ways 39; private foundations 302 |
| Kentucky | present: 2 listed (Kentucky, 1 agency) | missing | present: foundations 10 | present: HUD-funded governments 10; public foundations and United Ways 26; private foundations 153 |
| Louisiana | blocked | missing | present: foundations 7 | present: HUD-funded governments 15; public foundations and United Ways 30; private foundations 134 |
| Maine | blocked | missing | present: foundations 2 | present: HUD-funded governments 6; public foundations and United Ways 10; private foundations 120 |
| Maryland | present: 4 listed (Maryland, short list) | missing | present: foundations 15 | present: HUD-funded governments 15; public foundations and United Ways 29; private foundations 210 |
| Massachusetts | present: 11 by hand | missing | present: foundations 19 | present: HUD-funded governments 39; public foundations and United Ways 55; private foundations 623 |
| Michigan | missing | missing | present: foundations 58 | present: HUD-funded governments 47; public foundations and United Ways 52; private foundations 453 |
| Minnesota | present: 13 listed (Minnesota, 2 agencies) | missing | present: foundations 22 | present: HUD-funded governments 17; public foundations and United Ways 65; private foundations 290 |
| Mississippi | present: 3 by hand | missing | present: foundations 7 | present: HUD-funded governments 6; public foundations and United Ways 12; private foundations 69 |
| Missouri | present: 8 listed (Missouri, 3 agencies) | missing | present: foundations 16 | present: HUD-funded governments 16; public foundations and United Ways 45; private foundations 307 |
| Montana | present: 3 listed (Montana, 1 agency) | missing | present: foundations 18 | present: HUD-funded governments 4; public foundations and United Ways 10; private foundations 119 |
| Nebraska | blocked | missing | present: foundations 25 | present: HUD-funded governments 4; public foundations and United Ways 23; private foundations 175 |
| Nevada | blocked | present: programs 1; counties 1 | present: foundations 4 | present: HUD-funded governments 7; public foundations and United Ways 9; private foundations 72 |
| New Hampshire | blocked | missing | present: foundations 3 | present: HUD-funded governments 5; public foundations and United Ways 6; private foundations 134 |
| New Jersey | present: 31 listed (New Jersey) | missing | present: foundations 6 | present: HUD-funded governments 60; public foundations and United Ways 56; private foundations 339 |
| New Mexico | blocked | missing | present: foundations 8 | present: HUD-funded governments 5; public foundations and United Ways 11; private foundations 72 |
| New York | present: 36 listed (NY SFS) | missing | present: foundations 43 | present: HUD-funded governments 52; public foundations and United Ways 165; private foundations 1,202; other programs by hand 3 |
| North Carolina | present: 1 by hand | missing | present: foundations 29; programs by hand 2 | present: HUD-funded governments 34; public foundations and United Ways 61; private foundations 342 |
| North Dakota | present: 3 listed (North Dakota, 1 agency) | missing | present: foundations 5 | present: HUD-funded governments 4; public foundations and United Ways 12; private foundations 41 |
| Ohio | present: 14 listed (Ohio), 6 by hand | missing | present: foundations 63 | present: HUD-funded governments 46; public foundations and United Ways 102; private foundations 758 |
| Oklahoma | missing | missing | present: foundations 7 | present: HUD-funded governments 10; public foundations and United Ways 26; private foundations 225 |
| Oregon | missing | missing | present: foundations 20 | present: HUD-funded governments 19; public foundations and United Ways 22; private foundations 164 |
| Pennsylvania | missing | missing | present: foundations 39 | present: HUD-funded governments 50; public foundations and United Ways 77; private foundations 1,017; other programs by hand 2 |
| Rhode Island | blocked | missing | present: foundations 2 | present: HUD-funded governments 6; public foundations and United Ways 3; private foundations 65 |
| South Carolina | present: 1 by hand | missing | present: foundations 14; programs by hand 2 | present: HUD-funded governments 22; public foundations and United Ways 16; private foundations 123; other programs by hand 2 |
| South Dakota | missing | missing | present: foundations 6 | present: HUD-funded governments 2; public foundations and United Ways 9; private foundations 46 |
| Tennessee | present: 12 listed (Tennessee, 1 agency) | missing | present: foundations 7 | present: HUD-funded governments 19; public foundations and United Ways 36; private foundations 229 |
| Texas | blocked | present: programs 2; counties 1 | present: foundations 42 | present: HUD-funded governments 80; public foundations and United Ways 165; private foundations 1,272; other programs by hand 6 |
| Utah | missing | missing | present: foundations 5 | present: HUD-funded governments 19; public foundations and United Ways 14; private foundations 155 |
| Vermont | blocked | missing | present: foundations 3 | present: HUD-funded governments 1; public foundations and United Ways 6; private foundations 62 |
| Virginia | missing | missing | present: foundations 23 | present: HUD-funded governments 31; public foundations and United Ways 35; private foundations 323 |
| Washington | present: 12 listed (FundHubWA), 10 by hand | present: programs 4; counties 1 | present: foundations 23 | present: HUD-funded governments 38; public foundations and United Ways 41; private foundations 244 |
| West Virginia | present: 7 listed (grants.wv.gov) | missing | present: foundations 10 | present: HUD-funded governments 9; public foundations and United Ways 14; private foundations 138 |
| Wisconsin | blocked | missing | present: foundations 33 | present: HUD-funded governments 22; public foundations and United Ways 56; private foundations 417 |
| Wyoming | present: 4 listed (Wyoming, 1 agency) | missing | present: foundations 5 | present: HUD-funded governments 1; public foundations and United Ways 4; private foundations 70 |

## (b) Counties with a local source

| State | Counties | With any source | Hand-kept program | Funders to ask only | Of those, private foundations only | Of those, one past grant only | None |
|---|---|---|---|---|---|---|---|
| Alabama | 67 | 65 | 34 | 31 | 6 | 0 | 2 |
| Alaska | 30 | 23 | 0 | 23 | 12 | 1 | 7 |
| Arizona | 15 | 13 | 1 | 12 | 1 | 0 | 2 |
| Arkansas | 75 | 59 | 0 | 59 | 33 | 5 | 16 |
| California | 58 | 58 | 4 | 54 | 6 | 3 | 0 |
| Colorado | 64 | 62 | 0 | 62 | 22 | 3 | 2 |
| Connecticut | 8 | 8 | 0 | 8 | 0 | 0 | 0 |
| Delaware | 3 | 3 | 0 | 3 | 0 | 0 | 0 |
| District of Columbia | 1 | 1 | 0 | 1 | 0 | 0 | 0 |
| Florida | 67 | 67 | 45 | 22 | 2 | 0 | 0 |
| Georgia | 159 | 155 | 113 | 42 | 11 | 4 | 4 |
| Hawaii | 4 | 4 | 0 | 4 | 0 | 0 | 0 |
| Idaho | 44 | 39 | 0 | 39 | 11 | 5 | 5 |
| Illinois | 102 | 93 | 1 | 92 | 31 | 6 | 9 |
| Indiana | 92 | 92 | 0 | 92 | 2 | 0 | 0 |
| Iowa | 99 | 97 | 0 | 97 | 30 | 3 | 2 |
| Kansas | 105 | 99 | 0 | 99 | 30 | 8 | 6 |
| Kentucky | 120 | 86 | 0 | 86 | 29 | 17 | 34 |
| Louisiana | 64 | 57 | 0 | 57 | 24 | 16 | 7 |
| Maine | 16 | 16 | 0 | 16 | 3 | 0 | 0 |
| Maryland | 23 | 23 | 0 | 23 | 2 | 0 | 0 |
| Massachusetts | 14 | 14 | 0 | 14 | 0 | 0 | 0 |
| Michigan | 83 | 79 | 0 | 79 | 8 | 4 | 4 |
| Minnesota | 87 | 84 | 0 | 84 | 22 | 4 | 3 |
| Mississippi | 82 | 67 | 0 | 67 | 23 | 14 | 15 |
| Missouri | 114 | 95 | 0 | 95 | 51 | 16 | 19 |
| Montana | 56 | 52 | 0 | 52 | 23 | 5 | 4 |
| Nebraska | 93 | 81 | 0 | 81 | 27 | 9 | 12 |
| Nevada | 17 | 13 | 1 | 12 | 6 | 4 | 4 |
| New Hampshire | 10 | 10 | 0 | 10 | 1 | 0 | 0 |
| New Jersey | 21 | 21 | 0 | 21 | 1 | 0 | 0 |
| New Mexico | 33 | 33 | 0 | 33 | 9 | 0 | 0 |
| New York | 62 | 62 | 5 | 57 | 6 | 1 | 0 |
| North Carolina | 100 | 100 | 42 | 58 | 8 | 0 | 0 |
| North Dakota | 53 | 41 | 0 | 41 | 11 | 8 | 12 |
| Ohio | 88 | 88 | 0 | 88 | 7 | 3 | 0 |
| Oklahoma | 77 | 65 | 0 | 65 | 37 | 16 | 12 |
| Oregon | 36 | 33 | 0 | 33 | 8 | 1 | 3 |
| Pennsylvania | 67 | 66 | 1 | 65 | 7 | 1 | 1 |
| Rhode Island | 4 | 4 | 0 | 4 | 0 | 0 | 0 |
| South Carolina | 46 | 46 | 12 | 34 | 7 | 3 | 0 |
| South Dakota | 66 | 36 | 0 | 36 | 16 | 10 | 30 |
| Tennessee | 95 | 80 | 0 | 80 | 41 | 11 | 15 |
| Texas | 254 | 222 | 4 | 218 | 108 | 21 | 32 |
| Utah | 29 | 26 | 0 | 26 | 18 | 4 | 3 |
| Vermont | 14 | 13 | 0 | 13 | 2 | 0 | 1 |
| Virginia | 128 | 116 | 0 | 116 | 31 | 6 | 12 |
| Washington | 39 | 35 | 1 | 34 | 5 | 1 | 4 |
| West Virginia | 55 | 52 | 0 | 52 | 13 | 4 | 3 |
| Wisconsin | 72 | 72 | 0 | 72 | 19 | 6 | 0 |
| Wyoming | 23 | 23 | 0 | 23 | 4 | 2 | 0 |
| **All** | 3,134 | 2,849 | 264 | 2,585 | 774 | 225 | 285 |

## (c) Counties with no local source

285 county entries, plus the county equivalents the county list doesn't hold on its own. Each is listed under what is true of it in these files. None of these counties' government sites was checked for this report.

### Nothing in these files points here.

- Alaska (5): Aleutians East, Petersburg, Skagway, Wrangell, Yakutat.
- Arizona (1): La Paz.
- Arkansas (10): Bradley, Clay, Cleveland, Lee, Newton, Perry, Randolph, St. Francis, Stone, Woodruff.
- Colorado (1): Mineral.
- Idaho (2): Butte, Oneida.
- Illinois (4): Gallatin, Hardin, Pope, Stark.
- Iowa (1): Osceola.
- Kansas (3): Greeley, Stanton, Trego.
- Kentucky (17): Anderson, Crittenden, Edmonson, Elliott, Estill, Lee, Lewis, Magoffin, McCreary, Metcalfe, Nicholas, Owsley, Rockcastle, Russell, Todd, Wayne, Webster.
- Louisiana (3): Assumption, Sabine, St. Helena.
- Michigan (3): Baraga, Montmorency, Oscoda.
- Mississippi (8): Attala, Carroll, Greene, Issaquena, Lawrence, Panola, Perry, Walthall.
- Missouri (7): Carter, Dallas, Oregon, Pemiscot, Ripley, Worth, Wright.
- Montana (2): Treasure, Wibaux.
- Nebraska (9): Banner, Blaine, Franklin, Gosper, Grant, Keya Paha, Loup, McPherson, Wheeler.
- Nevada (1): Eureka.
- North Dakota (5): Adams, Grant, Logan, Oliver, Sheridan.
- Oklahoma (6): Coal, Dewey, Ellis, Grant, Love, Roger Mills.
- Oregon (1): Gilliam.
- South Dakota (13): Bon Homme, Campbell, Douglas, Faulk, Gregory, Haakon, Harding, Hyde, Jones, Kingsbury, McCook, Sanborn, Sully.
- Tennessee (10): Bledsoe, Clay, Hancock, Hardeman, Jackson, Overton, Pickett, Stewart, Trousdale, Wayne.
- Texas (20): Andrews, Borden, Camp, Castro, Cochran, Culberson, Delta, Fisher, Glasscock, Hudspeth, Irion, Kenedy, Kent, King, Lipscomb, Loving, Newton, Reagan, Terrell, Upton.
- Utah (2): Beaver, Piute.
- Virginia (5): Amelia, Craig, King and Queen, Spotsylvania, Surry.
- Washington (1): Ferry.

### A foundation or United Way uses a place name found in this county and at least one other, so it was counted for neither.

- Arkansas (1): Fulton.
- Idaho (1): Cassia.
- Kansas (1): Logan.
- Minnesota (1): Wadena.
- Mississippi (2): Amite, Wilkinson.
- Missouri (2): Barry, Clinton.
- Oklahoma (1): Tillman.
- South Dakota (2): Deuel, Dewey.
- Texas (3): Dallam, Haskell, Jones.
- Virginia (2): Cumberland, Greensville.
- West Virginia (1): Monroe.

### A funder the rules leave out names a place here: it is based in another state, is not shown to give more than half in the state (including returns with no recipient addresses), or is marked preselected only.

- Alaska (2): Bristol Bay, Lake and Peninsula.
- Arkansas (4): Lincoln, Madison, Poinsett, Searcy.
- Colorado (1): San Juan.
- Idaho (2): Bear Lake, Benewah.
- Illinois (4): Calhoun, Massac, Pulaski, Saline.
- Kansas (2): Harper, Ness.
- Kentucky (15): Bath, Bell, Breckinridge, Carlisle, Cumberland, Larue, Leslie, Lincoln, Martin, Menifee, Monroe, Powell, Pulaski, Robertson, Wolfe.
- Louisiana (4): Caldwell, Concordia, Morehouse, St. James.
- Michigan (1): Luce.
- Minnesota (1): Lincoln.
- Mississippi (5): Franklin, Jasper, Kemper, Tishomingo, Wayne.
- Missouri (8): Bates, Butler, Dunklin, Hickory, McDonald, Mississippi, St. Clair, Texas.
- Montana (1): Roosevelt.
- Nebraska (3): Boyd, Butler, Pierce.
- Nevada (3): Esmeralda, Lander, Lincoln.
- North Dakota (7): Cavalier, Dunn, Griggs, McHenry, McIntosh, Mercer, Towner.
- Oklahoma (4): Beaver, Jackson, Jefferson, McIntosh.
- Oregon (2): Sherman, Wheeler.
- Pennsylvania (1): Sullivan.
- South Dakota (14): Aurora, Beadle, Bennett, Buffalo, Clark, Fall River, Hand, Hanson, Hutchinson, Jerauld, Mellette, Miner, Tripp, Union.
- Tennessee (5): Fayette, Houston, Scott, Smith, Van Buren.
- Texas (4): Kinney, McCulloch, Mills, Sabine.
- Utah (1): San Juan.
- Vermont (1): Essex.
- Virginia (5): Lunenburg, Manassas Park, Mecklenburg, Page, Westmoreland.
- Washington (3): Pend Oreille, Skamania, Wahkiakum.
- West Virginia (1): Pendleton.

### A foundation or United Way uses a place name found in this county and at least one other, so it was counted for neither. A funder the rules leave out names a place here: it is based in another state, is not shown to give more than half in the state (including returns with no recipient addresses), or is marked preselected only.

- Arizona (1): Apache.
- Arkansas (1): Phillips.
- Illinois (1): Marion.
- Iowa (1): Adams.
- Kentucky (2): Knox, Laurel.
- Minnesota (1): Sibley.
- Missouri (2): Reynolds, Scott.
- Montana (1): Madison.
- Oklahoma (1): Okfuskee.
- South Dakota (1): Ziebach.
- Texas (5): Archer, Cass, Grimes, Hamilton, Yoakum.
- West Virginia (1): Lincoln.

### Looked for, and no source entered

- Alabama, Bibb (checked 2026-11-28): The Community Foundation of West Alabama takes grant applications, but none of its pages read names the counties it serves. United Way of West Alabama's terms prohibit reproducing its content. No other funder naming the county was found.
- Alabama, Lamar (checked 2026-11-28): The Community Foundation of West Alabama takes grant applications, but none of its pages read names the counties it serves. United Way of West Alabama's terms prohibit reproducing its content. No other funder naming the county was found.
- Georgia, Candler (checked 2026-11-28): Excelsior EMC names the county in its service area but its pages read show no grant program. The Canoochee EMC Foundation takes requests from organizations, but its pages read don't name its counties.
- Georgia, Dade (checked 2026-11-28): The North Georgia EMC and Community Foundation of Northwest Georgia grant pages name other counties. The Community Foundation of Greater Chattanooga's terms page is closed to automated reading, so nothing is taken from its site.
- Georgia, Meriwether (checked 2026-11-28): Diverse Power's site keeps ClaudeBot out. The Coweta-Fayette EMC Operation Round Up Trust takes requests, but its pages read don't name its counties.
- Georgia, Wayne (checked 2026-11-28): The Satilla REMC Foundation has a grant application and the Okefenoke REMC Foundation takes requests, but the pages read for neither name the counties served.

### Not listed in data/counties.json.gz, so nothing can be matched to it.

- Hawaii: Kalawao County.
- Rhode Island: Bristol County.
- Virginia: James City County.

Each of these shares one entry with a city or county of the same name, so the two can't be told apart here and what is counted may belong to only one of them: Baltimore (Maryland); St. Louis (Missouri); Fairfax, Franklin, Richmond, Roanoke (Virginia).

## (d) States without state-level coverage

24 of 51 hold no statewide grant program. Reasons are from grantmatch/states.py:

- **Alaska**: left out by decision: State of Alaska Online Public Notices (RSS of every notice; a few are grants).
- **Arizona**: no current list found: grants.az.gov points to Euna Grants (eCivis), behind a subscriber login.
- **Colorado**: blocked: colorado.gov agency sites turn scripts away; cde.state.co.us robots.txt disallows all crawlers.
- **Delaware**: no current list found: Past awards on data.delaware.gov; no open-call dataset.
- **Hawaii**: left out by decision: HANDS, Hawaii Awards and Notices Data System (undocumented JSON, mostly procurement).
- **Idaho**: web pages only, no list built: Education, Serve Idaho, Health and Welfare, and Parks and Recreation grant pages.
- **Indiana**: blocked: gn.ecivis.com robots.txt disallows all crawlers; in.gov terms bar storing its content in a retrieval system.
- **Louisiana**: blocked: The arts division's robots.txt disallows ClaudeBot; health, law enforcement, volunteer and parks sites turn scripts away.
- **Maine**: blocked: maine.gov turns scripts away, robots.txt included.
- **Michigan**: web pages only, no list built: MI Funding Hub (not practical: its search page has no grant rows without script, and its site map lists about 1,500 grant pages).
- **Nebraska**: blocked: nebraska.gov terms bar robots and scrapers without written permission.
- **Nevada**: blocked: airtable.com robots.txt disallows the state's shared grant view.
- **New Hampshire**: blocked: nh.gov agency sites turn scripts away.
- **New Mexico**: blocked: New Mexico Arts (Cultural Affairs terms bar reproducing its sites' content without permission).
- **Oklahoma**: web pages only, no list built: oklahoma.gov pages (skipped by decision 2026-11-27: Tyler Technologies terms bar bots).
- **Oregon**: no current list found: Two housing datasets on data.oregon.gov, both empty.
- **Pennsylvania**: left out by decision: pa.gov Discover State Grants (the site's own search proxy).
- **Rhode Island**: blocked: gn.ecivis.com robots.txt disallows all crawlers.
- **South Dakota**: web pages only, no list built: Department of Social Services and Arts Council pages (skipped by decision 2026-11-27: the sd.gov disclaimer has no readable text and the Arts Council's robots.txt couldn't be read).
- **Texas**: blocked: txsmartbuy.gov robots.txt disallows all crawlers; no usable terms were confirmed for the eGrants page.
- **Utah**: web pages only, no list built: Utah Funding Opportunities Portal (Looker Studio report); agency pages with no open call for nonprofits found.
- **Vermont**: blocked: agriculture.vermont.gov (its robots.txt disallows ClaudeBot).
- **Virginia**: web pages only, no list built: Governor's Office Grants directory (doesn't say who may apply) and Criminal Justice Services grant pages (every listed deadline has passed): no call entered.
- **Wisconsin**: blocked: wisconsin.gov policy limits agency pages to noncommercial use.

Counted as present but partial, not a statewide list (17): Alabama (1 by hand), Arkansas (1 agency), Connecticut (2 by hand), Georgia (1 by hand), Kansas (1 by hand), Kentucky (1 agency), Maryland (short list), Massachusetts (11 by hand), Minnesota (2 agencies), Mississippi (3 by hand), Missouri (3 agencies), Montana (1 agency), North Carolina (1 by hand), North Dakota (1 agency), South Carolina (1 by hand), Tennessee (1 agency), Wyoming (1 agency). Other lists may be incomplete too; see [state-coverage.md](state-coverage.md).

## (e) Method and limits

- Nothing new was crawled. This counts what the project already holds.
- Hand-kept program: an entry in data/local-<ST>.json that names the county. Statewide entries are not local. A city program counts for its county although it serves only the city. Entries between rounds count.
- HUD-funded local government: from data/funders.json.gz. It is a funder to ask, not an open call, and a city counts only for the one county the Census file puts it in.
- Foundation or United Way: based in the county's state, not marked preselected only, and shown to give more than half of all grants on its latest return in that state. One not shown to is left out, including a return with no recipient addresses: a grant with no state recorded is not counted as in the state. A funder that passes counts for a county when it is based there or one of its kept grants (the largest, up to 40) went to a place there. Smaller grants are not seen. A funder that serves a region across state lines can be left out of both states.
- A grant in the past does not mean the funder takes applications or serves the whole county.
- Choice: thin counties (225). **Recommended:** keep them counted but show them as a separate "thin" tier everywhere (this report, "thin": true in data/county-sources.json.gz, any future screen), because they are real in-state grants but not evidence that the funder takes applications. The other choice is to drop them from the with-a-source total.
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
- Florida, Charlotte County: [Charlotte County government](https://www.charlottecountyfl.gov/). Its robots.txt keeps ClaudeBot out.
- Florida, Highlands County: [Highlands County government](https://www.highlandsfl.gov/). Its terms are an unfilled template that restricts reproduction and other use without written permission.
- Florida, statewide or regional: [Suwannee Valley Community Foundation (Columbia, Hamilton, Lafayette, Suwannee and Union)](https://www.jaxcf.org/suwannee-valley-community-foundation/). The site's terms bar using it commercially without permission.
- Georgia, statewide or regional: [Georgia Council for the Arts](https://gaarts.org/). Its robots.txt answered 403, so what it allows can't be confirmed.
- Georgia, Dade County: [Community Foundation of Greater Chattanooga](https://www.cfgc.org/). Its robots.txt closes the terms page to automated reading, so the terms can't be confirmed.
- Georgia, Meriwether County: [Diverse Power](https://www.diversepower.com/). Its robots.txt keeps ClaudeBot out.
- North Carolina, statewide or regional: [North Carolina state agencies (nc.gov)](https://www.nc.gov/). The nc.gov terms allow copying for non-commercial use only.
- South Carolina, statewide or regional: [South Carolina Humanities](https://schumanities.org/). Its robots.txt keeps ClaudeBot out.
- South Carolina, statewide or regional: [South Carolina Department of Education](https://ed.sc.gov/). Its terms bar reproducing the site's material without permission.
- South Carolina, statewide or regional: [South Carolina Developmental Disabilities Council](https://scddc.sc.gov/). Its robots.txt answered 400, so what it allows can't be confirmed.
