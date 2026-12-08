// Turns scored records from each source into one shape the result list draws.
import { applyContacts } from "./contact";
import { searchWords } from "./search";
import {
  asks501c3, fmtDate, grouped, money, MONTHS, type CompanyGiving, type FederalExtra, type GivingHistory, type FederalRec, type FloridaRec, type FoundationOut, type Scored, type Stamps, type Tier, type WebsiteCycle,
} from "./score";
import { STATE_NAMES, SUPPORT_TYPES, splitList, type ProfileForm } from "./profile";
import { coveredBy, federalFit, callFit, foundationFit, type Fit } from "./fit";
import { cannotApply, federalReadiness, floridaReadiness, foundationReadiness, NAMES_DATES, type ReadyCheck } from "./ready";
import type { Profile } from "./score";
import type { EntryKind, NoCharge } from "./lanes";

/** The result lists. "acc" is the foundations accepting applications (accepting.ts): its entries have source "fdn", like any foundation's. */
export type SourceKey = "fl" | "fdn" | "fed" | "acc";

export interface DetailRow { label: string; text?: string; href?: string; linkText?: string }

export interface GrantRow { to: string; place: string; amount: string; purpose: string }

export interface Entry {
  key: string; // "fed:355824"; also the shortlist key
  source: Exclude<SourceKey, "acc">;
  title: string;
  url: string;
  catalog: string; // the record's own number, shown first in the facts line
  facts: string[];
  side: string; // the right-aligned figure: a deadline, or a typical grant size
  sideQuiet?: boolean; // a size, not a date
  score: number;
  tier: Tier;
  fits: string[];
  cautions: string[];
  also: string[];
  status: string[];
  summary?: string;
  eligibility?: string;
  rows?: DetailRow[];
  noApplyInfo?: boolean;
  grants?: GrantRow[];
  grantsWhere?: string;
  namesWithheld?: boolean; // the server left the grantee names off: this funder is also one to approach (M6)
  sortClose?: number | null;
  filingClose?: number | null; // "accepting applications" cards: a date read from the IRS filing; never the shortlist's due date
  sortAward?: number | null;
  sortInState?: number;
  sortMedian?: number | null;
  // for the filters, which narrow the list and never change a score
  agency?: string;
  amountLow?: number | null; // federal award floor (or ceiling when no floor)
  amountHigh?: number | null; // federal award ceiling (or floor when no ceiling)
  publishesApply?: boolean;
  closedToUnsolicited?: boolean;
  local?: boolean; // based in, or has funded groups in, one of the person's cities
  asks501c3?: boolean; // a foundation whose how-to-apply text asks for 501(c)(3) status
  isNew?: boolean; // in the data now but not at the person's last visit (set by the app, not the scorer)
  cycle?: WebsiteCycle["s"]; // what a foundation's website said at the last weekly check
  support?: string[]; // kinds of support its text describes (general operating, program...), from terms.json
  kind?: string; // a foundation's kind: private, community, public, United Way
  corp?: string; // the company behind a company foundation (data/corporate.json)
  steady?: boolean; // gave in each of the last four years
  firstTime?: boolean; // at least a third of its latest year's grantees were new to it
  newHere?: boolean; // its first grants to one of the person's places came in its latest year
  checked?: string; // when its source was last read, as shown on the card ("Nov 25, 2026")
  dead?: boolean; // its link didn't open at the last freshness check
  cluster?: string; // the export's cluster key: one grant, one key, wherever it is listed (grantmatch/dedup.py)
  listed?: string[]; // "Also listed under": where else the same grant was listed, before the export merged them
  reach?: "national" | "state" | ""; // a foundation that gives in 5 or more states, or mostly in the person's state
  forecast?: boolean; // a federal forecast, not open yet
  ready?: ReadyCheck[]; // "Can we apply?": the facts that stop a small nonprofit, checked against the profile
  covered?: string[]; // cautions and status lines the checks already say, left off the card (still filtered on)
  fit?: Fit; // "Why it fits" and "Check first": eligibility, place, area, deadline and award size against the profile (fit.ts)
  spark?: { y: number[]; n: number[] }; // a foundation's grants per year (hist), drawn as a small bar chart beside the words
  links?: DetailRow[]; // "accepting applications" cards: its website and its IRS filing page, shown on the card
  notice?: string; // "accepting applications" cards only: where the facts come from and to confirm them (accepting.ts)
  acceptsBy?: "method" | "deadline" | "both"; // what its filing gave: how to apply, a deadline, or both
  deadlineKind?: "date" | "rolling" | "text" | "none"; // what could be read from its deadline text
  entryKind?: EntryKind; // which free lane a hand-kept or posted listing belongs to (lanes.ts)
  counties?: string[]; // a hand-kept program's counties; empty when it is open statewide
  nc?: boolean; // a facts-only stub of a noncommercial-only source
  barType?: string; // its register row's bar: "terms" or "licence"
  closes?: string; // a hand-kept program's closing day, yyyy-mm-dd
  factsOnly?: boolean; // a free account's facts card (lanes.ts)
  closed?: { free?: NoCharge }; // the meter: not opened yet; `free` says why opening it uses no full grant
}

