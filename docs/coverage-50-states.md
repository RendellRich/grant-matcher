# Coverage of the 50 states and DC

Made by `python -m grantmatch.county_sources` on 2026-11-28; do not edit by hand. Foundation files dated 2026-11-19. County by county ids are in `data/county-sources.json.gz`.

**2,791 of 3,134 county entries have at least one local source; 343 have none.** Only 34 have an actual grant program (entered by hand). The other 2,757 have only funders to ask (833 of them private foundations only): that is not an open call.

## (a) States and kinds of source

present means at least one is held, not that the kind is complete. blocked means grantmatch/states.py records that the state's pages may not or cannot be read. Foundation counts are those that pass the rules in section (e), whether or not a county could be told. HUD-funded governments are funders to ask, not open calls.

| State | State agency grant programs | County government programs | Community foundations | Other local funders |
|---|---|---|---|---|
| Alabama | blocked | missing | present: foundations 10 | present: HUD-funded governments 16; public foundations and United Ways 38; private foundations 223 |
| Alaska | missing | missing | present: foundations 2 | present: HUD-funded governments 1; public foundations and United Ways 7; private foundations 36 |
| Arizona | missing | present: programs 3; counties 1 | present: foundations 14 | present: HUD-funded governments 23; public foundations and United Ways 23; private foundations 155 |
| Arkansas | present: 3 listed (Arkansas, 1 agency) | missing | present: foundations 3 | present: HUD-funded governments 14; public foundations and United Ways 17; private foundations 121 |
| California | present: 157 listed (Grants Portal) | present: programs 6; counties 4 | present: foundations 91 | present: HUD-funded governments 186; public foundations and United Ways 175; private foundations 1,139 |
| Colorado | blocked | missing | present: foundations 23 | present: HUD-funded governments 23; public foundations and United Ways 43; private foundations 243 |
| Connecticut | present: 2 by hand | missing | present: foundations 14 | present: HUD-funded governments 23; public foundations and United Ways 32; private foundations 194 |
| Delaware | missing | missing | present: foundations 1 | present: HUD-funded governments 3; public foundations and United Ways 1; private foundations 33 |
| District of Columbia | present: 8 listed (DC Clearinghouse) | missing | present: foundations 3 | present: HUD-funded governments 1; public foundations and United Ways 6; private foundations 28 |
| Florida | present: 1,297 listed (CSFA), 7 by hand | present: programs 32; counties 11 | present: foundations 35; programs by hand 3 | present: HUD-funded governments 88; public foundations and United Ways 118; private foundations 640; other programs by hand 21 |
| Georgia | missing | missing | present: foundations 43 | present: HUD-funded governments 28; public foundations and United Ways 50; private foundations 297 |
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
| Massachusetts | present: 7 by hand | missing | present: foundations 19 | present: HUD-funded governments 39; public foundations and United Ways 55; private foundations 623 |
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
| North Carolina | blocked | missing | present: foundations 29 | present: HUD-funded governments 34; public foundations and United Ways 61; private foundations 342 |
| North Dakota | present: 3 listed (North Dakota, 1 agency) | missing | present: foundations 5 | present: HUD-funded governments 4; public foundations and United Ways 12; private foundations 41 |
| Ohio | present: 14 listed (Ohio), 6 by hand | missing | present: foundations 63 | present: HUD-funded governments 46; public foundations and United Ways 102; private foundations 758 |
| Oklahoma | missing | missing | present: foundations 7 | present: HUD-funded governments 10; public foundations and United Ways 26; private foundations 225 |
| Oregon | missing | missing | present: foundations 20 | present: HUD-funded governments 19; public foundations and United Ways 22; private foundations 164 |
| Pennsylvania | missing | missing | present: foundations 39 | present: HUD-funded governments 50; public foundations and United Ways 77; private foundations 1,017; other programs by hand 2 |
| Rhode Island | blocked | missing | present: foundations 2 | present: HUD-funded governments 6; public foundations and United Ways 3; private foundations 65 |
| South Carolina | missing | missing | present: foundations 14 | present: HUD-funded governments 22; public foundations and United Ways 16; private foundations 123 |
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

