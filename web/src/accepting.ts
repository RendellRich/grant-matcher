// "Foundations accepting applications": private foundations whose own IRS Form 990-PF says how to apply or gives a deadline
// and does not say it gives only to preselected groups or takes no unsolicited requests. These are not open calls (the
// foundation never announced one); the card says so and says what the filing said, for the tax year it was filed.
// Everything is read from fields the records already carry (apply.materials, apply.deadlines, apply.restrictions), with
// no outside lookup and no model. A deadline becomes a date only when the text is plain; otherwise the text is kept and
// no countdown is shown. A date is never made up.
import { applyContacts } from "./contact";
import type { DetailRow, Entry } from "./entries";
import { STATE_NAMES } from "./profile";
import { VOCABULARY } from "./vocabulary";
import { forPeople, scholarshipFund } from "./prospects";
import { siteHref } from "./entries";
import { fmtDate, NO_UNSOLICITED, type FoundationRec } from "./score";

// ---------- deadlines ----------

export type Deadline =
  | { kind: "date"; ms: number; iso: string; text: string; several: boolean }
  | { kind: "rolling"; text: string }
  | { kind: "text"; text: string }
  | { kind: "none" };

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH = String.raw`(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?`;
const YEAR = String.raw`(?:\s*,?\s*(20\d\d))?`;
const MONTH_DAY = new RegExp(String.raw`\b${MONTH}\s+(\d{1,2})(?:st|nd|rd|th)?\b${YEAR}`, "gi"); // "March 1", "May 1st, 2027"
const DAY_MONTH = new RegExp(String.raw`\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?${MONTH}\b${YEAR}`, "gi"); // "1st of March"
const SLASHED = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?\b/g; // "3/1", "12/31/2026"
const ANY_MONTH = new RegExp(String.raw`\b${MONTH}\b`, "gi");
const TIME = /\b\d{1,2}(?::\d{2})?\s*(?:a\.?m\.?|p\.?m\.?)(?:\s+(?:eastern|central|mountain|pacific|est|cst|mst|pst|edt|cdt|time|standard))*/gi;

// Words that may sit around a date without changing what it is. Anything else ("quarterly", "decision", "semester",
// "days", "fiscal", "meeting", a second program's name) means the text is about more than one deadline, so it is kept as text.
const BENIGN = new Set(("applications application proposals proposal requests request letters letter grants grant are is be must should will can may due deadline deadlines submitted submit "
  + "received accepted made filed postmarked no later than not by on or before prior to the of each every per a an calendar year annually yearly annual and at p m st nd rd th for this that "
  + "date day next business close closing apply it in with").split(" "));

const ROLLING = /\b(?:rolling|ongoing|on-?going|any ?time|at any time|year[- ]round|throughout the year|continuous(?:ly)?|open all year|no (?:set |specific |fixed |submission |application |formal )*deadlines?)\b/i;
const CYCLE = /quarter|monthly|semi-?annual|bi-?annual|twice|cycle|round[s ]/i;
const JUNK = /^(?:(?:none|n\/?a)[\s.-]*)+$|^(?:no|none|n\/?a|na|n a|not applicable|unknown|various|varies|nothing|any|open|see [\w .,]*|contact above|available (?:up)?on request|tbd|[-.\s]*)\.?$/i;

const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const clean = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();
const monthIndex = (m: string) => MONTHS.indexOf(m.slice(0, 3).toLowerCase());

/** Whether a month and day exist (February 30 does not), in the given year. */
const real = (y: number, m: number, d: number) => { const t = new Date(y, m, d); return t.getFullYear() === y && t.getMonth() === m && t.getDate() === d; };