/** The day it is in US Eastern time: the search server's clock is UTC, which is a day ahead each evening. */
const easternDay = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "America/New_York" });

const SUPPORT = SUPPORT_TYPES.map((t) => [t.id, new RegExp(t.pattern, "i")] as const);
/** The kinds of support a grant's or funder's own words describe. */
export function supportIn(text: string): string[] {
  return SUPPORT.filter(([, re]) => re.test(text)).map(([id]) => id);
}

const STATUS = ["Forecast, not open yet"];
const FIT = ["Mentions ", "Past grants mention ", "In your categories", "Funded ", "Based in "];
const WORDS = ["Mentions ", "Past grants mention "];

/** Reasons about the person's work first, then cautions, then plain facts, as the app's why(). */
function sortReasons(reasons: string[], cautionsIn: string[], wordsIn: string, hasKeywords: boolean) {
  const status = reasons.filter((x) => STATUS.some((p) => x.startsWith(p)));
  const fits = reasons.filter((x) => FIT.some((p) => x.startsWith(p)) || x.includes(" grants went to ") || x.startsWith("Its only grant"));
  const also = reasons.filter((x) => !fits.includes(x) && !status.includes(x));
  const cautions = [...cautionsIn];
  if (wordsIn && hasKeywords && !reasons.some((x) => WORDS.some((p) => x.startsWith(p)))) {
    cautions.unshift(`None of your key words appear in ${wordsIn}`);
  }
  return { fits, cautions, also, status };
}

const present = (v: unknown) => {
  const t = typeof v === "string" ? v.trim() : "";
  return ["", "NONE", "N/A", "NA", "NOT APPLICABLE", "0", "-", "NULL"].includes(t.toUpperCase()) ? "" : t;
};

const safeUrl = (u: unknown) => {
  const s = present(u);
  return /^https?:\/\//i.test(s) ? s : "";
};

export function siteHref(site: string): string {
  if (!site) return "";
  return /^https?:\/\//i.test(site) ? site : `https://${site}`;
}

function phone(v: string): DetailRow | null {
  let d = v.replace(/\D/g, "");
  if (d.length === 11 && d.startsWith("1")) d = d.slice(1);
  if (!v) return null;
  if (d.length !== 10) return { label: "Phone", text: v };
  return { label: "Phone", linkText: `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`, href: `tel:+1${d}` };
}

const plural = (n: number, noun: string) => `${n.toLocaleString("en-US")} ${n === 1 ? noun : noun + "s"}`;

export const DEAD_LINK = "Link didn't open when last checked";

/** What the card's date is of. A foundation's is when its IRS return data was read, not its website. */
export const checkedLabel = (e: Pick<Entry, "source" | "entryKind">) => (e.source === "fdn" ? "IRS data last checked" : e.entryKind === "cf_cycle" ? "Checked on" : "Last checked");

/** The card's "Last checked" date and dead-link flag, from the export's stamps. */
export function lastChecked(r: Stamps): { checked?: string; dead?: boolean; cluster?: string; listed?: string[] } {
  const s = r._checked ?? "";
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? ymdDate(s) : new Date(s);
  return {
    ...(s && !Number.isNaN(d.getTime()) ? { checked: fmtDate(d) } : {}),
    ...(r._link === "dead" ? { dead: true } : {}),
    ...(r.cluster ? { cluster: r.cluster } : {}),
    ...(r._also?.length ? { listed: [...new Set(r._also.map((a) => a.s))].sort() } : {}),
  };
}

