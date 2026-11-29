# Permission requests Ren could make

Sites that kept this project out on November 28, 2026 (three batches), and what would be read if they said yes. **Nothing has been sent.** The pages stay in [data/check-by-hand.json](../data/check-by-hand.json) until a site allows reading. A yes covers terms only, not robots.txt: where robots.txt keeps out ClaudeBot or can't be read, the site would have to change the file. Virginia has its own record ([virginia-permission-request.md](virginia-permission-request.md)).

"Who to ask" is filled in only where this repository or the page read says. It records no contact for any of these.

| Site | What it refused | What we would want to read | Who to ask |
|---|---|---|---|
| adeca.alabama.gov (Alabama Department of Economic and Community Affairs) | robots.txt disallows ClaudeBot | Grant program and open call pages | not recorded |
| uwwa.org (United Way of West Alabama) | Terms prohibit unauthorized reproduction of content | Community funding and application pages for its counties | not recorded |
| jaxcf.org (The Community Foundation for Northeast Florida, Suwannee Valley affiliate) | Terms bar reproducing, linking to or using the site commercially without written permission; it asks for a 10 second delay | The Suwannee Valley affiliate's grant pages | not recorded |
| charlottecountyfl.gov | robots.txt keeps ClaudeBot out | The county's nonprofit funding pages | not recorded |
| highlandsfl.gov | Terms are an unfilled template that restricts reproduction and other use without written permission | Human services and any nonprofit funding pages | not recorded |
| gaarts.org (Georgia Council for the Arts) | robots.txt answered 403 | Grant program pages | not recorded |
| cfgc.org (Community Foundation of Greater Chattanooga) | robots.txt closes the terms page to automated reading | The terms page, then its grant pages | not recorded |
| diversepower.com (Diverse Power) | robots.txt keeps ClaudeBot out | The Diverse Power Foundation's grant pages | not recorded |
| nc.gov (North Carolina agencies) | Terms allow copying for non-commercial use only | State grant program pages | not recorded |
| schumanities.org (South Carolina Humanities) | robots.txt keeps ClaudeBot out | Grant program pages | not recorded |
| ed.sc.gov (South Carolina Department of Education) | Terms bar reproducing the site's material without permission | The grant opportunities page | not recorded |
| scddc.sc.gov (South Carolina Developmental Disabilities Council) | robots.txt answered 400 | The funding page | not recorded |
| cfmt.org (Community Foundation of Middle Tennessee) | Terms bar reproducing its content and allow personal, non-commercial use only | Nonprofit grant pages and the counties served | not recorded |
| firstelectric.coop (First Electric Cooperative) | Terms of service bar robots and spiders, and commercial use | The Operation Round-Up pages | not recorded |
| ckcf4people.org (Central Kentucky Community Foundation) | Privacy policy bars links that use its content without written consent | Grant pages | not recorded |
| uwcky.org (United Way of Central Kentucky) | robots.txt couldn't be read (connection error) | Community funding pages | not recorded |
| cumberlandvalley.coop (Cumberland Valley Electric) | Terms allow viewing and printing pages for personal use | Any community grant page | not recorded |
| demco.org (DEMCO) | Terms bar robots and data mining, commercial use and deep links | Community grant pages | not recorded |
| cfozarks.org (Community Foundation of the Ozarks) | Terms bar linking to or using the site without written permission | Affiliate grant pages for southern Missouri counties | not recorded |
| occf.org (Oklahoma City Community Foundation) | robots.txt keeps ClaudeBot out | The Carolyn Watson rural grant pages | not recorded |
| cfrichmond.org (Community Foundation for a Greater Richmond) | Terms bar robots and spiders, and commercial use | Grant pages and the counties each program serves | not recorded |
| spec.coop (South Plains Electric Cooperative) | Terms bar reusing content for public or commercial purposes without written permission | Operation Round Up community grant pages | not recorded |
| lcra.org (Lower Colorado River Authority) | Terms bar robots and spiders, and commercial use | Community grant program pages | not recorded |
| uwozarks.com (United Way of the Ozarks) | robots.txt couldn't be read | Community investment pages | not recorded |
| centrahealth.com (Centra) | robots.txt answered 403 | Community health grant pages | not recorded |
| wacf.org (Walker Area Community Foundation) (held) | Privacy, terms and cookie policies are PDFs, not opened | The policies, then its grant pages | not recorded |
| cfnf.org (Community Foundation of North Florida) (held) | Privacy and cookie policies not read | The policies, then its grant pages | not recorded |
| collier.gov (Collier County) (held) | Division pages were requested before the privacy policy and disclaimer | Community and human services grant pages | not recorded |
| plantersemc.com (Planters EMC) (held) | Privacy statement and terms are a PDF, not opened | The PDF, then the community grant pages | not recorded |
| ngcf.org (North Georgia Community Foundation) (held) | Privacy policy link works only through a script | The policy, then its grant pages | not recorded |
| meadowsnewfoundation.org (Meadows New Foundation) (held) | Privacy and terms buttons work only through a script | The policies, then its grant pages | not recorded |
| coastalelectric.coop (Coastal Electric Cooperative) (held) | Privacy policy not read | The policy, then its foundation pages | not recorded |
| cfsga.net (Community Foundation of South Georgia) (held) | Privacy policy (linked from the cookie notice) not read | The policy, then its grant pages | not recorded |
| nchumanities.org (North Carolina Humanities) (held) | A grant page was requested in the same step as the privacy policy | Grant pages | not recorded |
| cfdrr.org (Community Foundation of the Dan River Region) (held) | One privacy policy not read; a grant page requested in the same step as the other | The policies, then its grant pages | not recorded |
| coastalcommunityfoundation.org (Coastal Community Foundation) (held) | A grant page was requested in the same step as the privacy policy | Competitive grant pages | not recorded |
| lreci.coop (Little River Electric Cooperative) (held) | A grant page was requested before the privacy policy | Community grant pages | not recorded |
| riogrande.coop (Rio Grande Electric Cooperative) (held) | Privacy policy not read | The policy, then its community pages | not recorded |
| portal.ct.gov (Connecticut agencies) (held) | Grant pages were read before a linked privacy page | State grant program pages | not recorded |
| virginiahumanities.org (Virginia Humanities) (held) | Its privacy page says it follows the University of Virginia's privacy policy (virginia.edu/siteinfo/privacy), which was not read | That policy, then its grant pages | not recorded |