/** The month-and-day dates in a text as [month 0-11, day, year or null], and the text with them taken out. */
function datesIn(text: string): { dates: [number, number, number | null][]; rest: string } {
  const dates: [number, number, number | null][] = [];
  const take = (re: RegExp, pick: (m: RegExpMatchArray) => [string, string, string | undefined]) => {
    text = text.replace(re, (...args) => {
      const m = args.slice(0, args.length - 2) as unknown as RegExpMatchArray;
      const [mo, day, yr] = pick(m);
      const mi = monthIndex(mo);
      if (mi >= 0) dates.push([mi, Number(day), yr ? Number(yr) : null]);
      return " ";
    });
  };
  take(MONTH_DAY, (m) => [m[1], m[2], m[3]]);
  take(DAY_MONTH, (m) => [m[2], m[1], m[3]]);
  text = text.replace(SLASHED, (...args) => {
    const [, mo, day, yr] = args as string[];
    const m = Number(mo), d = Number(day);
    if (m < 1 || m > 12 || d < 1 || d > 31) return args[0] as string;
    dates.push([m - 1, d, yr ? (yr.length === 2 ? 2000 + Number(yr) : Number(yr)) : null]);
    return " ";
  });
  return { dates, rest: text };
}

/** What a filing's deadline text says, as of `today`. A date only when the text is plain: one or more month-and-day dates
 *  with nothing else in the text that changes what they mean. The date is the next one on or after today (an explicit year
 *  that has passed is not rolled forward). "Rolling", "any time" and "no deadlines" are rolling. Anything else with words
 *  in it is kept as text, with no countdown. */
export function parseDeadline(raw: string | undefined, today: Date): Deadline {
  const text = clean(raw);
  if (!text || JUNK.test(text)) return { kind: "none" };
  const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const { dates, rest } = datesIn(text.replace(TIME, " "));
  // "January 1 to June 15", "between ... and ...", "March 1 - April 1" is a window, not a deadline: kept as text.
  const window = dates.length > 1 && /\b(?:to|through|thru|until|till|between|from)\b|[\u2013\u2014]|\s-\s|\d-\d/i.test(text);
  if (dates.length && !window) {
    const stray = (rest.match(ANY_MONTH) ?? []).filter((m) => !/^(?:may)$/i.test(m)); // "may" is also a verb
    const words = (rest.toLowerCase().replace(/[^a-z\s']/g, " ").match(/[a-z']+/g) ?? []).filter((w) => !BENIGN.has(w));
    const digits = rest.replace(/\b(?:20\d\d)\b/g, " ").match(/\d+/g);
    if (!stray.length && !words.length && !digits && dates.length <= 4) {
      const upcoming: number[] = [];
      for (const [m, d, y] of dates) {
        if (y !== null) {
          if (real(y, m, d) && new Date(y, m, d) >= t0) upcoming.push(new Date(y, m, d).getTime());
          continue;
        }
        for (let yy = t0.getFullYear(); yy <= t0.getFullYear() + 4; yy++) { // four years on reaches a Feb 29
          if (real(yy, m, d) && new Date(yy, m, d) >= t0) { upcoming.push(new Date(yy, m, d).getTime()); break; }
        }
      }
      if (upcoming.length) {
        const ms = Math.min(...upcoming);
        return { kind: "date", ms, iso: isoDay(new Date(ms)), text, several: dates.length > 1 };
      }
    }
  }
  // "Any time, with quarterly deadlines" is a cycle, not a rolling process; only text with no dates and no cycle words is rolling.
  if (!dates.length && !CYCLE.test(text) && ROLLING.test(text)) return { kind: "rolling", text };
  return { kind: "text", text };
}

// ---------- who accepts applications ----------

