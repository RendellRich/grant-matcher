// "What the data covers": how many of each state's registered foundations the site holds
// (grantmatch/coverage.py writes data/coverage.json). Opened from the footer, loaded only when asked for.
import { useState } from "preact/hooks";
import { loadCoverage, type Coverage, type Meta } from "./data";
import { coverageFacts, coverSentences, stamp } from "./coveragegen";
import { STATE_NAMES } from "./profile";

/** Where each state's own grant list comes from, in the words the footer used to give them all in one paragraph. */
export const STATE_SOURCES: Record<string, string> = {
  FL: "Florida data from the Department of Financial Services Catalog of State Financial Assistance, and state agency calls, county and city programs and community foundation grant cycles entered by hand from each program's own page, with the date each was checked. A weekly job rereads the pages it may read and flags changes for a person; the rest are left to be checked by hand. The state catalog is shown with the Department of Financial Services' permission, given by phone on 2026-12-01; written confirmation is pending.",
  CA: "California data from the California Grants Portal, published by the California State Library.",
  IL: "Illinois data from the Catalog of State Financial Assistance's list of open funding notices, kept by the Governor's Office of Management and Budget.",
  IA: "Iowa data from the posted funding opportunities on IowaGrants.gov.",
  OH: "Ohio data from the Ohio Grants Partnership's list of current funding opportunities.",
  WV: "West Virginia data from the state's list of available grants on grants.wv.gov.",
  NJ: "New Jersey data from the Department of the Treasury's list of state grant opportunities.",
  NY: "New York data from the Statewide Financial System's public search for grant opportunities.",
  DC: "District of Columbia data from the District Grants Clearinghouse on DC.gov, licensed CC BY 3.0 and reformatted.",
  MN: "Minnesota data from the Department of Health's and the Office of Justice Programs' grant pages only.",
  AR: "Arkansas data from the Arkansas Arts Council's art grants page only.",
  MD: "Maryland data from the State Grants table on the Department of Commerce's nonprofit page only, a short list.",
  WY: "Wyoming data from the Wyoming Arts Council's grant pages only.",
  MT: "Montana data from the Montana Arts Council's grant pages only.",
  MO: "Missouri data from the Department of Natural Resources' grant notices, the Arts Council's grant pages and ServMO's grant page only, reformatted.",
  KY: "Kentucky data from the Kentucky Arts Council's grant pages only.",
  NC: "North Carolina data from the Grant Opportunities table on NC.gov, a catalog of programs and not dated calls.",
  WA: "Washington data from the state-funded listings on FundHubWA, the Department of Commerce's funding portal.",
  WI: "Wisconsin data from the Department of Health Services' list of current grant solicitations only.",
  MI: "Michigan data from the MI Funding Hub's grant pages, read a few at a time each week; not every Michigan call.",
  TX: "Texas data from the Health and Human Services Commission's Request for Applications table and the Texas Register's grant notices only.",
};
const OTHER_STATES = "County, city, community foundation and other programs, and some statewide ones, are entered by hand from each program's own page; these lists are partial.";

/** The sources as a table (what each is, how often it refreshes, when it last did), then one state's own list. */
/** What one state's list is made from. Florida's says so while its state catalog is held. */
export const stateSource = (pick: string, meta: Meta | null) =>
  pick === "FL" && meta?.florida_held
    ? `Florida's state catalog (the Department of Financial Services Catalog of State Financial Assistance) is ${meta.florida_held.why}, held since ${meta.florida_held.since}. What remains is state agency calls, county and city programs and community foundation grant cycles entered by hand from each program's own page, with the date each was checked.`
    : STATE_SOURCES[pick] ?? `${STATE_NAMES[pick]}: ${OTHER_STATES}`;