export function federalEntry(s: Scored<FederalRec & FederalExtra>, hasKw: boolean, p?: Profile): Entry {
  const r = s.rec;
  const label = r.status === "forecasted" ? "Est. due" : "Due";
  const why = sortReasons(s.reasons, s.cautions, "its description", hasKw);
  const desc = r.description || "";
  // the date is already in the right-hand column; the CSV keeps the scorer's full wording
  const status = why.status.map((x) => (r.close ? x.replace(/ \(estimated due [^)]*\)/, "") : x));
  return {
    key: `fed:${r.id}`, source: "fed", title: r._title || r.title, url: safeUrl(r.url), catalog: r.number,
    facts: [r.agency, `Award ${r.award_range}`],
    side: r.close ? `${label} ${fmtDate(r.close)}` : "No close date",
    score: s.score, tier: s.tier, ...why,
    status,
    summary: desc.slice(0, 1500) + (desc.length > 1500 ? "..." : ""),
    eligibility: r.eligibility_text ? r.eligibility_text.slice(0, 800) : "",
    sortClose: r.close ? r.close.getTime() : null,
    sortAward: r.award_ceiling ?? null,
    agency: r.agency,
    amountLow: (r.award_floor && r.award_floor > 0 ? r.award_floor : null) ?? (r.award_ceiling || null),
    amountHigh: (r.award_ceiling && r.award_ceiling > 0 ? r.award_ceiling : null) ?? (r.award_floor || null),
    support: supportIn(`${r.title} ${desc}`),
    forecast: r.status === "forecasted",
    ...lastChecked(r),
    ...(p ? judged(federalReadiness(r, p, [...why.cautions, ...status]), federalFit(r, p), [...why.fits, ...why.also, ...why.cautions, ...why.status]) : {}),
  };
}

/** The "Can we apply?" checks and the fit lines together, with every scorer line either one says left off the card. */
function judged(x: { checks: ReadyCheck[]; covered: string[] }, fit: Fit, lines: string[]) {
  return { ready: x.checks, fit, covered: [...new Set([...x.covered, ...coveredBy(fit, lines)])] };
}

const ymdDate = (d: string) => new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const shortDay = (d: string) => { const x = ymdDate(d); return `${MONTHS[x.getMonth()]} ${x.getDate()}`; }; // "Mar 4", without Intl's cost per card

/** What a foundation's website said at the last weekly check, as a line for the card and rows for its details.
 *  Its words are quoted with the date, since a page can change after it was read. */
export function websiteFindings(c: WebsiteCycle | undefined, today: Date = new Date()): {
  line?: string; caution?: string; rows: DetailRow[]; due: number | null;
} {
  if (!c || !/^\d{4}-\d{2}-\d{2}/.test(c.at ?? "")) return { rows: [], due: null };
  const checked = ` (website checked ${shortDay(c.at)})`;
  const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const due = c.d && /^\d{4}-\d{2}-\d{2}$/.test(c.d) && ymdDate(c.d).getTime() >= t0 ? ymdDate(c.d) : null;
  const rows: DetailRow[] = [];
  if (c.q) rows.push({ label: "On its website", text: `“${c.q}”` });
  const href = c.u ? safeUrl(c.u) : "";
  if (href) rows.push({ label: c.s === "apply" ? "Application link" : "Page checked", href, linkText: href.split("://")[1].replace(/\/$/, "").slice(0, 70) });
  const out = { rows, due: due ? due.getTime() : null };
  if (c.s === "open") return { ...out, line: `Its website says applications are open${due ? `, deadline ${fmtDate(due)}` : ""}${checked}` };
  if (c.s === "deadline") return due ? { ...out, line: `Its website gives a deadline of ${fmtDate(due)}${checked}` } : { rows: [], due: null };
  if (c.s === "apply") return { ...out, line: `Its website has an application link${checked}` };
  return { ...out, caution: `Its website says it isn't taking new requests now${checked}` };
}