// What a filing says when no one applies: the shared pattern (score.ts) and wording it doesn't cover. Each field of the filing is
// read on its own, so one field's "only" never joins another field's "specified".
const DECLINES = new RegExp(
  String.raw`\b(?:not|no longer|never)\s+(?:currently\s+|presently\s+|generally\s+)?(?:accept\w*\b(?!\s+(?:by|via|through)\s+(?:mail|phone|fax|e-?mail|telephone|post))|consider\w*|review\w*|solicit\w*|seek\w*|invit\w*)`
  + String.raw`|\bno\s+(?:applications?|requests|proposals)\b(?!\s+(?:form|deadline|are required|required))`
  + String.raw`|\bfunds? (?:are|is) (?:fully |all )?(?:committed|allocated)\b`
  + String.raw`|\b(?:only|solely|exclusively)\s+(?:to\s+)?(?:\w+\s+){0,4}(?:selected|chosen|designated|specified|pre-?approved)\b`
  + String.raw`|\b(?:do|does)(?:n't| not) (?:solicit|accept|take)\b`
  + String.raw`|\bno longer (?:taking|making|awarding|giving|considering)\b|\bliquidat|\btermination\b|\bnot (?:at this time|currently open|open)\b|\bwill not be responded\b|\brarely\b`
  + String.raw`|\bonly\b[^.;]{0,30}\bemployees\b|\bemployees? (?:assistance|relief|only)\b|\bemployees? of\b|\bcompany employees\b|\bemployee (?:disaster|hardship|emergency)\b`
  + String.raw`|\bnot been (?:determined|established)\b|\bbound requests\b`
  + String.raw`|\bemployees and retirees\b|\bretirees of\b|\blimited to (?:the )?(?:[a-z-]+ ){0,3}employees\b|\bemployees (?:will|may|can|must)\b|\bemployee dependents\b|\bdependents of\b|\bemployed by\b|\b(?:active )?team members\b`
  + String.raw`|\bpersons? showing\b|\b(?:55|60|62|65) (?:years of age )?or (?:older|over)\b|\bpredetermined\b`
  + String.raw`|\bdissolv|\bwound[- ]down\b|\bceased\b|\bpre-?selected\b`
  + String.raw`|\bneedy\b|\bworthy\b|\b(?:persons?|people|families|individuals|residents) (?:who are |in |with )?(?:financial )?need\b|\bpersons? in (?:financial )?need\b`
  + String.raw`|\bchurches only\b|\b(?:only|solely|exclusively)\b[^.;]{0,30}\b(?:churches|church|synagogues?|congregations?)\b`, "i");
// A foundation that picks its own grantees (requestsRule in prospects.ts), without "officers" ("a list of officers") or "invited"
// ("invited to submit a full proposal").
const PICKS_ITSELF = /selected by|chosen by|selected from|by invitation|invitation only|only (?:upon |by )?invit\w+|nominat|favorably known/i;
// More wording that marks a fund for people, not organizations, beyond forPeople and the scorer's SCHOLARSHIP rule: "Schol FD"
// in a name, graduates of a school, seniors.
const PEOPLE_EXTRA = /\bschol\w*|\bgraduat\w+|\battend\w*|\bcollege|\benrolled|\bpatients?\b|\bteachers? who|\bindigent|\bcurriculum vitae|\bcv\b|\bletters? of recommendation|\bresearch proposal|\bhigh school (?:senior|student|grad)\w*|\bseniors?\b|\bundergraduates?\b/i;
// What a method reads like once the "nothing to send" phrases are taken out.
const NOTHING_TO_SEND = /\bno (?:specific|particular|prescribed|special|set|formal|specified|required|standard)?\s*(?:application\s*)?(?:forms?|formats?|applications?)(?: required| necessary)?\b|\bsee (?:attached|footnotes?|attachment|statement|schedule)\b|\bavailable (?:up)?on request\b|\bcontact above\b|\bnone specified\b/gi;
const METHOD = /\b(?:should (?:contain|include)|must (?:contain|include|state|be stated)|any written format|letters?|written|writing|applications?|apply|proposals?|inquir\w+|submit\w*|e-?mail|online|web ?site|forms?|resumes?|budgets?|brochure)\b|https?:|www\.|\.(?:org|com|net|edu)\b/i;

// A free-text field that holds a person's name or a mailing address is left off the card. Returns have been tidied to sentence case, so
// a capitalised word that is not the first of a sentence is a name, a place or an organization; all are left off (this costs some usable
// text and keeps the no-personal-data rule). The first word of a sentence passes when it is an ordinary word.
const CAPS_OK = new Set(("i irs internal revenue service code section form inc llc us usa united states america treasury foundation trustees trustee board directors director "
  + "officers committee executive president letter loi pdf pf ein no yes january february march april may june july august september october november december monday tuesday wednesday "
  + "thursday friday saturday sunday " + Object.values(STATE_NAMES).join(" ").toLowerCase().replace(/[^a-z ]/g, "")).split(" "));