export function SourcesTable({ meta, state }: { meta: Meta | null; state: string }) {
  // The visitor's own pick, else the profile's state, which can arrive after this mounts.
  const [picked, setPick] = useState("");
  const pick = picked || state;
  const states = Object.keys(STATE_NAMES).sort((a, b) => STATE_NAMES[a].localeCompare(STATE_NAMES[b]));
  const progs = meta?.programs?.[pick];
  const flPaused = meta?.florida_paused;
  return (
    <div class="sources">
      <div class="table-wrap" role="region" aria-label="Where the data comes from" tabIndex={0}>
        <table class="coverage-table sources-table">
          <thead>
            <tr><th scope="col">Source</th><th scope="col">What it is</th><th scope="col">Refreshes</th><th scope="col">Last refreshed</th></tr>
          </thead>
          <tbody>
            <tr><th scope="row">Grants.gov API</th><td>Federal grants and forecasts that list nonprofits as eligible</td><td>Twice a day</td><td class="num">{stamp(meta?.federal) || "Shown above each list"}</td></tr>
            <tr><th scope="row">IRS e-file returns</th><td>Private and community foundations, from Form 990-PF and Form 990 Schedule I</td><td>Monthly</td><td>Each card's "IRS data last checked"</td></tr>
            <tr><th scope="row">State catalogs and lists</th><td>Each state's own grant list, where one can be read (pick a state below)</td><td>{meta?.florida_held ? "Weekly; Florida's state catalog is off pending permission" : flPaused ? "Weekly; Florida's is paused" : "Weekly"}</td><td>Above each state's list</td></tr>
            <tr><th scope="row">Pages read by hand</th><td>County, city, community foundation and other local programs; partial lists</td><td>Checked by hand</td><td>On each card</td></tr>
            <tr><th scope="row">HUD and the Census Bureau</th><td>Local funders to ask: governments that get HUD formula money, not open grant calls</td><td>Each fiscal year</td><td>{meta?.funders ? `FY ${meta.funders.fiscal_year}` : ""}</td></tr>
          </tbody>
        </table>
      </div>
      <div class="field state-source">
        <label for="src-state">State lists: where each state's comes from</label>
        <select id="src-state" value={pick} onChange={(e) => setPick((e.target as HTMLSelectElement).value)}>
          {pick ? null : <option value="" disabled>Choose a state</option>}
          {states.map((c) => <option value={c} key={c}>{STATE_NAMES[c]}</option>)}
        </select>
        <p aria-live="polite">{pick ? stateSource(pick, meta) : ""}{progs?.updated ? ` Last read ${stamp(progs.updated)}.` : ""}</p>
      </div>
    </div>
  );
}

export interface CoverageRow {
  state: string;
  name: string;
  registered: number;
  efiled: number;
  listed: number;
  share: string;
  giving: number;
  community: number;
}

const num = (v: number) => v.toLocaleString("en-US");
const pct = (v: number | null | undefined) => (v == null ? "" : `${Math.round(v * 100)}%`);

/** One row per state, by name. Places the profile form doesn't offer (territories and military
 * addresses) share one last row. */
export function coverageRows(c: Coverage): CoverageRow[] {
  const rows: CoverageRow[] = [];
  const blank = (state: string, name: string): CoverageRow => ({ state, name, registered: 0, efiled: 0, listed: 0, share: "", giving: 0, community: 0 });
  const other = blank("other", "Territories and military addresses");
  for (const s of c.states) {
    if (!(s.private.registered || s.private.listed || s.community.listed)) continue;
    const named = s.state in STATE_NAMES;
    const row = named ? blank(s.state, STATE_NAMES[s.state]) : other;
    row.registered += s.private.registered;
    row.efiled += s.private.efiled;
    row.listed += s.private.listed;
    row.giving += s.private.giving_here + s.community.giving_here;
    row.community += s.community.listed;
    if (named) rows.push(row);
  }
  rows.sort((a, b) => a.name.localeCompare(b.name));
  if (other.registered || other.listed || other.community) rows.push(other);
  for (const r of rows) r.share = r.efiled ? pct(r.listed / r.efiled) : "";
  return rows;
}

/** The sentence above the table: the national totals in words. */
export function coverageSummary(c: Coverage): string {
  const p = c.national.private;
  const years = c.filing_years.length ? `${c.filing_years[0]} to ${c.filing_years[c.filing_years.length - 1]}` : "the last two years";
  return `${num(p.registered)} private foundations are registered with the IRS, and ${num(p.efiled)} of them filed a return electronically in ${years}. `
    + `${num(p.listed)} are listed here (${pct(p.listed_share)}), with ${num(c.national.community.listed)} community foundations, public foundations and United Ways, `
    + `across ${c.national.states_with_data} states and territories.`;
}