/** What several years of returns say about a foundation, for the person's places (expanded cities). */
export function historyFacts(h: GivingHistory | undefined, cities: string[] = []): {
  lines: string[]; row?: DetailRow; steady: boolean; firstTime: boolean; newHere: boolean;
} {
  const none = { lines: [], steady: false, firstTime: false, newHere: false };
  if (!h || !Array.isArray(h.y) || !h.y.length) return none;
  const latest = h.y[h.y.length - 1];
  const parts: string[] = []; // joined into one line, so history takes one row on a card
  const steady = h.steady === true;
  if (steady) parts.push(`gave every year, ${latest - 3} to ${latest}`);
  const firstTime = typeof h.new === "number" && h.new >= 1 / 3;
  if (firstTime) parts.push(`${Math.round(h.new! * 100)}% of its ${latest} grantees were new to it`);
  let newHere = false;
  const pl = h.pl ?? {};
  const earlier = h.y.filter((y) => y < latest).length;
  const mine = cities.filter((c) => pl[c.trim().toLowerCase()] !== undefined);
  if (mine.length && earlier >= 2) {
    const first = Math.min(...mine.map((c) => pl[c.trim().toLowerCase()]));
    if (first === latest) {
      newHere = true;
      const named = mine.filter((c) => pl[c.trim().toLowerCase()] === latest).slice(0, 3).join(", ");
      parts.push(`its first grants to ${named} came in ${latest}`);
    }
  }
  const row = h.y.length > 1
    ? { label: "Grants by year", text: h.y.map((y, i) => `${y}: ${grouped(h.n[i] ?? 0)}`).join(" · ") } // a year never parts from its count
    : undefined;
  const joined = parts.join("; ");
  const lines = joined ? [joined[0].toUpperCase() + joined.slice(1)] : [];
  return { lines, row, steady, firstTime, newHere };
}

/** A company foundation's program, as detail rows and a short amount for the right-hand column. */
export function companyRows(c: CompanyGiving | undefined): { rows: DetailRow[]; side?: string; line?: string } {
  const p = c?.program;
  if (!c || !p) return { rows: [] };
  const rows: DetailRow[] = [{ label: "Company program", text: p.name }];
  const add = (label: string, text?: string) => { if (text) rows.push({ label, text }); };
  add("Who can apply", p.who);
  add("Amount", p.amount);
  add("When to apply", p.when);
  add("How to apply", p.how);
  add("Focus", p.focus);
  const href = safeUrl(p.url);
  if (href) rows.push({ label: "Program page", href, linkText: href.split("://")[1].replace(/\/$/, "").slice(0, 70) });
  if (/^\d{4}-\d{2}-\d{2}$/.test(p.checked)) {
    rows.push({ label: "Source", text: `Entered by hand from ${c.company}'s giving page, checked ${fmtDate(ymdDate(p.checked))}` });
  }
  if (p.link === "dead") rows.push({ label: "Program page check", text: DEAD_LINK });
  const range = /^\$[\d,]+ to \$[\d,]+$/.test(p.amount) ? p.amount : "";
  return { rows, side: range ? `Grants ${range}` : undefined, line: `Runs ${p.name}${range ? `, ${range}` : ""}` };
}