const STARTS = new Set(("a an the all any applications application applicant applicants apply applying proposal proposals request requests requested letter letters written writing submit submitted send "
  + "please see none no not only there this that contact call email e-mail mail online grants grant funds funding foundation organizations organization preference priority must should by to for in on at if "
  + "with we our it each every per general charitable tax formal informal brief short complete completed detailed initial inquiries inquiry visit refer accepted upon unrestricted limited restricted "
  + "grantees recipients gifts donations contributions their its these those non-profit nonprofit deadline deadlines quarterly annually annual monthly rolling ongoing varies various yearly twice open continuous continuously anytime year biannually semi-annually before after until").split(" "));
const ADDRESS = /\bp\.?\s?o\.?\s*box\b|\bpost office box\b|\bbox\s+\d+/i;

/** Whether free text from a return holds a name, a place or a mailing address, and so stays off an accepting card. */
export function namesSomeone(text: string | undefined): boolean {
  const t = clean(text);
  if (!t) return false;
  if (ADDRESS.test(t) || /\S@\S/.test(t)) return true; // a mailing address, or an email address even one written "name@mail. com"
  const words = t.split(" ");
  // Lower case and shouting are not safe either: every word must be an ordinary word of a filing (vocabulary.ts), a month, a state,
  // a number or a web address. "direct inquiries to jordan example at" is dropped; so is any rare word.
  for (const raw of words) {
    for (const part of raw.toLowerCase().replace(/['\u2019]s\b/g, "").split(/[-/]/)) {
      const w = part.replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, "");
      if (w.length < 2 || /[\d@.]/.test(w) || /^https?:|^www\./.test(w) || /\.(?:org|com|net|edu)/.test(raw.toLowerCase())) continue;
      if (!VOCABULARY.has(w) && !CAPS_OK.has(w)) return true;
    }
  }
  for (let i = 0; i < words.length; i++) {
    const w = words[i].replace(/^[("'“]+|[)"'.,;:!?”]+$/g, "").replace(/['’]s$/, "");
    if (!/^[A-Z]/.test(w) || /\d/.test(w) || w.includes("@") || /^https?:/i.test(w)) continue;
    const lower = w.toLowerCase();
    const start = i === 0 || /[.!?:;]["')]*$/.test(words[i - 1]);
    if (CAPS_OK.has(lower)) continue;
    if (/^[A-Z]{2,4}$/.test(w) && !start) continue; // an acronym: LOI, EIN, PDF
    if (start && STARTS.has(lower)) continue;
    return true;
  }
  return false;
}
/** Text with what a scrub left dangling at its end taken off ("... call the foundation at", "... or"). */
const DANGLING = /(?:\s+(?:at|or|and|to|by|call|phone|email|e-mail|contact|attn|send|mail)|[,;:])+\s*\.?$/i;
const undangle = (t: string) => clean(t).replace(DANGLING, "").replace(/\s+([.,;])/g, "$1");
const free = (text: string | undefined) => (clean(text) && !namesSomeone(text) ? clean(text) : "");

/** Whether the how-to-apply text says what to send: a letter, an application, a proposal, a website. "None", "N/A", "no
 *  specific form" and "see attached" say nothing. */
export function givesMethod(materials: string | undefined): boolean {
  const t = clean(materials);
  if (!t || JUNK.test(t)) return false;
  return METHOD.test(t.replace(NOTHING_TO_SEND, " "));
}

export interface Accepting {
  deadline: Deadline;
  /** What the filing gave: how to apply, a deadline, or both. */
  via: "method" | "deadline" | "both";
  taxYear: string;
}

/** The notice every card carries. */
export const accepting = (taxYear: string | undefined) =>
  `From the foundation's IRS filing for tax year ${taxYear || "unknown"}. Confirm on their website before applying.`;

/** A private foundation's listing as "accepting applications", or null. It must have grants to organizations (the files only
 *  hold ones that do), not be a scholarship fund (the scorer's SCHOLARSHIP rule), not say it gives only to preselected
 *  groups or takes no unsolicited requests, and give how to apply or a deadline. */
export function acceptingFor(r: FoundationRec, today: Date): Accepting | null {
  if ((r.kind ?? "Private foundation") !== "Private foundation") return null;
  if (r.preselected_only || (r.grant_count ?? 0) < 1) return null;
  if (/\bemployees?\b/i.test(`${r.name ?? ""} ${r._name ?? ""}`)) return null; // a fund for a company's own staff
  const a = (r._apply ?? r.apply ?? {}) as Record<string, string>;
  const fields = [a.materials, a.restrictions, a.deadlines].map(clean).filter(Boolean);
  if (!fields.length || scholarshipFund(r) || PEOPLE_EXTRA.test(String(r.name ?? ""))) return null;
  for (const f of fields) {
    if (NO_UNSOLICITED.test(f) || DECLINES.test(f) || PICKS_ITSELF.test(f) || forPeople(f) || PEOPLE_EXTRA.test(f)) return null;
  }
  // Judged on what the card will show: the scrubbed text, or a website to confirm on, or a date or "no set deadline" that was read.
  const c = applyContacts(r);
  const deadline = parseDeadline(free(c.deadlines), today);
  const dated = deadline.kind === "date" || deadline.kind === "rolling";
  const shown = givesMethod(free(c.materials));
  const viaSite = givesMethod(a.materials) && Boolean(siteHref(r._site ?? ""));
  if (!shown && !viaSite && !dated) return null;
  const method = shown || viaSite;
  return { deadline, via: method && dated ? "both" : method ? "method" : "deadline", taxYear: String(r.tax_year ?? "") };
}

export const isAccepting = (r: FoundationRec, today: Date) => acceptingFor(r, today) !== null;

// ---------- the card ----------

const NO_CONTACT_ROWS = new Set(["Phone", "Email", "Address"]);
const FREE_TEXT_ROWS = new Set(["Mission", "What to send", "Deadlines", "Restrictions"]);
const fmt = (ms: number) => fmtDate(new Date(ms));

/** A foundation's match entry (entries.ts foundationEntry) as an "accepting applications" card. Same score, tier and
 *  reasons. The card carries the filing notice and what the filing said about its deadline, shows no phone, email or street
 *  address (only the website and the foundation's city and state), and a date only when the filing gave a plain one. */
/** A return's foundation name can end in "c/o <a person>" or "attn ..." (whoever the mail is for); everything from there on is dropped. */
/** A name that ends in a trustee's role ("Sample Foundation Jordan Sample Trustee") is cut after its last foundation word. */
const withoutTrusteeName = (t: string) => {
  const role = t.match(/\s+(?:trustees?|ttees?|ttee|mgr|agent|executor|inv agy)\s*$/i);
  if (!role) return t;
  const head = t.slice(0, role.index);
  const last = [...head.matchAll(/\b(?:foundation|fund|fdn|trust|charitable|inc|corp)\b/gi)].pop();
  return last ? head.slice(0, last.index! + last[0].length) : head;
};
export const withoutCareOf = (title: string, ein = "") => withoutTrusteeName(title).replace(/\s*(?:[-,;]\s*)?\b(?:c\/o|attn\.?|attention|care of)\b.*$/i, "").replace(/\s+(?:CO|(?<=\b(?:Inc|Foundation|Fund|Fdn|Trust)\s)co)\b(?!\s+(?:Inc|Ltd|Char\w*|Tr|Trust|Agy)\b).*$/, "").replace(/\s+#?\d{6,}$/, "").trim() || (ein ? `Foundation, EIN ${ein.length === 9 ? ein.slice(0, 2) + "-" + ein.slice(2) : ein}` : "Foundation");
// A mailing address is not a place: "PO Box", digits and "c/o" in a city field are not shown as the foundation's city.
const NOT_A_CITY = /\bbox\b|\d|c\/o|\bp\.?\s?o\b/i;

export function acceptingEntry(e: Entry, a: Accepting, r: Pick<FoundationRec, "_site" | "url" | "_city" | "city" | "state">): Entry {
  const out = Object.create(Object.getPrototypeOf(e), Object.getOwnPropertyDescriptors(e)) as Entry; // keeps rows lazy
  const d = a.deadline;
  const web = e.sortClose ?? null; // a deadline its own website gave, checked more recently than the filing
  out.title = withoutCareOf(e.title, e.key.slice(4)); // "fdn:" + EIN
  const place = `${r._city || r.city}, ${r.state}`;
  out.facts = e.facts.filter((f) => f !== place || !NOT_A_CITY.test(String(r._city || r.city)));
  out.notice = accepting(a.taxYear);
  const site = siteHref(r._site ?? "");
  const filing = /^https:\/\//i.test(r.url ?? "") ? r.url : "";
  out.links = [
    ...(site ? [{ label: "Website", href: site, linkText: site.split("://")[1].replace(/\/$/, "").toLowerCase() }] : []),
    ...(filing ? [{ label: "IRS filing", href: filing, linkText: "Its filings on ProPublica" }] : []),
  ];
  out.acceptsBy = a.via;
  out.deadlineKind = web ? "date" : d.kind;
  // sortClose stays what its website said: it feeds the shortlist's due dates, reminders and the ETO payload, which must not
  // count down to a date only read from a filing. The filing's date is for this card and its sort.
  out.filingClose = d.kind === "date" ? d.ms : null;
  out.grants = []; // named grantees can be people (scholarships, medical help); the grants-per-year chart stays
  out.grantsWhere = "";
  if (!web) {
    out.side = d.kind === "date" ? `Next ${fmt(d.ms)}` : d.kind === "rolling" ? "No set deadline" : e.side;
    out.sideQuiet = d.kind !== "date";
  }
  const inner = Object.getOwnPropertyDescriptor(e, "rows")?.get;
  Object.defineProperty(out, "rows", {
    enumerable: true, configurable: true,
    get: () => {
      const all: DetailRow[] = (inner ? inner.call(e) : e.rows ?? []).filter((r: DetailRow) => !NO_CONTACT_ROWS.has(r.label));
      const held = new Set<string>();
      const rows = all.filter((r) => {
        if (/\S@\S/.test(r.text ?? "")) return false; // an email address in any row, even from its website
        if (!FREE_TEXT_ROWS.has(r.label)) return true;
        if (!namesSomeone(r.text)) return true;
        held.add(r.label);
        return false;
      }).map((r) => (FREE_TEXT_ROWS.has(r.label) && r.text ? { ...r, text: undangle(r.text) } : r));
      for (const label of ["What to send", "Restrictions"]) {
        if (held.has(label)) rows.push({ label, text: "The filing's wording is not shown here because it may name a person or a place. Read the filing before applying." });
      }
      const filed = all.find((r) => r.label === "Deadlines")?.text;
      const shownDeadline = filed && !held.has("Deadlines") ? undangle(filed) : "";
      const note: DetailRow[] = [];
      if (d.kind === "date") note.push({ label: "Next deadline", text: `${fmt(d.ms)}${d.several ? " (the next of the dates it lists)" : ""}. Worked out from its filing's wording "${d.text}". Confirm the date with the foundation.` });
      else if (d.kind === "rolling") note.push({ label: "Deadline", text: "Its filing says there is no set deadline." });
      else if (d.kind === "text") note.push({ label: "Deadline as filed", text: `${d.text} (no date could be read from it, so none is shown)` });
      else if (shownDeadline && !JUNK.test(shownDeadline)) note.push({ label: "Deadline as filed", text: `${shownDeadline} (no date could be read from it, so none is shown)` });
      const at = rows.findIndex((r) => r.label === "Deadlines");
      if (at >= 0) rows.splice(at, 1); // replaced by the line above, which says what was read from it
      const cut = rows.findIndex((r) => r.label === "Restrictions");
      rows.splice(cut >= 0 ? cut : rows.length, 0, ...note);
      return rows;
    },
  });
  return out;
}