| State | Counties | With any source | Hand-kept program | Funders to ask only | Of those, private foundations only | None |
|---|---|---|---|---|---|---|
| Alabama | 67 | 60 | 0 | 60 | 10 | 7 |
| Alaska | 30 | 23 | 0 | 23 | 12 | 7 |
| Arizona | 15 | 13 | 1 | 12 | 1 | 2 |
| Arkansas | 75 | 59 | 0 | 59 | 33 | 16 |
| California | 58 | 58 | 4 | 54 | 6 | 0 |
| Colorado | 64 | 62 | 0 | 62 | 22 | 2 |
| Connecticut | 8 | 8 | 0 | 8 | 0 | 0 |
| Delaware | 3 | 3 | 0 | 3 | 0 | 0 |
| District of Columbia | 1 | 1 | 0 | 1 | 0 | 0 |
| Florida | 67 | 62 | 16 | 46 | 7 | 5 |
| Georgia | 159 | 120 | 0 | 120 | 52 | 39 |
| Hawaii | 4 | 4 | 0 | 4 | 0 | 0 |
| Idaho | 44 | 39 | 0 | 39 | 11 | 5 |
| Illinois | 102 | 92 | 1 | 91 | 30 | 10 |
| Indiana | 92 | 92 | 0 | 92 | 2 | 0 |
| Iowa | 99 | 97 | 0 | 97 | 30 | 2 |
| Kansas | 105 | 99 | 0 | 99 | 30 | 6 |
| Kentucky | 120 | 86 | 0 | 86 | 30 | 34 |
| Louisiana | 64 | 57 | 0 | 57 | 24 | 7 |
| Maine | 16 | 16 | 0 | 16 | 3 | 0 |
| Maryland | 23 | 23 | 0 | 23 | 2 | 0 |
| Massachusetts | 14 | 14 | 0 | 14 | 0 | 0 |
| Michigan | 83 | 79 | 0 | 79 | 8 | 4 |
| Minnesota | 87 | 84 | 0 | 84 | 22 | 3 |
| Mississippi | 82 | 67 | 0 | 67 | 23 | 15 |
| Missouri | 114 | 95 | 0 | 95 | 51 | 19 |
| Montana | 56 | 52 | 0 | 52 | 23 | 4 |
| Nebraska | 93 | 81 | 0 | 81 | 27 | 12 |
| Nevada | 17 | 13 | 1 | 12 | 6 | 4 |
| New Hampshire | 10 | 10 | 0 | 10 | 1 | 0 |
| New Jersey | 21 | 21 | 0 | 21 | 1 | 0 |
| New Mexico | 33 | 33 | 0 | 33 | 9 | 0 |
| New York | 62 | 62 | 5 | 57 | 6 | 0 |
| North Carolina | 100 | 95 | 0 | 95 | 16 | 5 |
| North Dakota | 53 | 41 | 0 | 41 | 11 | 12 |
| Ohio | 88 | 88 | 0 | 88 | 7 | 0 |
| Oklahoma | 77 | 65 | 0 | 65 | 37 | 12 |
| Oregon | 36 | 33 | 0 | 33 | 8 | 3 |
| Pennsylvania | 67 | 66 | 1 | 65 | 7 | 1 |
| Rhode Island | 4 | 4 | 0 | 4 | 0 | 0 |
| South Carolina | 46 | 41 | 0 | 41 | 10 | 5 |
| South Dakota | 66 | 36 | 0 | 36 | 16 | 30 |
| Tennessee | 95 | 80 | 0 | 80 | 41 | 15 |
| Texas | 254 | 220 | 4 | 216 | 106 | 34 |
| Utah | 29 | 26 | 0 | 26 | 18 | 3 |
| Vermont | 14 | 13 | 0 | 13 | 2 | 1 |
| Virginia | 128 | 116 | 0 | 116 | 31 | 12 |
| Washington | 39 | 35 | 1 | 34 | 5 | 4 |
| West Virginia | 55 | 52 | 0 | 52 | 13 | 3 |
| Wisconsin | 72 | 72 | 0 | 72 | 19 | 0 |
| Wyoming | 23 | 23 | 0 | 23 | 4 | 0 |
| **All** | 3,134 | 2,791 | 34 | 2,757 | 833 | 343 |