export function foundationEntry(s: Scored<FoundationOut>, state: string, hasKw: boolean, cities: string[] = [], p?: Profile): Entry {
  const r = s.rec;
  const company = companyRows(r._corp);
  const past = historyFacts(r.hist, cities);
  const a = r._apply ?? {};
  const why = sortReasons(s.reasons, s.cautions, "its past grants", hasKw);
  const web = websiteFindings(r._cycle);
  // The typical grant already sits beside the score, so it isn't repeated as a reason.
  const repeat = (x: string) => x.startsWith("Typical grant ") && !x.startsWith("Typical grant (");
  why.fits = why.fits.filter((x) => !repeat(x));
  why.also = why.also.filter((x) => !repeat(x));
  if (web.line || web.caution) why.also = why.also.filter((x) => x !== "Check its website for open grant cycles"); // already checked
  if (web.line) why.status.unshift(web.line);
  if (company.line) why.status.unshift(company.line);
  why.status.push(...past.lines);
  if (web.caution) why.cautions.push(web.caution);
  const site = siteHref(r._site ?? "");
  // The rows (and the contact scrub in them) are built when a card first reads them, not for every foundation that is ranked:
  // ranking, counting and the preview path never read them.
  const buildRows = (): DetailRow[] => {
    const rows: DetailRow[] = [...company.rows];
    const add = (label: string, text?: string) => { if (text) rows.push({ label, text }); };
    add("Mission", r._mission);
    // Business contact only (src/contact.ts): no contact name (it is often a person's, or a bank with a person's name), an office email, a business address, and free
    // text that names no person and gives no street. A person's name, email, home address and phone are never shown.
    const c = applyContacts(r);
    const ph = phone(c.phone);
    if (ph) rows.push(ph);
    if (c.email) rows.push({ label: "Email", linkText: c.email, href: `mailto:${c.email}` });
    add("Address", c.mail);
    add("What to send", c.materials);
    add("Deadlines", c.deadlines);
    add("Restrictions", c.restrictions);
    if (site) rows.push({ label: "Website", href: site, linkText: site.split("://")[1].replace(/\/$/, "").toLowerCase() });
    rows.push(...web.rows);
    if (past.row) rows.push(past.row);
    if (safeUrl(r.url)) rows.push({ label: "Tax filings", href: r.url, linkText: "ProPublica Nonprofit Explorer" });
    return rows;
  };
  let built: DetailRow[] | undefined;
  let support: string[] | undefined;
  const grants = (r.sample_grants || []).filter((g) => g && typeof g === "object").slice(0, 8);
  const local = grants.filter((g) => g.state === state).length;
  return {
    key: `fdn:${r.ein}`, source: "fdn", title: r._name || r.name, url: site || safeUrl(r.url),
    catalog: `EIN ${r.ein.length === 9 ? r.ein.slice(0, 2) + "-" + r.ein.slice(2) : r.ein}`,
    facts: [r._corp ? `Company foundation (${r._corp.company})` : r.kind ?? "Private foundation", `${r._city || r.city}, ${r.state}`,
      `${plural(r.grant_count ?? 0, "grant")}, ${money(r.grants_total)} total`, `tax year ${r.tax_year}`],
    side: company.side ?? `Typical ${money(r.grant_median)}`, sideQuiet: true,
    score: s.score, tier: s.tier, ...why,
    get rows() { return (built ??= buildRows()); },
    noApplyInfo: !(a.listed || a.contact || a.materials || a.deadlines),
    grants: grants.map((g) => ({
      to: g._to || g.to || "Name not shown", place: `${g._city || g.city}, ${g.state}`,
      amount: `$${grouped(Math.round(Number(g.amount) || 0))}`, purpose: g._purpose || "",
    })),
    grantsWhere: grants.length ? (local === grants.length ? `all in ${state}` : `${local} of ${grants.length} in ${state}`) : "",
    sortInState: r.in_state, sortMedian: r.grant_median ?? null,
    ...(r.hist && Array.isArray(r.hist.y) && r.hist.y.length > 1 && Array.isArray(r.hist.n) ? { spark: { y: r.hist.y, n: r.hist.n } } : {}),
    sortClose: web.due, // a deadline from its website, which the shortlist counts down to
    cycle: web.line || web.caution ? r._cycle!.s : undefined,
    // Read only by the support filter and a card's details, so worked out when first read, like the rows.
    get support() { return (support ??= supportIn([...r.top_purposes, ...(r.sample_grants || []).map((g) => g?.purpose ?? ""), r._mission ?? ""].join(" "))); },
    kind: r.kind ?? "Private foundation",
    corp: r._corp?.company,
    ...lastChecked(r),
    steady: past.steady, firstTime: past.firstTime, newHere: past.newHere,
    reach: Object.values(r.recipient_states ?? {}).filter(Boolean).length >= 5 ? "national"
      : (r.grant_count ? r.in_state / r.grant_count >= 0.5 : false) ? "state" : "",
    publishesApply: s.reasons.includes("Publishes how to apply"),
    closedToUnsolicited: s.cautions.includes("Says it does not accept unsolicited requests"),
    local: s.reasons.some((x) => x.startsWith("Funded ") || x.startsWith("Based in ")),
    asks501c3: asks501c3(s.rec),
    ...(p ? judged(foundationReadiness(r, p, asks501c3(s.rec), s.reasons.includes("Publishes how to apply"), why.cautions),
      foundationFit(r, p, s.reasons.some((x) => x.startsWith("Funded ") || x.startsWith("Based in ")), web.due), [...why.fits, ...why.also, ...why.cautions, ...why.status]) : {}),
  };
}

/** A county or city program's window (grantmatch/local.py), or an open call's (grantmatch/california.py): its
 * due date, and a line while it isn't open yet. */
