// Recurring federal programs: the SAM.gov Assistance Listings (grantmatch/assistance.py) that nonprofits can apply to.
// They are not open calls, so they have their own tab after the open-call tabs. Each record is shaped like a federal
// opportunity, so the federal scorer ranks it (meaning, key words, eligibility, size and research penalties); only
// the Grants.gov deadline wording is left out, since a program has no close date. When Grants.gov has an open or
// forecast call under the program's Assistance Listing number, the card says so and links it.
import { judged, lastChecked, sortReasons, supportIn, type DetailRow, type Entry } from "./entries";
import { federalFit } from "./fit";
import { federalReadiness, type ReadyCheck } from "./ready";
import { closeDate, fmtDate, scoreFederal, type FederalExtra, type FederalRec, type Profile, type Scored } from "./score";

export interface OpenCall {
  id: string; number: string; title: string; status: string; close_date: string | null; url: string;
  /** An announcement that lists many programs (an NIH parent announcement), not a call for this one. */
  general?: boolean;
}

export interface RecurringRec extends FederalRec {
  /** The listing's objectives, at most about 300 characters, for the card. */
  objectives: string;
  /** Kinds of assistance as the listing gives them: "Project Grants; Cooperative Agreements". */
  assistance: string;
  /** The agency's own website for the program. The only contact kept: no names, emails or phones. */
  agency_site: string;
  /** Grants.gov opportunities under this Assistance Listing number, open ones first (grantmatch/assistance.py link_open). */
  open_calls?: OpenCall[];
  /** Why nonprofits can apply: how many recent Grants.gov opportunities under this number list nonprofit codes (assistance.py verify). */
  basis?: { calls: number; latest: string };
}

export const BASIS = "Recent Grants.gov calls for this program were open to nonprofits.";
export const NO_CALL = "Recurring program. No open call right now. Check the agency page for the next round.";
const NO_DATE = "No close date listed";

/** The federal scorer on the programs. Categories are Grants.gov's and the listings have none, so they don't filter. */
export function scoreRecurring(records: RecurringRec[], p: Profile, semantic: Map<string, number> | null): Scored<RecurringRec & FederalExtra>[] {
  return scoreFederal(records, { ...p, categories: [], includeForecasted: true, minDaysLeft: Number.NEGATIVE_INFINITY }, semantic) as Scored<RecurringRec & FederalExtra>[];
}

const plain = (u: string | undefined) => (u && /^https?:\/\//i.test(u) ? u : "");
/** The address without its scheme, cut at a slash, never mid-word. */
export function host(u: string): string {
  const t = u.split("://")[1].replace(/^www\./, "").replace(/\/$/, "");
  if (t.length <= 60) return t;
  const cut = t.lastIndexOf("/", 60);
  return cut > 0 ? `${t.slice(0, cut)}/...` : `${t.split("/")[0]}/...`;
}

/** The program's call, if any: its own posted call, else its own forecast, else a general announcement that lists it. */
function callOf(r: RecurringRec, today: Date): { call: OpenCall | null; more: number; open: boolean; general: boolean } {
  const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const live = (r.open_calls ?? []).filter((c) => {
    const d = closeDate(c.close_date, today);
    return !d || d.getTime() >= t0;
  });
  const own = live.filter((c) => !c.general);
  const call = own.find((c) => c.status === "posted") ?? own[0] ?? live[0] ?? null;
  return { call, more: own.length - (call && !call.general ? 1 : 0), open: call?.status === "posted" && !call.general, general: Boolean(call?.general) };
}

export function recurringEntry(s: Scored<RecurringRec & FederalExtra>, hasKw: boolean, p: Profile): Entry {
  const r = s.rec;
  const { call, more, open, general } = callOf(r, p.today);
  // The scorer's close-date lines are about notices; a program has none, and the card says so in its own words.
  const cautions = s.cautions.filter((x) => !x.startsWith(NO_DATE));
  const why = sortReasons(s.reasons, cautions, "its objectives", hasKw);
  const due = call?.close_date ? closeDate(call.close_date, p.today) : null;
  const agency = plain(r.agency_site);
  const sam = /^https:\/\/sam\.gov\//.test(r.url) ? r.url : "";
  const notice = open
    ? `Open now on Grants.gov${due ? `, closes ${fmtDate(due)}` : ""}: ${call!.title}.${more ? ` ${more} more call${more === 1 ? "" : "s"} under this program.` : ""}`
    : general ? `Recurring program. No open call of its own right now. A general announcement on Grants.gov that covers many programs lists it: ${call!.title}. Check the agency page for the next round.`
    : call ? "Recurring program. A forecast is posted on Grants.gov, not open yet. Check the agency page for the next round."
    : NO_CALL;
  const links: DetailRow[] = [
    ...(call && plain(call.url) ? [{ label: "Grants.gov", href: call.url, linkText: open ? "Apply on Grants.gov" : general ? "General announcement on Grants.gov" : "Forecast on Grants.gov" }] : []),
    ...(agency ? [{ label: "Agency page", href: agency, linkText: host(agency) }] : []),
    ...(sam ? [{ label: "SAM.gov listing", href: sam, linkText: "SAM.gov listing" }] : []),
  ];
  const hasRange = Boolean(r.award_floor || r.award_ceiling);
  const view = { ...r, status: "forecasted" } as RecurringRec & FederalExtra; // no deadline rules: a program has none
  const ready = federalReadiness(view, p, [...why.cautions]);
  const checks: ReadyCheck[] = [
    ...ready.checks.filter((c) => c.key !== "open").map((c) => ({ ...c, note: c.note.replace(/Grants\.gov/g, "The Assistance Listing") })),
    open
      ? { key: "open", state: "ok", label: "Open now", note: "An open call is posted on Grants.gov under this program." }
      : { key: "open", state: "check", label: "No open call", note: "No call is open right now. Check the agency page for the next round, and have your SAM.gov registration ready." },
  ];
  const judgment = judged({ checks, covered: ready.covered }, federalFit(view, { ...p, categories: [] }), [...why.fits, ...why.also, ...why.cautions]);
  // The basis for saying nonprofits can apply: Grants.gov's structured eligibility codes on recent calls, not the listing's prose.
  if (r.basis) judgment.fit.why.unshift({ text: BASIS });
  return {
    key: `rec:${r.id}`, source: "rec", title: r._title || r.title, url: sam, catalog: r.number,
    facts: [r.agency, ...(hasRange ? [`Typical award ${r.award_range}`] : []), r.assistance].filter(Boolean),
    side: open ? "Open on Grants.gov" : general ? "General announcement" : call ? "Forecast posted" : "No open call",
    sideQuiet: !open,
    score: s.score, tier: s.tier, ...why, cautions: why.cautions,
    status: [],
    summary: r.objectives,
    eligibility: r.eligibility_text,
    // A dated entry only when a call is open: the profile's timing filters then see its deadline.
    sortClose: open && due ? due.getTime() : null,
    sortAward: r.award_ceiling ?? null,
    agency: r.agency,
    amountLow: (r.award_floor && r.award_floor > 0 ? r.award_floor : null) ?? (r.award_ceiling || null),
    amountHigh: (r.award_ceiling && r.award_ceiling > 0 ? r.award_ceiling : null) ?? (r.award_floor || null),
    support: supportIn(`${r.title} ${r.objectives}`),
    openNow: open,
    notice, links,
    ...lastChecked(r),
    ...judgment,
  };
}