## (c) Counties with no local source

343 county entries, plus the county equivalents the county list doesn't hold on its own. Each is listed under what is true of it in these files. No county government site was read for this report, so none of these counties' sites has yet been checked.

### Nothing in these files points here.

- Alabama (2): Cleburne, Pickens.
- Alaska (5): Aleutians East, Petersburg, Skagway, Wrangell, Yakutat.
- Arizona (1): La Paz.
- Arkansas (10): Bradley, Clay, Cleveland, Lee, Newton, Perry, Randolph, St. Francis, Stone, Woodruff.
- Colorado (1): Mineral.
- Florida (3): Hamilton, Lafayette, Union.
- Georgia (15): Candler, Chattahoochee, Early, Echols, Hancock, Macon, Marion, Quitman, Schley, Taliaferro, Telfair, Terrell, Twiggs, Webster, Wilkinson.
- Idaho (2): Butte, Oneida.
- Illinois (4): Gallatin, Hardin, Pope, Stark.
- Iowa (1): Osceola.
- Kansas (3): Greeley, Stanton, Trego.
- Kentucky (18): Anderson, Crittenden, Edmonson, Elliott, Estill, Lee, Lewis, Magoffin, McCreary, Metcalfe, Nicholas, Owsley, Robertson, Rockcastle, Russell, Todd, Wayne, Webster.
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
- Texas (21): Andrews, Borden, Camp, Castro, Cochran, Culberson, Delta, Fisher, Franklin, Glasscock, Hudspeth, Irion, Kenedy, Kent, King, Lipscomb, Loving, Newton, Reagan, Terrell, Upton.
- Utah (2): Beaver, Piute.
- Virginia (5): Amelia, Craig, King and Queen, Spotsylvania, Surry.
- Washington (1): Ferry.

### A foundation or United Way uses a place name found in this county and at least one other, so it was counted for neither.

- Alabama (1): Coffee.
- Arkansas (1): Fulton.
- Georgia (3): Ben Hill, Irwin, Meriwether.
- Idaho (1): Cassia.
- Kansas (1): Logan.
- Minnesota (1): Wadena.
- Mississippi (2): Amite, Wilkinson.
- Missouri (2): Barry, Clinton.
- North Carolina (2): Camden, Pasquotank.
- Oklahoma (1): Tillman.
- South Carolina (1): Jasper.
- South Dakota (2): Deuel, Dewey.
- Texas (3): Dallam, Haskell, Jones.
- Virginia (2): Cumberland, Greensville.
- West Virginia (1): Monroe.

### A funder the rules leave out names a place here (based in another state, giving mostly elsewhere, or preselected charities only).