export function localWindow(r: FloridaRec, today: Date = new Date()): { due: number | null; line?: string } {
  const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const day = (d?: string | null) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? ymdDate(d) : null);
  const opens = day(r.opens), closes = day(r.closes);
  const due = closes && closes.getTime() >= t0 ? closes.getTime() : null;
  if (opens && opens.getTime() > t0) return { due, line: `Applications open ${fmtDate(opens)}` };
  if (!due && ((r.status && r.deadlines === "Ongoing") || r.rolling === true)) return { due, line: "Taking applications with no set deadline" };
  return { due, line: due ? "Taking applications now" : undefined };
}

/** The state an open call came from, read off its key ("fl:ny-..." is New York), for the labels on exports and
 *  summaries. Null for Florida's catalog and for hand-kept programs. */
export function callState(key: string): { code: string; name: string } | null {
  const code = key.match(/^fl:([a-z]{2})-/)?.[1].toUpperCase();
  const name = code && code !== "FL" ? (STATE_NAMES as Record<string, string>)[code] : undefined;
  return code && name ? { code, name } : null;
}

/** The state a hand-kept program belongs to, read off its key ("fl:local-tx-..." is Texas). Florida's keys carry
 *  no state ("fl:local-..."), so it is the answer for any other program key. */
export function programState(key: string): string {
  const code = key.match(/^fl:local-([a-z]{2})-/)?.[1].toUpperCase();
  return (code && (STATE_NAMES as Record<string, string>)[code]) || "Florida";
}

export function floridaEntry(s: Scored<FloridaRec>, hasKw: boolean, p?: Profile, cities: string[] = []): Entry {
  const r = s.rec;
  const why = sortReasons(s.reasons, s.cautions, "its title or objectives", hasKw);
  const local = Boolean(r.level);
  const call = Boolean(r.status); // an open call, not a catalog program
  const win = local || call ? localWindow(r) : { due: null };
  const site = local ? websiteFindings(r._cycle) : { rows: [] as DetailRow[], due: null, line: undefined, caution: undefined };
  if (win.line) why.status.unshift(win.line);
  if (site.line) why.status.push(site.line);
  if (site.caution) why.cautions.push(site.caution);
  const due = win.due ?? site.due;
  const noDates = r.entry_kind === "cf_cycle" && !r.opens && !r.closes && !r.rolling && !due;
  const rows: DetailRow[] = [];
  for (const [label, key] of [[call ? "Purpose" : "Objectives", "objectives"], ["Who can apply", "applicant_types"], ["How to apply", "application"],
    [call ? "Funding" : "How awards are made", "award"], ["Deadlines", "deadlines"], [call ? "Where and conditions" : "Restrictions", "restrictions"], ["Contact", "contact"]] as const) {
    const raw = present(r[key]);
    const t = (key === "deadlines" && r.closes && raw === r.closes ? fmtDate(ymdDate(raw)) : raw).slice(0, 900);
    if (t) rows.push({ label, text: t });
  }
  const web = present(r.web);
  if (web && !web.includes(" ") && web.includes(".")) {
    const href = siteHref(web);
    rows.push({ label: "Agency site", href, linkText: href.split("://")[1].replace(/\/$/, "").toLowerCase() });
  }
  if (local) {
    if (r.source_note) rows.push({ label: "Note", text: r.source_note });
    rows.push(...site.rows);
    if (r.checked && /^\d{4}-\d{2}-\d{2}$/.test(r.checked)) {
      rows.push({ label: "Source", text: `Entered by hand from the program's own page, checked ${fmtDate(ymdDate(r.checked))}` });
    }
  }
  return {
    key: `fl:${r.id}`, source: "fl", title: r._title || r.title, url: safeUrl(r.url),
    catalog: local ? `${r.level} program` : r._catalog || `CSFA ${r.csfa}`,
    facts: [r.agency, local ? r.area || "" : r._assist || ""].filter(Boolean),
    side: due ? `Due ${fmtDate(new Date(due))}` : noDates ? (NAMES_DATES.test(r.deadlines ?? "") ? "See Deadlines" : "Dates not posted. See their site") : call && r.deadlines === "Ongoing" ? "Ongoing" : "", agency: r.agency,
    ...(noDates ? { sideQuiet: true } : {}),
    ...(r.entry_kind ? { entryKind: r.entry_kind, counties: r.counties ?? [] } : {}),
    ...(r.nc || r.noncommercial_only ? { nc: true } : {}),
    ...(r.bar_type ? { barType: r.bar_type } : {}),
    ...(r.closes ? { closes: r.closes } : {}),
    sortClose: due,
    score: s.score, tier: s.tier, ...why, rows,
    support: supportIn(`${r.title} ${r.objectives}`),
    ...lastChecked(r),
    ...(p ? judged(floridaReadiness(r, p, [...why.cautions, ...why.status]),
      callFit(r, p, cities, (callState(`fl:${r.id}`)?.name ?? (/^local-[a-z]{2}-/.test(r.id) ? programState(`fl:${r.id}`) : "")), due), [...why.fits, ...why.also, ...why.cautions, ...why.status]) : {}),
  };
}

