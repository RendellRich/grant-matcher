// The "Recurring local government programs" tab (localprograms.ts). Not open calls: no deadline, no countdown.
import { type FundersMeta } from "./funders";
import { LOCAL_TITLE, RECURRING_LABEL, countTier, publicServicesCeiling, type LocalProgram } from "./localprograms";

const dollars = (v: number) => `$${v.toLocaleString("en-US")}`;
const Sep = () => <><span class="sep" aria-hidden="true"> · </span><span class="sr-only">, </span></>;
const NewTab = () => <span class="sr-only"> (opens in a new tab)</span>;

export function LocalProgramCard({ p, info, state }: { p: LocalProgram; info: FundersMeta; state: string }) {
  const f = p.funder;
  const facts = [
    `${f.kind}, ${state}`,
    f.area && f.area !== f.name ? f.area : "",
    `HUD FY ${info.fiscal_year} CDBG ${dollars(p.cdbg)}`,
  ].filter(Boolean);
  return (
    <div class="funder local-program">
      <h3>{f.name}</h3>
      <p class="facts">{facts.map((fact, i) => <span key={fact}>{i ? <Sep /> : null}{fact}</span>)}</p>
      <p>Public services can use up to 15% of this (about {dollars(publicServicesCeiling(p.cdbg))}, an estimate).</p>
      <p class="recurring">{RECURRING_LABEL}</p>
      <p class="quiet">
        {p.place ? "Covers a place you listed." : "In your state."}
        {p.themes.length ? ` Your work touches ${p.themes.join(", ")}.` : ""}
        {` Source: HUD FY ${info.fiscal_year} formula allocations (as of ${info.hud_as_of}).`}
      </p>
      {f.website ? (
        <p><a class="funder-site" href={f.website} target="_blank" rel="noopener noreferrer">
          Website<span class="sr-only"> for {f.name}</span><NewTab />
        </a></p>
      ) : <p class="quiet funder-none">No website listed.</p>}
    </div>
  );
}

/** The panel's content. No hooks, so it can be read straight in tests. */
export function LocalProgramsView({ list, info, state, stateName }: { list: LocalProgram[]; info: FundersMeta; state: string; stateName: string }) {
  const shown = list.filter((p) => p.tier !== "Long shot");
  const strong = countTier(list, "Strong"), possible = countTier(list, "Possible");
  return (
    <>
      <p class="note">
        <strong>{LOCAL_TITLE}.</strong> {list.length.toLocaleString("en-US")} {stateName} {list.length === 1 ? "government gets" : "governments get"} HUD
        CDBG money, and many usually run a yearly process to fund local nonprofits, so each is listed once. These are not open
        calls, have no deadline here and are counted apart from your grant matches. Governments that get only HOME money are
        not listed, since HOME mostly funds housing developers.
      </p>
      <p class="quiet" role="status">
        {strong.toLocaleString("en-US")} strong and {possible.toLocaleString("en-US")} possible for your places and work
        {shown.length < list.length ? ` (${(list.length - shown.length).toLocaleString("en-US")} more in ${stateName} don't match either)` : ""}.
      </p>
      {shown.length ? (
        <ul class="entries">
          {shown.map((p) => <li key={p.funder.id}><LocalProgramCard p={p} info={info} state={state} /></li>)}
        </ul>
      ) : null}
      <p class="quiet">
        Sources: HUD's FY {info.fiscal_year} formula allocations and the Census Bureau's {info.census_year} Government Units
        listing. A website is the one the government reported to the Census Bureau. It isn't checked here, so make sure it
        is the government's own before you rely on it.
      </p>
    </>
  );
}
