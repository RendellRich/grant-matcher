// "Foundations accepting applications": private foundations whose own IRS Form 990-PF says how to apply or gives a deadline
// and does not say it gives only to preselected groups or takes no unsolicited requests. These are not open calls (the
// foundation never announced one); the card says so and says what the filing said, for the tax year it was filed.
// Everything is read from fields the records already carry (apply.materials, apply.deadlines, apply.restrictions), with
// no outside lookup and no model. A deadline becomes a date only when the text is plain; otherwise the text is kept and
// no countdown is shown. A date is never made up.
import { applyContacts } from "./contact";
import type { DetailRow, Entry } from "./entries";
import { STATE_NAMES } from "./profile";
import { SAFE_CAPS, VOCABULARY } from "./vocabulary";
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
const JUNK = /^(?:(?:none|n\/?a)[\s.-]*)+$|^(?:no|none|n\/?a|na|n a|not applicable|unknown|various|varies|nothing|any|open|see (?!(?:the |our |its |their |foundation'?s )*(?:web ?site|www|online|http))[\w .,]*|contact above|available (?:up)?on request|tbd|[-.\s]*)\.?$/i;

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
  const text = clean(raw).replace(/^(\d{1,2})[ .-](\d{1,2})[ .-](\d{4})$/, "$1/$2/$3"); // "9 30 2026" is month, day, year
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

// Wording that only rules out a kind of request, so it is taken out of a field before the field is judged: "does not consider requests on
// behalf of individuals", "applications from individuals are not accepted", "telephone requests are not accepted", "does not accept
// applications for: multi-year grants". Each is a limit on who or how, not a foundation that takes no applications. A negation that
// reaches organizations too ("individuals or organizations") stays.
const NOT = String.raw`(?:(?:do|does|will|would|can|could)\s*(?:not|n't)|cannot|not|never|no longer|unable to)`;
const PEOPLE_NOUN = String.raw`(?:private\s+|any\s+|an\s+)?(?:individuals?|students?|persons?)\b(?!\s*(?:or|and|,|&|/)\s*(?:\w+\s+)?(?:organi[sz]ations?|charit\w+|groups|institutions|agencies|entities|non-?profits?|churches))`;
const CHANNEL = String.raw`(?:telephone|phone|paper|mailed|faxed|e-?mailed|verbal|oral|walk-?in|in-person|hard[- ]copy|handwritten|late|incomplete)`;
const NEG_PEOPLE = [
  String.raw`\b${NOT}\s+(?:currently\s+|generally\s+|normally\s+)?(?:accept\w*|consider\w*|make|made|award\w*|fund\w*|support\w*|review\w*|provide\w*|give\w*)\s+(?:[\w()/-]+\s+){0,5}?(?:to|from|for|of|on behalf of|by)\s+${PEOPLE_NOUN}`,
  String.raw`\bno\s+(?:grants?|scholarships?|loans?|awards?|funding|funds|requests?|applications?|assistance|gifts?|contributions?)\s+(?:will be made |are made |is made |given |are given )?(?:to|from|for)\s+${PEOPLE_NOUN}`,
  String.raw`\b(?:individuals?|students?)(?:\(s\))?\b[^.;]{0,40}?\b(?:will|would|are|is|can|cannot)\s*(?:not|n't)\s+(?:be\s+)?(?:accept|consider|eligible|fund|made|honou?r|reviewed|entertain)\w*`,
];
const ONLY_A_KIND = new RegExp([
  ...NEG_PEOPLE,
  String.raw`\b${CHANNEL}\s+(?:grant\s+)?(?:requests?|applications?|proposals?|inquiries|submissions?|copies)\s+(?:are|is|will be)?\s*not\s+\w+`,
  String.raw`\b${NOT}\s+accept\s+${CHANNEL}\s+(?:grant\s+)?(?:requests?|applications?|proposals?|inquiries)`,
  String.raw`\b(?:paper|hard) cop(?:y|ies)\s+(?:are|is)\s+not\s+accepted|\bnot accepted in any other (?:means|way|form|format|manner)`,
  String.raw`\b${NOT}\s+(?:accept|consider)\w*\s+(?:\w+\s+){0,2}(?:for\s*:[^.]*|on behalf of|from outside|from out-of)|\bnot\s+consider\s+anything\b`,
  // "organizations that serve the needy" is a charity for people, but the foundation's applicants are the organizations
  String.raw`\b(?:organi[sz]ations?|charit(?:y|ies)|agencies|institutions|programs?|non-?profits?|entities)\s+(?:that|which|who|to|serving|serve|serves|providing|provide|helping|help|assisting|assist|working|for|benefiting|benefit)\b[^.;]{0,50}\bneedy\b`,
].join("|"), "gi");
// Whether the filing says who APPLIES is organizations: "applicants must be 501(c)(3)", "organizations only", an IRS determination letter
// asked for, grants to tax-exempt organizations, or "applications from individuals are not accepted". A foundation describing itself
// ("is a public charity that helps students") does not count. Then "individuals", "students" and the like name who the organizations
// serve; the soft people words stop counting against the foundation.
const ORG_CLEAR = new RegExp([
  String.raw`\bapplicants?\s+(?:must|should|need to|have to|shall)\s+be\b[^.;]{0,50}\b(?:501|tax[- ]exempt|exempt|non-?profit|charit\w+|organi[sz]ations?)`,
  String.raw`\bmust be (?:a |an )?(?:\w+ ){0,2}(?:501|tax[- ]exempt|non-?profit|charit\w+|organi[sz]ation)`,
  String.raw`\b(?:organi[sz]ations?|charit(?:y|ies)|non-?profits?|entities)\s+only\b`,
  String.raw`\birs determination|\bdetermination letter|\bproof of (?:501|tax[- ]exempt|exempt|non-?profit)|\bcopy of (?:the |its |your )?(?:irs|501)`,
  String.raw`\b(?:grants?|awards?|funds?|contributions?|funding|gifts?)\b[^.;]{0,40}\b(?:to|for)\s+(?:\w+\s+){0,3}(?:501|tax[- ]exempt|exempt|non-?profit|existing charitable|qualified)\s*\(?c?\)?\(?3?\)?\s*(?:charitable\s+)?(?:organi[sz]ations?|entities|agencies)`,
  String.raw`(?:^|[;:.]\s*|\b(?:to|from|by|only|among)\s+(?:\w+\s+){0,2})(?:tax[- ]exempt|exempt|non-?profit|501\s*\(?c\)?\s*\(?3\)?)\s+(?:charitable\s+)?(?:organi[sz]ations?|entities|agencies|institutions)`,
  ...NEG_PEOPLE,
].join("|"), "i");
// A foundation that says it also gives to individuals, though organizations can clearly apply: listed, with a line saying so.
const ALSO_INDIVIDUALS = /\b(?:to|and|or|for)\s+(?:private |qualifying |eligible |needy )?individuals\b|\bindividuals\s+(?:and|or|who)\b|\bprincipally to individuals\b/i;
const MAYBE_NEGATED = /\b(?:not|no|never|cannot|unable|needy)\b|n't/i; // a field with none of these has nothing for ONLY_A_KIND to take out
const strip = (f: string) => (MAYBE_NEGATED.test(f) ? f.replace(ONLY_A_KIND, " ") : f);

// What a filing says when no one applies: the shared pattern (score.ts) and wording it doesn't cover. Each field of the filing is
// read on its own, so one field's "only" never joins another field's "specified".
const DECLINES = new RegExp(
  String.raw`\b(?:not|no longer|never)\s+(?:currently\s+|presently\s+|generally\s+)?(?:accept\w*\b(?!\s+(?:by|via|through)\s+(?:mail|phone|fax|e-?mail|telephone|post))|consider\w*|review\w*|solicit\w*|seek\w*|invit\w*)`
  + String.raw`|\bno\s+(?:applications?|requests|proposals)\b(?!\s*,?\s*(?:forms?|deadlines?|procedures?|process|(?:is|are) (?:needed|necessary|required)|needed|necessary|required|or proposals?|just|but|requests? (?:are |may |can |will be )?(?:accepted|welcome)))`
  + String.raw`|\bfunds? (?:are|is) (?:fully |all )?(?:committed|allocated)\b`
  + String.raw`|\b(?:only|solely|exclusively)\s+(?:to\s+)?(?:\w+\s+){0,4}(?:selected|chosen|designated|specified|pre-?approved)\b`
  + String.raw`|\b(?:do|does)n't (?:solicit|accept|take)\b|\b(?:do|does) not (?:solicit|take)\b`
  + String.raw`|\bno longer (?:taking|making|awarding|giving|considering)\b|\bliquidat|\btermination\b|\bnot (?:at this time|currently open|open)\b|\bwill not be responded\b|\brarely (?:fund|funds|funded|accepts?|considers?|makes?|made|given|awards?|awarded|supports?)\b[^.;]{0,40}\b(?:unsolicited|new|outside)\b|\bunsolicited\b[^.;]{0,30}\brarely\b`
  + String.raw`|\bonly\b[^.;]{0,30}\bemployees\b|\bemployees? (?:assistance|relief|only)\b|\bemployees? of\b|\bcompany employees\b|\bemployee (?:disaster|hardship|emergency)\b`
  + String.raw`|\bnot been (?:determined|established)\b|\bbound requests\b`
  + String.raw`|\bemployees and retirees\b|\bretirees of\b|\blimited to (?:the )?(?:[a-z-]+ ){0,3}employees\b|\bemployees (?:will|may|can|must)\b|\bemployee dependents\b|\bdependents of\b|\bemployed by\b|\b(?:active )?team members\b`
  + String.raw`|\bpersons? showing\b|\b(?:55|60|62|65) (?:years of age )?or (?:older|over)\b|\bpredetermined\b(?!\s+(?:formal\s+)?(?:forms?|formats?|applications?|deadlines?|guidelines?|procedures?))`
  + String.raw`|\bdissolv|\bwound[- ]down\b|\bceased\b|\bpre-?selected\b`
  + String.raw`|\bneedy\b|\bworthy\s+(?:individuals?|persons?|students?|people|youth|children|families|needy|poor|recipients?|applicants?)\b|\b(?:persons?|people|families|individuals|residents) (?:who are |in |with )?(?:financial )?need\b|\bpersons? in (?:financial )?need\b`
  + String.raw`|\bchurches only\b|\b(?:only|solely|exclusively)\b[^.;]{0,30}\b(?:churches|church|synagogues?|congregations?)\b`, "i");
// A foundation that picks its own grantees (requestsRule in prospects.ts), without "officers" ("a list of officers") or "invited"
// ("invited to submit a full proposal").
const PICKS_ITSELF = /selected by|chosen by|selected from|by invitation|invitation only|only (?:upon |by )?invit\w+|nominat|favorably known/i;
// More wording that marks a fund for people, not organizations, beyond forPeople and the scorer's SCHOLARSHIP rule: "Schol FD"
// in a name, graduates of a school, seniors. The hard words always do; the soft ones (the people an organization serves, or a school
// it is a grantee of) only when the filing never says who applies is organizations (ORG_CLEAR).
const PEOPLE_HARD = /\bschol\w*|\b(?:educational|student) loans?\b|\bstudent (?:grants?|aid|assistance|awards?|financial)\b|\bpersonal information\b|\bwomen or girls in need\b|\bin need of a (?:rest|vacation)\b|\bfamily of such\b|\bactive duty\b|\bpoor and distressed|\bdistressed (?:persons|individuals|situations)|\bacademic (?:and|&) financial|\bfinancial (?:and|&) academic|\bpatients?\b|\bteachers? who|\bindigent|\bcurriculum vitae|\bcv\b|\bletters? of (?:a )?recommendation|\bresearch proposal|\bhigh school (?:senior|student|grad)\w*/i;
const PEOPLE_SOFT = /\bgraduat\w+|\battend\w*|\bcollege|\benrolled|\bundergraduates?\b|\b(?:high school|graduating|college|school|hs)\s+seniors?\b|\bseniors? (?:of|at|from)\b[^.;]{0,40}\b(?:high|school|academy|hs)\b|\bsenior (?:class|year)\b|\ba senior\b|\bseniors? (?:who|graduating|planning|attending)\b/i;
const SITE_ONLY = /^(?:please\s+)?(?:see|visit|go to|refer to)\s+(?:the\s+|our\s+|its\s+|their\s+|foundation'?s\s+)*(?:web ?site|home ?page)\.?$/i;
const PEOPLE_TEXT =/scholarship|tuition|financial aid|social security|date of birth|\bgpa\b|transcript/i; // forPeople's words that no organization context excuses
const PEOPLE_EXTRA = new RegExp(`${PEOPLE_HARD.source}|${PEOPLE_SOFT.source}`, "i");
// What a method reads like once the "nothing to send" phrases are taken out.
const BARE_METHOD = /^(?:pre-?outlined forms?|narrative forms?|grant requests?|direct e-?mail to|e-?mail|official forms? (?:is|are) not required)\.?$/i; // says nothing about how to apply
const NOTHING_TO_SEND = /\bno (?:predetermined|pre-?determined|specific|particular|prescribed|special|set|formal|specified|required|standard)?\s*(?:application\s*)?(?:forms?|formats?|applications?)(?: required| necessary)?\b|\bsee (?:attached|footnotes?|attachment|statement|schedule)\b|\bavailable (?:up)?on request\b|\bcontact above\b|\bnone specified\b/gi;
const METHOD = /\b(?:should (?:contain|include)|must (?:contain|include|state|be stated)|any written format|letters?|written|writing|applications?|apply|proposals?|inquir\w+|submit\w*|e-?mail|online|web ?site|forms?|resumes?|budgets?|brochure|(?:a|an|the|your|each|any|all|formal|informal|brief|simple)\s+requests?|requests? (?:should|must|for (?:funding|a grant|funds?|support)|may be|are to be|letter)|proof of|ein|description of (?:the )?(?:project|organi[sz]ation|request|purpose|program|need|proposed)|name of (?:the )?(?:organi[sz]ation|applicant)|purpose of (?:the |this |their |our )?(?:charitable )?(?:grant|request|organi[sz]ation|contribution|gift))\b|https?:|www\.|\.(?:org|com|net|edu)\b/i;

// A free-text field that holds a person's name or a mailing address is left off the card. Returns have been tidied to sentence case, so
// a capitalised word that is not the first of a sentence is a name, a place or an organization; all are left off (this costs some usable
// text and keeps the no-personal-data rule). The first word of a sentence passes when it is an ordinary word.
const CAPS_OK = new Set(("a i organization organizations program irs internal revenue service code section form inc llc us usa united states america treasury foundation trustees trustee board directors director "
  + "officers committee executive president letter loi pdf pf ein no yes january february march april may june july august september october november december monday tuesday wednesday "
  + "thursday friday saturday sunday " + Object.values(STATE_NAMES).join(" ").toLowerCase().replace(/[^a-z ]/g, "")).split(" "));
const STARTS = new Set(("as one financial a an the all any applications application applicant applicants apply applying proposal proposals request requests requested letter letters written writing submit submitted send "
  + "please see none no not only there this that contact call email e-mail mail online grants grant funds funding foundation organizations organization preference priority must should by to for in on at if "
  + "with we our it each every per general charitable tax formal informal brief short complete completed detailed initial inquiries inquiry visit refer accepted upon unrestricted limited restricted "
  + "grantees recipients gifts donations contributions their its these those non-profit nonprofit deadline deadlines quarterly annually annual monthly rolling ongoing varies various yearly twice open continuous continuously anytime year biannually semi-annually before after until").split(" "));
const ADDRESS = /\bp\.?\s?o\.?\s*box\b|\bpost office box\b|\bbox\s+\d+|\bc\/o\b|\bcare of\b|\battn\b|\battention\s*:/i;

const OWN = new Map<string, Set<string>>(); // a foundation's name words, worked out once per name
const ownWords = (own: string) => {
  let w = OWN.get(own);
  if (!w) { w = new Set(own.toLowerCase().match(/[a-z]{3,}/g) ?? []); if (OWN.size > 5000) OWN.clear(); OWN.set(own, w); }
  return w;
};

/** The first word of free text from a return that may be a name, a place or part of a mailing address ("" when none), so the text
 *  stays off an accepting card. `own` is the foundation's own name: it is public on the card's title, so its words are not private. */
export function nameBlock(text: string | undefined, own = ""): string {
  const t = clean(text);
  if (!t) return "";
  if (ADDRESS.test(t) || t.includes("@")) return "address or email"; // a mailing address, or an email address even one written "name@mail. com"
  const mine = ownWords(own);
  const words = t.split(" ");
  // Lower case and shouting are not safe either: every word must be an ordinary word of a filing (vocabulary.ts), a month, a state,
  // a number or a web address. "direct inquiries to jordan example at" is dropped; so is any rare word.
  for (const raw of words) {
    for (const part of raw.toLowerCase().replace(/['\u2019]s\b/g, "").split(/[-/]/)) {
      const w = part.replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, "");
      if (w.length < 2 || /[\d@.]/.test(w) || /^https?:|^www\./.test(w) || /\.(?:org|com|net|edu)/.test(raw.toLowerCase())) continue;
      if (!VOCABULARY.has(w) && !CAPS_OK.has(w) && !mine.has(w)) return w;
    }
  }
  for (let i = 0; i < words.length; i++) {
    const w = words[i].replace(/^[("'“]+|[)"'.,;:!?”]+$/g, "").replace(/['’]s$/, "");
    if (!/^[A-Z]/.test(w) || /\d/.test(w) || w.includes("@") || /^(?:https?:|www\.)/i.test(w) || /\.(?:org|com|net|edu)/i.test(w)) continue;
    const lower = w.toLowerCase();
    const start = i === 0 || /[.!?:;]["')]*$/.test(words[i - 1]);
    if (CAPS_OK.has(lower) || mine.has(lower)) continue;
    if (/^[A-Z]{2,4}$/.test(w) && !start) continue; // an acronym: LOI, EIN, PDF
    if (start && STARTS.has(lower)) continue;
    // Title Case ("Should Include A Complete Description"): fine when every part is an ordinary word of a filing, never a name's.
    if (lower.split(/[-/]/).every((x) => SAFE_CAPS.has(x) || mine.has(x))) continue;
    return w;
  }
  return "";
}
/** Whether free text from a return holds a name, a place or a mailing address, and so stays off an accepting card. */
export const namesSomeone = (text: string | undefined, own = "") => nameBlock(text, own) !== "";
/** Text with what a scrub left dangling at its end taken off ("... call the foundation at", "... or"). */
const DANGLING = /(?:\s+(?:at|or|and|to|by|call|phone|email|e-mail|contact|attn|send|mail)|[,;:])+\s*\.?$/i;
const undangle = (t: string) => clean(t).replace(DANGLING, "").replace(/\s+([.,;])/g, "$1");
const free = (text: string | undefined, own = "") => (clean(text) && !namesSomeone(text, own) ? clean(text) : "");

/** Whether the how-to-apply text says what to send: a letter, an application, a proposal, a website. "None", "N/A", "no
 *  specific form" and "see attached" say nothing. */
export function givesMethod(materials: string | undefined): boolean {
  const t = clean(materials);
  if (!t || JUNK.test(t) || BARE_METHOD.test(t)) return false;
  return METHOD.test(t.replace(NOTHING_TO_SEND, " "));
}

export interface Accepting {
  deadline: Deadline;
  /** What the filing gave: how to apply, a deadline, or both. */
  via: "method" | "deadline" | "both";
  taxYear: string;
  /** Its filing also says it gives to individuals, though organizations can clearly apply. */
  alsoIndividuals?: boolean;
}

/** The notice every card carries. */
export const accepting = (taxYear: string | undefined) =>
  `From the foundation's IRS filing for tax year ${taxYear || "unknown"}. Confirm on their website before applying.`;

/** A private foundation's listing as "accepting applications", or null. It must have grants to organizations (the files only
 *  hold ones that do), not be a scholarship fund (the scorer's SCHOLARSHIP rule), not say it gives only to preselected
 *  groups or takes no unsolicited requests, and give how to apply or a deadline. */
export function acceptingFor(r: FoundationRec, today: Date): Accepting | null {
  const v = acceptingCheck(r, today);
  return typeof v === "string" ? null : v;
}

/** acceptingFor, or the reason a foundation is left out ("DECLINES:not accepting", "no method", ...), for audits of the rules. */
export function acceptingCheck(r: FoundationRec, today: Date): Accepting | string {
  const b = settled(r);
  if (typeof b === "string") return b;
  const day = today.getFullYear() * 400 + today.getMonth() * 32 + today.getDate();
  if (b.day !== day || !b.deadline) { b.deadline = parseDeadline(b.deadlineText, today); b.day = day; } // read once per record per day
  const deadline = b.deadline;
  const dated = deadline.kind === "date" || deadline.kind === "rolling";
  if (!b.method && !dated) return b.noMethod();
  return { deadline, via: b.method && dated ? "both" : b.method ? "method" : "deadline", taxYear: b.taxYear, ...(b.alsoIndividuals ? { alsoIndividuals: true } : {}) };
}

// Everything about a filing that does not depend on today's date, worked out once per record (the rules read the same text every time
// a list is ranked, and ranking happens on every search and every refinement).
interface Settled { deadlineText: string; method: boolean; noMethod: () => string; taxYear: string; alsoIndividuals: boolean; day?: number; deadline?: Deadline }
const SETTLED = new WeakMap<object, Settled | string>();
function settled(r: FoundationRec): Settled | string {
  let v = SETTLED.get(r);
  if (v === undefined) { v = settle(r); SETTLED.set(r, v); }
  return v;
}
function settle(r: FoundationRec): Settled | string {
  if ((r.kind ?? "Private foundation") !== "Private foundation") return "kind";
  if (r.preselected_only || (r.grant_count ?? 0) < 1) return r.preselected_only ? "preselected flag" : "no grants";
  if (/\bemployees?\b/i.test(`${r.name ?? ""} ${r._name ?? ""}`)) return "employee name"; // a fund for a company's own staff
  const a = (r._apply ?? r.apply ?? {}) as Record<string, string>;
  const fields = [a.materials, a.restrictions, a.deadlines].map(clean).filter(Boolean);
  if (!fields.length) return "no text";
  if (scholarshipFund({ ...r, apply: {}, _apply: {} }) || PEOPLE_EXTRA.test(String(r.name ?? ""))) return "scholarship fund (grants or name)";
  const text = fields.map(strip);
  let clear: boolean | undefined; // ORG_CLEAR is only read when a people word turns up
  const orgClear = () => (clear ??= ORG_CLEAR.test(fields.join(". ")));
  const cycle = r._cycle?.q ?? ""; // what its own website said when last read: "does not accept unsolicited grant applications"
  if (cycle && NO_UNSOLICITED.test(cycle)) return `website says no:${cycle.slice(0, 40)}`;
  let alsoIndividuals = false;
  for (const f of text) {
    for (const [why, re] of [["NO_UNSOLICITED", NO_UNSOLICITED], ["DECLINES", DECLINES], ["PICKS_ITSELF", PICKS_ITSELF], ["PEOPLE_HARD", PEOPLE_HARD], ["PEOPLE_HARD", PEOPLE_TEXT]] as const) {
      const m = f.match(re);
      if (m) return `${why}:${m[0]}`;
    }
    const m = f.match(PEOPLE_SOFT) ?? (forPeople(f) ? f.match(/student|individuals?/i) : null);
    if (m && !orgClear()) return `PEOPLE_SOFT:${m[0]}`;
    if (ALSO_INDIVIDUALS.test(f) && orgClear()) alsoIndividuals = true;
  }
  // Judged on what the card will show: the scrubbed text, or a website to confirm on, or a date or "no set deadline" that was read.
  const c = applyContacts(r);
  const own = withoutCareOf(String(r._name ?? r.name ?? ""));
  const site = Boolean(siteHref(r._site ?? ""));
  const shown = givesMethod(free(c.materials, own)) && (site || !SITE_ONLY.test(clean(c.materials))); // "see website" with no website to link says nothing
  const viaSite = givesMethod(a.materials) && site;
  const m = clean(c.materials);
  const noMethod = () => (!m ? "no method (empty)" : namesSomeone(m, own) ? `no method (vocab gate:${nameBlock(m, own)})` : "no method (not a method)");
  return { deadlineText: free(c.deadlines, own), method: shown || viaSite, noMethod, taxYear: String(r.tax_year ?? ""), alsoIndividuals };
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
const careOf = (title: string, ein = "") => withoutTrusteeName(title).replace(/\s*(?:[-,;]\s*)?\b(?:c\/o|attn\.?|attention|care of)\b.*$/i, "").replace(/\s+(?:CO|(?<=\b(?:Inc|Foundation|Fund|Fdn|Trust)\s)co)\b(?!\s+(?:Inc|Ltd|Char\w*|Tr|Trust|Agy)\b).*$/, "").replace(/\s+#?\d{6,}$/, "").trim() || (ein ? `Foundation, EIN ${ein.length === 9 ? ein.slice(0, 2) + "-" + ein.slice(2) : ein}` : "Foundation");
const CARE_OF = new Map<string, string>(); // titles come back every time a list is ranked
export const withoutCareOf = (title: string, ein = ""): string => {
  const k = `${ein}|${title}`;
  let v = CARE_OF.get(k);
  if (v === undefined) { v = careOf(title, ein); if (CARE_OF.size > 20000) CARE_OF.clear(); CARE_OF.set(k, v); }
  return v;
};
// A mailing address is not a place: "PO Box", digits and "c/o" in a city field are not shown as the foundation's city.
const NOT_A_CITY = /\bbox\b|\d|c\/o|\bp\.?\s?o\b/i;

export function acceptingEntry(e: Entry, a: Accepting, r: Pick<FoundationRec, "_site" | "url" | "_city" | "city" | "state">): Entry {
  const out = Object.create(Object.getPrototypeOf(e), Object.getOwnPropertyDescriptors(e)) as Entry; // keeps rows lazy
  const d = a.deadline;
  const web = e.sortClose ?? null; // a deadline its own website gave, checked more recently than the filing
  out.title = withoutCareOf(e.title, e.key.slice(4)); // "fdn:" + EIN
  const place = `${r._city || r.city}, ${r.state}`;
  out.facts = [...e.facts.filter((f) => f !== place || !NOT_A_CITY.test(String(r._city || r.city))), ...(a.alsoIndividuals ? ["Also gives to individuals"] : [])];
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
  let cached: DetailRow[] | undefined; // worked out the first time a card is opened or compared, not on every read
  Object.defineProperty(out, "rows", {
    enumerable: true, configurable: true,
    get: () => cached ??= (() => {
      const all: DetailRow[] = (inner ? inner.call(e) : e.rows ?? []).filter((r: DetailRow) => !NO_CONTACT_ROWS.has(r.label));
      const held = new Set<string>();
      const rows = all.filter((r) => {
        if ((r.text ?? "").includes("@")) return false; // an email address in any row, even from its website
        if (!FREE_TEXT_ROWS.has(r.label)) return true;
        if (!namesSomeone(r.text, out.title)) return true;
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
    })(),
  });
  return out;
}