// ---------- filters ----------

export interface Narrow {
  q: string; // words to find anywhere in an entry
  size: string; // "" or a band key from SIZE_BANDS
  before: string; // "" or yyyy-mm-dd: federal deadlines on or before this day
  agency: string; // "" or an agency name
  apply: boolean; // foundations that publish how to apply
  open: boolean; // foundations that don't say no to unsolicited requests
  local: boolean; // foundations based in or funding groups in the person's cities
  no501: boolean; // hide foundations that ask for 501(c)(3) status
  fresh: boolean; // only entries that are new since the last visit
  cycle: boolean; // foundations whose website says applications are open or gives a deadline ahead
  reach: "" | "state" | "national"; // foundations by where they give
  corp?: boolean; // only company foundations (data/corporate.json)
  steady?: boolean; // only foundations that gave in each of the last four years
  firstTime?: boolean; // only foundations that often fund groups new to them
  newHere?: boolean; // only foundations that started giving in the person's places in their latest year
  onRecord?: boolean; // with a county picked, only foundations with something on file there (placefilter.ts)
  not?: Set<string>; // keys the county filter takes out (placefilter.ts)
  canApply?: boolean; // hide the ones a "Can we apply?" check says stop you (Pro: the filters are only drawn on full results)
}

export const NO_NARROW: Narrow = {
  q: "", size: "", before: "", agency: "", apply: false, open: false, local: false, no501: false, fresh: false, cycle: false, reach: "",
};

export const SIZE_BANDS: Record<string, [string, number, number]> = {
  s: ["Up to $50k", 0, 50_000],
  m: ["$50k to $250k", 50_000, 250_000],
  l: ["$250k to $1M", 250_000, 1_000_000],
  xl: ["Over $1M", 1_000_000, Infinity],
};

const haystacks = new WeakMap<Entry, string>();

function haystack(e: Entry): string {
  let h = haystacks.get(e);
  if (h === undefined) {
    h = [e.title, e.catalog, ...e.facts, e.side, ...e.fits, ...e.cautions, ...e.also, ...e.status, e.summary ?? "", e.eligibility ?? "",
      ...(e.rows ?? []).map((r) => `${r.text ?? ""} ${r.linkText ?? ""}`),
      ...(e.grants ?? []).map((g) => `${g.to} ${g.place} ${g.purpose}`)].join(" \n ").toLowerCase();
    haystacks.set(e, h);
  }
  return h;
}

export function isNarrowed(n: Narrow): boolean {
  return Boolean(n.q.trim() || n.size || n.before || n.agency || n.apply || n.open || n.local || n.no501 || n.fresh || n.cycle || n.reach || n.corp || n.steady || n.firstTime || n.newHere || n.not || n.canApply);
}

/** Entries that pass every filter that applies to their source. Every word typed must appear. */
export function narrow(entries: Entry[], n: Narrow): Entry[] {
  if (!isNarrowed(n)) return entries;
  const words = searchWords(n.q);
  const band = SIZE_BANDS[n.size];
  const before = n.before ? new Date(`${n.before}T23:59:59`).getTime() : null;
  return entries.filter((e) => {
    if (n.not?.has(e.key)) return false;
    if (n.fresh && !e.isNew) return false;
    if (n.canApply && cannotApply(e.ready)) return false;
    if (words.length && !words.every((w) => haystack(e).includes(w))) return false;
    if (n.agency && e.agency !== n.agency) return false;
    if (band) {
      const [, lo, hi] = band;
      if (e.source === "fed") {
        // the award range overlaps the band
        if (e.amountLow == null && e.amountHigh == null) return false;
        const a = e.amountLow ?? e.amountHigh!, b = e.amountHigh ?? e.amountLow!;
        if (b < lo || a > hi) return false;
      } else if (e.source === "fdn") {
        const m = e.sortMedian;
        if (m == null || m < lo || m > hi) return false;
      }
    }
    if (before !== null && e.source === "fed" && (e.sortClose == null || e.sortClose > before)) return false;
    if (e.source === "fdn") {
      if (n.apply && !e.publishesApply) return false;
      if (n.open && e.closedToUnsolicited) return false;
      if (n.local && !e.local) return false;
      if (n.no501 && e.asks501c3) return false;
      if (n.cycle && e.cycle !== "open" && e.cycle !== "deadline") return false;
      if (n.reach && e.reach !== n.reach) return false;
      if (n.corp && !e.corp) return false;
      if (n.steady && !e.steady) return false;
      if (n.firstTime && !e.firstTime) return false;
      if (n.newHere && !e.newHere) return false;
    }
    return true;
  });
}