export function CoverageNote({ meta, state }: { meta: Meta | null; state: string }) {
  const [data, setData] = useState<Coverage | "loading" | "error" | null>(null);
  function open(ev: Event) {
    if (!(ev.currentTarget as HTMLDetailsElement).open || data || !meta?.coverage) return;
    setData("loading");
    loadCoverage().then(setData).catch(() => setData("error"));
  }
  return (
    <details id="coverage" class="filters coverage" onToggle={open}>
      <summary>What the data covers</summary>
      <div class="coverage-body">
        {meta && state ? (
          <>
            <h3 class="cover-h">What we cover in {coverageFacts(meta, state).name}</h3>
            <ul class="cover-list">{coverSentences(coverageFacts(meta, state), data && typeof data === "object" ? data : null).map((t) => <li key={t}>{t}</li>)}</ul>
          </>
        ) : null}
        <SourcesTable meta={meta} state={state} />
        <p>Federal grants cover the whole country. Foundations cover every state. State grants cover Florida, California, Illinois, Iowa, Ohio, West Virginia, New Jersey, New York, the District of Columbia, Minnesota (two agencies only), Arkansas (arts council only), Maryland (a short list), Montana (arts council only), Missouri (three agencies' pages), Kentucky (arts council only), Wyoming (arts council only), North Carolina (a catalog of programs), Washington (state-funded listings), Wisconsin (one agency), Michigan (grant pages read a few at a time) and Texas (two lists), plus partial lists entered by hand for the other states (state, county, city, community foundation and other local programs); county, city, community foundation and other local programs cover Florida, with partial hand-kept lists for some counties in Alabama, Alaska, Arizona, Arkansas, California, Colorado, Delaware, Georgia, Idaho, Illinois, Indiana, Iowa, Kansas, Kentucky, Louisiana, Maryland, Massachusetts, Michigan, Minnesota, Mississippi, Montana, Nevada, New Jersey, New Mexico, New York, North Carolina, North Dakota, Ohio, Oklahoma, Oregon, Pennsylvania, South Carolina, South Dakota, Tennessee, Texas, Vermont, Virginia, Washington and West Virginia.</p>
        {data === "loading" ? <p>Loading the state-by-state counts.</p> : null}
        {data === "error" ? <p class="error">The state-by-state counts could not be loaded right now.</p> : null}
        {data && typeof data === "object" ? (
          <>
            <p>{coverageSummary(data)}</p>
            <p>A foundation is listed only when its latest return shows grants to organizations and it doesn't say it only funds charities it picks itself, so the listed share is never meant to reach 100%.</p>
            <div class="table-wrap" role="region" aria-label="Foundation coverage by state" tabIndex={0}>
              <table class="coverage-table">
                <thead>
                  <tr>
                    <th scope="col">State</th>
                    <th scope="col" class="n">Registered</th>
                    <th scope="col" class="n">E-filed</th>
                    <th scope="col" class="n">Listed</th>
                    <th scope="col" class="n">Share</th>
                    <th scope="col" class="n">Community</th>
                    <th scope="col" class="n">Giving here</th>
                  </tr>
                </thead>
                <tbody>
                  {coverageRows(data).map((r) => (
                    <tr key={r.state}>
                      <th scope="row">{r.name}</th>
                      <td class="n">{num(r.registered)}</td>
                      <td class="n">{num(r.efiled)}</td>
                      <td class="n">{num(r.listed)}</td>
                      <td class="n">{r.share}</td>
                      <td class="n">{num(r.community)}</td>
                      <td class="n">{num(r.giving)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>Registered and E-filed count private foundations based in the state, from the IRS Exempt Organizations Business Master File and e-file index. Share is Listed out of E-filed. Community counts listed community foundations, public foundations and United Ways. Giving here counts every listed funder based in the state or with grants there. Counted {data.made_at.slice(0, 10)}.</p>
          </>
        ) : null}
      </div>
    </details>
  );
}