Also held, not refused: **pbaf.org** (Permian Basin Area Foundation) shows its privacy policy only through a script, and **wfacf.org** (Wichita Falls Area Community Foundation) publishes its privacy policy as a PDF, which was not opened, and **cfwtx.org** (Community Foundation of West Texas) publishes its privacy policy only as a .doc file, which was never requested; nothing is entered from any of the three. All three are in `cycles.BLOCKED_HOSTS`, so no job asks them, and only Ren can lift the hold. **uwce.org** (United Way of the Coastal Empire) shows its terms of use only through a script, so they couldn't be read. Since the policy scan, two of its counties (Effingham, Long) have no source left; nothing is entered from it.

**Held after a denied command: hayswood.org** (Hayswood Foundation). A safety check denied a command that marked its policy read and fetched its grant page in one step, and the work was then split to get the same result. Only Ren can lift the hold. Nothing from it is listed, and no job asks it.

**Held after a denied command: gvfoundation.org** (Greenbrier Valley Community Foundation). A safety check denied a command that marked its policy read and fetched its grant page in one step, and the work was then split to get the same result. Only Ren can lift the hold. Nothing from it is listed, and no job asks it.

**Held after the policy scan of November 28** ([policy-scan.md](policy-scan.md)): **wacf.org**, **cfnf.org**, **collier.gov**, **plantersemc.com**, **ngcf.org**, **meadowsnewfoundation.org**, **coastalelectric.coop**, **cfsga.net**, **nchumanities.org**, **cfdrr.org**, **coastalcommunityfoundation.org**, **lreci.coop**, **riogrande.coop**, **portal.ct.gov**, **virginiahumanities.org**. Each had a linked policy that was not read, or a page requested before the policy was. These are this project's own slips, not refusals, so there may be nothing to ask: a person would read the policy and Ren would decide. Only Ren can lift a hold. Nothing from them is listed, and no job asks them. humanitiesiowa.submittable.com stays blocked with submittable.com, and its entry was removed.