// ---------------- the profile's own filters ----------------

const HIDE_TEST: Record<string, (e: Entry) => boolean> = {
  scholarship: (e) => e.cautions.some((c) => c.startsWith("Mostly scholarships") || c.startsWith("Student aid paid")),
  invitation: (e) => e.cautions.some((c) => c.startsWith("Says it only funds preselected") || c.startsWith("Its website says it isn't taking")),
  unsolicited: (e) => e.cautions.includes("Says it does not accept unsolicited requests"),
  asks501: (e) => Boolean(e.asks501c3),
  research: (e) => e.cautions.some((c) => c.startsWith("Research")),
  costshare: (e) => e.cautions.includes("Requires cost sharing or matching funds"),
};

/** How many of each source the profile's filters take out, and why, so the page can say so. */
export interface ProfileNarrowed { entries: Entry[] | null; hidden: number }

/** The filters saved with the profile (what you ask for, which funders, timing, words to avoid, the hide list).
 *  They apply on every tab and never change a score. Results with no information on a choice stay in,
 *  except for timing, where "Rolling or no deadline" decides. */
export function profileNarrow(entries: Entry[] | null, f: ProfileForm, today: Date = new Date(),
                              pipeline: Map<string, { closed: boolean }> = new Map()): ProfileNarrowed {
  if (!entries) return { entries, hidden: 0 };
  const inPipeline = f.hide.includes("inpipeline");
  const declined = f.hide.includes("declined");
  const avoid = splitList(f.exclude_words).map((w) => w.toLowerCase());
  const lo = f.ask_min ? +f.ask_min : null;
  const hi = f.ask_max ? +f.ask_max : null;
  const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const days = f.timing && f.timing !== "open" ? +f.timing : null;
  const hides = f.hide.map((h) => HIDE_TEST[h]).filter(Boolean);
  const isoToday = easternDay(today);
  // A community foundation cycle comes off the list on its closing day. It isn't one of the person's filters,
  // so it isn't counted as hidden.
  const current = entries.filter((e) => !(e.entryKind === "cf_cycle" && e.closes && e.closes <= isoToday));
  const kept = current.filter((e) => {
    if (avoid.length && avoid.some((w) => haystack(e).includes(w))) return false;
    if (f.support_types.length && e.support?.length && !e.support.some((s) => f.support_types.includes(s))) return false;
    if (lo !== null || hi !== null) {
      const a = e.source === "fed" ? e.amountLow : e.source === "fdn" ? e.sortMedian : null;
      const b = e.source === "fed" ? e.amountHigh : a;
      if (a != null && b != null && ((hi !== null && Math.min(a, b) > hi) || (lo !== null && Math.max(a, b) < lo))) return false;
    }
    if (e.source === "fdn" && e.kind && !f.funder_types.includes(e.kind)) return false;
    if (f.timing === "open") {
      const open = e.source === "fed" ? !e.forecast : e.cycle === "open" || e.cycle === "deadline";
      // An undated CDBG program is never counted as open.
      if (!open && !(f.include_rolling && e.sortClose == null && e.source !== "fed" && e.entryKind !== "cdbg")) return false;
    } else if (days !== null) {
      if (e.sortClose == null) { if (!f.include_rolling) return false; }
      else if (e.sortClose - t0 > days * 86_400_000) return false;
    }
    if (hides.some((h) => h(e))) return false;
    const p = pipeline.get(e.key);
    if (p && ((inPipeline && !p.closed) || (declined && p.closed))) return false;
    return true;
  });
  return { entries: kept, hidden: current.length - kept.length };
}
