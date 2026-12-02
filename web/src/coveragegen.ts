// What the site covers, said once. One generator reads meta.json (what each state's lists hold and when they were read)
// and coverage.json (how many registered foundations the files hold) and feeds the page's top line, the "What we cover
// in [state]" block, the Plans view's counts and the upgrade counts. Paused and thin states are named plainly.
import type { Coverage, Meta } from "./data";
import { count } from "./plancopy";
import { ELIGIBILITY_UNSTATED } from "./score";
import { STATE_NAMES } from "./profile";

export const stamp = (iso: string | undefined): string => {
  if (!iso) return "";
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T12:00:00` : iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
};

/** state: the state's own catalog. held: Florida's catalog is off the site, so only hand-kept programs. local: county and
 *  city programs only. hand: state programs entered by hand only. none: no programs file. */
export type Kind = "state" | "held" | "local" | "hand" | "none";

export interface Facts {
  state: string;
  name: string;
  foundations: boolean;
  programs: number | null;
  kind: Kind;
  /** Why reading this state's list is paused, while it is. */
  paused: string | null;
  /** When the federal grants were last read, and when this state's programs were, as dates or "". Kept apart so one
   *  source's newer date never makes another look fresher than it is. */
  federalChecked: string;
  programsChecked: string;
}

export function coverageFacts(meta: Meta | null, st: string): Facts {
  const name = STATE_NAMES[st] ?? st;
  const fl = st === "FL";
  const p = meta?.programs?.[st];
  const have = fl ? Boolean(meta?.florida) : Boolean(p);
  const kind: Kind = !have ? "none" : fl ? (meta?.florida_held ? "held" : "state") : p?.local_only ? (p.local && !p.mixed ? "local" : "hand") : "state";
  return {
    state: st, name, foundations: Boolean(meta?.states.includes(st)), kind,
    programs: fl ? meta?.florida_count ?? null : p?.count ?? null,
    paused: (fl ? meta?.florida_paused : p?.paused) ?? null,
    federalChecked: stamp(meta?.federal),
    programsChecked: stamp(fl ? meta?.florida_updated : p?.updated),
  };
}

/** The programs the top line calls "open to nonprofits": open to nonprofits, not set aside for a named organization, and
 *  saying who may apply (a list that never does is not counted as open). The Florida tab ranks these and the unstated ones
 *  too, and says so apart (callsTally). grantmatch/export_web.py counted() is the same rule and writes it into meta.json;
 *  tests/fixtures/program-pool.json pins both. */
export const programPool = (records: { nonprofit_eligible: boolean; earmark?: boolean; applicant_types?: string }[]): number =>
  records.filter((r) => r.nonprofit_eligible && !r.earmark && !ELIGIBILITY_UNSTATED.test(r.applicant_types ?? "")).length;

const programsWord = (f: Facts) => {
  const n = f.programs === null ? "" : `${count(f.programs)} `;
  return f.kind === "held" ? `${n}county, city and agency programs`
    : f.kind === "local" ? `${n}county and city programs`
    : f.kind === "hand" ? `${n}programs entered by hand`
    : f.programs === 0 ? "programs that don't say who may apply"
    : `${n}programs open to nonprofits`;
};

/** The top line of the page: "Federal grants, Ohio foundations and 87 programs open to nonprofits. Federal grants checked
 *  Nov 13, 2026; Ohio programs checked Nov 19, 2026." The two dates are never merged into one. */
export function heroLine(f: Facts): string {
  const parts = ["Federal grants", ...(f.foundations ? [`${f.name} foundations`] : [])];
  const list = f.kind === "none" ? parts : [...parts, programsWord(f)];
  const sentence = list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}` : list[0];
  const tail = f.paused ? ` Reading ${f.name}'s state list is paused.` : f.kind === "none" ? ` There is no ${f.name} state catalog yet.` : "";
  const dates = [f.federalChecked && `federal grants checked ${f.federalChecked}`, f.programsChecked && f.kind !== "none" && `${f.name} programs checked ${f.programsChecked}`].filter(Boolean) as string[];
  const when = dates.length ? ` ${dates.join("; ").replace(/^./, (c) => c.toUpperCase())}.` : "";
  return `${sentence}.${when}${tail}`;
}

const pct = (v: number | null | undefined) => (v == null ? "" : ` (${Math.round(v * 100)}%)`);

/** The sentences under "What we cover in [state]". The foundation counts need coverage.json, so they come only once it is read. */
export function coverSentences(f: Facts, cov: Coverage | null): string[] {
  const out = ["Federal grants: every open or forecasted grant that lists nonprofits as eligible, in every state."];
  const row = cov?.states.find((s) => s.state === f.state);
  if (row && f.foundations) {
    out.push(`${f.name} foundations: ${count(row.private.listed)} of the ${count(row.private.efiled)} private foundations that e-filed are listed${pct(row.private.listed_share)}, plus ${count(row.community.listed)} community foundations.`);
  } else if (!f.foundations) out.push(`${f.name} foundations: no ${f.name} foundation file yet.`);
  if (f.kind === "none") out.push(`${f.name} programs: no state catalog yet, so no state programs are listed.`);
  else if (f.kind === "held") out.push(`${f.name} programs: ${programsWord(f)}, entered by hand. The state catalog itself is held.`);
  else if (f.kind === "local" || f.kind === "hand") out.push(`${f.name} programs: ${programsWord(f)}. This is a partial list, not every program.`);
  else out.push(`${f.name} programs: ${programsWord(f)}${f.programsChecked ? `, read ${f.programsChecked}` : ""}.`);
  if (f.paused) out.push(`Paused: reading the ${f.name} state list is paused ${f.paused}. Newer calls aren't here.`);
  return out;
}

/** What a paid plan opens, in numbers: used by the Plans view. */
export function totalsLine(meta: Meta | null, cov: Coverage | null): string {
  // only states with programs the page counts; an unknown count (an older export) is not held against a state
  const states = new Set([
    ...(meta?.florida && (meta.florida_count ?? 1) > 0 ? ["FL"] : []),
    ...Object.entries(meta?.programs ?? {}).filter(([, p]) => (p.count ?? 1) > 0).map(([s]) => s),
  ]).size;
  const fdn = cov ? `${count(cov.national.private.listed + cov.national.community.listed)} foundations in ${cov.national.states_with_data} states and territories, ` : "foundations in every state, ";
  return `Pro and Consultant open every match: federal grants, ${fdn}and programs in ${states} ${states === 1 ? "state" : "states"}.`;
}