- Alabama (1): Lamar.
- Alaska (2): Bristol Bay, Lake and Peninsula.
- Arkansas (4): Lincoln, Madison, Poinsett, Searcy.
- Colorado (1): San Juan.
- Florida (2): Jefferson, Wakulla.
- Georgia (16): Berrien, Bleckley, Clay, Dade, Decatur, Dodge, Effingham, Lincoln, Long, Screven, Stewart, Taylor, Treutlen, Wayne, Wheeler, Worth.
- Idaho (2): Bear Lake, Benewah.
- Illinois (5): Calhoun, Massac, Pulaski, Saline, Wabash.
- Kansas (2): Harper, Ness.
- Kentucky (14): Bath, Bell, Breckinridge, Carlisle, Cumberland, Larue, Leslie, Lincoln, Martin, Menifee, Monroe, Powell, Pulaski, Wolfe.
- Louisiana (4): Caldwell, Concordia, Morehouse, St. James.
- Michigan (1): Luce.
- Minnesota (1): Lincoln.
- Mississippi (5): Franklin, Jasper, Kemper, Tishomingo, Wayne.
- Missouri (8): Bates, Butler, Dunklin, Hickory, McDonald, Mississippi, St. Clair, Texas.
- Montana (1): Roosevelt.
- Nebraska (3): Boyd, Butler, Pierce.
- Nevada (3): Esmeralda, Lander, Lincoln.
- North Carolina (3): Caswell, Currituck, Tyrrell.
- North Dakota (7): Cavalier, Dunn, Griggs, McHenry, McIntosh, Mercer, Towner.
- Oklahoma (4): Beaver, Jackson, Jefferson, McIntosh.
- Oregon (2): Sherman, Wheeler.
- Pennsylvania (1): Sullivan.
- South Carolina (3): Allendale, McCormick, Union.
- South Dakota (14): Aurora, Beadle, Bennett, Buffalo, Clark, Fall River, Hand, Hanson, Hutchinson, Jerauld, Mellette, Miner, Tripp, Union.
- Tennessee (5): Fayette, Houston, Scott, Smith, Van Buren.
- Texas (5): Kinney, McCulloch, Mills, Sabine, Titus.
- Utah (1): San Juan.
- Vermont (1): Essex.
- Virginia (5): Lunenburg, Manassas Park, Mecklenburg, Page, Westmoreland.
- Washington (3): Pend Oreille, Skamania, Wahkiakum.
- West Virginia (1): Pendleton.

### A foundation or United Way uses a place name found in this county and at least one other, so it was counted for neither. A funder the rules leave out names a place here (based in another state, giving mostly elsewhere, or preselected charities only).

- Alabama (3): Bibb, Marion, Russell.
- Arizona (1): Apache.
- Arkansas (1): Phillips.
- Georgia (5): Banks, Mitchell, Pierce, Talbot, Ware.
- Illinois (1): Marion.
- Iowa (1): Adams.
- Kentucky (2): Knox, Laurel.
- Minnesota (1): Sibley.
- Missouri (2): Reynolds, Scott.
- Montana (1): Madison.
- Oklahoma (1): Okfuskee.
- South Carolina (1): Hampton.
- South Dakota (1): Ziebach.
- Texas (5): Archer, Cass, Grimes, Hamilton, Yoakum.
- West Virginia (1): Lincoln.

### Not listed in data/counties.json.gz, so nothing can be matched to it.

- Hawaii: Kalawao County.
- Rhode Island: Bristol County.
- Virginia: James City County.

Each of these shares one entry with a city or county of the same name, so the two can't be told apart here and what is counted may belong to only one of them: Baltimore (Maryland); St. Louis (Missouri); Fairfax, Franklin, Richmond, Roanoke (Virginia).

## (d) States without state-level coverage

28 of 51 hold no state agency grant program. Reasons are from grantmatch/states.py:

- **Alabama** (blocked): blocked: adeca.alabama.gov (its robots.txt disallows ClaudeBot).
- **Alaska** (missing): left out by decision: State of Alaska Online Public Notices (RSS of every notice; a few are grants).
- **Arizona** (missing): no current list found: grants.az.gov points to Euna Grants (eCivis), behind a subscriber login.
- **Colorado** (blocked): blocked: colorado.gov agency sites turn scripts away; cde.state.co.us robots.txt disallows all crawlers.
- **Delaware** (missing): no current list found: Past awards on data.delaware.gov; no open-call dataset.
- **Georgia** (missing): web pages only, no list built: Georgia Grants Portal (no applications available) and Criminal Justice Coordinating Council pages (no call ahead that a nonprofit can apply to).
- **Hawaii** (missing): left out by decision: HANDS, Hawaii Awards and Notices Data System (undocumented JSON, mostly procurement).
- **Idaho** (missing): web pages only, no list built: Education, Serve Idaho, Health and Welfare, and Parks and Recreation grant pages.
- **Indiana** (blocked): blocked: gn.ecivis.com robots.txt disallows all crawlers; in.gov terms bar storing its content in a retrieval system.
- **Louisiana** (blocked): blocked: The arts division's robots.txt disallows ClaudeBot; health, law enforcement, volunteer and parks sites turn scripts away.
- **Maine** (blocked): blocked: maine.gov turns scripts away, robots.txt included.
- **Michigan** (missing): web pages only, no list built: MI Funding Hub (not practical: its search page has no grant rows without script, and its site map lists about 1,500 grant pages).
- **Nebraska** (blocked): blocked: nebraska.gov terms bar robots and scrapers without written permission.
- **Nevada** (blocked): blocked: airtable.com robots.txt disallows the state's shared grant view.
- **New Hampshire** (blocked): blocked: nh.gov agency sites turn scripts away.
- **New Mexico** (blocked): blocked: New Mexico Arts (Cultural Affairs terms bar reproducing its sites' content without permission).
- **North Carolina** (blocked): blocked: nc.gov terms allow copying for non-commercial use only.
- **Oklahoma** (missing): web pages only, no list built: oklahoma.gov pages (skipped by decision 2026-11-27: Tyler Technologies terms bar bots).
- **Oregon** (missing): no current list found: Two housing datasets on data.oregon.gov, both empty.
- **Pennsylvania** (missing): left out by decision: pa.gov Discover State Grants (the site's own search proxy).
- **Rhode Island** (blocked): blocked: gn.ecivis.com robots.txt disallows all crawlers.
- **South Carolina** (missing): web pages only, no list built: South Carolina Arts Commission grants page (one agency; rolling grants paused).
- **South Dakota** (missing): web pages only, no list built: Department of Social Services and Arts Council pages (skipped by decision 2026-11-27: the sd.gov disclaimer has no readable text and the Arts Council's robots.txt couldn't be read).
- **Texas** (blocked): blocked: txsmartbuy.gov robots.txt disallows all crawlers; no usable terms were confirmed for the eGrants page.
- **Utah** (missing): web pages only, no list built: Utah Funding Opportunities Portal (Looker Studio report); agency pages with no open call for nonprofits found.
- **Vermont** (blocked): blocked: agriculture.vermont.gov (its robots.txt disallows ClaudeBot).
- **Virginia** (missing): web pages only, no list built: Governor's Office Grants directory (no years, no eligibility) and Criminal Justice Services grants page (no deadline ahead): no call entered.
- **Wisconsin** (blocked): blocked: wisconsin.gov policy limits agency pages to noncommercial use.

Counted as present but partial, not a statewide list (13): Arkansas (1 agency), Connecticut (2 by hand), Kansas (1 by hand), Kentucky (1 agency), Maryland (short list), Massachusetts (7 by hand), Minnesota (2 agencies), Mississippi (3 by hand), Missouri (3 agencies), Montana (1 agency), North Dakota (1 agency), Tennessee (1 agency), Wyoming (1 agency). Other lists may be incomplete too; see [state-coverage.md](state-coverage.md).

## (e) Method and limits

- Nothing new was crawled. This counts what the project already holds.
- Hand-kept program: an entry in data/local-<ST>.json that names the county. Statewide entries are not local. A city program counts for its county although it serves only the city. Entries between rounds count.
- HUD-funded local government: from data/funders.json.gz. It is a funder to ask, not an open call, and a city counts only for the one county the Census file puts it in.
- Foundation or United Way: based in the county's state, not marked preselected only, and more than half of all grants on its latest return went to that state. It counts for a county when it is based there or one of its kept grants (the largest, up to 40) went to a place there. Smaller grants are not seen. A funder that serves a region across state lines can be left out of both states.
- A grant in the past does not mean the funder takes applications or serves the whole county.
- A place counts only when its name is in exactly one county of the state, by the Census places file. Cities that cross county lines (New York City, Houston, Chicago and Atlanta among them) therefore place no foundation, and mailing names that are not Census places, or are abbreviated differently, are missed (a few consolidated city and county names are read).
- The county list has 3,134 entries against 3,143 county equivalents in the 2020 Census: 6 pairs share one entry and 3 are absent (section (c)). Connecticut is listed by its 8 former counties, not the planning regions.
- The county government sites themselves have not been surveyed in this batch. Earlier checks of large counties are in [county-coverage.md](county-coverage.md).
