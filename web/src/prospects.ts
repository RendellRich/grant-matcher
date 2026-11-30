// "Funders to approach": foundations that are good prospects for a nonprofit even when they post no open call. Most
// foundations never announce one, so this reads what each foundation's own IRS return says about who it funds and how
// to reach it. Every rule reads fields the records and the profile already have (no outside lookups, no model), so the
// same record and profile always give the same lines. Where the return is thin the line says "likely" or "check".
// It never changes the match scores: it is a second list beside them.
import { type FitLine } from "./fit";
import { BUDGET_BANDS, currentBand, keywordHits, money, NO_UNSOLICITED, SCHOLARSHIP, SCHOLARSHIP_SHARE, STATE_NAMES, asks501c3, type FoundationRec, type Profile } from "./score";

const stateName = (code: string | undefined) => (code ? (STATE_NAMES as Record<string, string>)[code] ?? code : "");
const plural = (n: number, noun: string) => `${n.toLocaleString("en-US")} ${noun}${n === 1 ? "" : "s"}`;
const sized = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n > 0;
const budgetOf = (band: string) => BUDGET_BANDS[currentBand(band)] ?? 250_000;

/** A foundation with fewer grants than this is too thin to describe a typical grant or what it funds. */
export const MIN_GRANTS = 3;
/** Fewer grants than this is described, but with a check first. */
export const THIN_GRANTS = 5;
/** A latest return this many years old or more is flagged. */
export const STALE_YEARS = 3;
const NATIONAL_STATES = 5;
/** A foundation is a prospect for a state when this share of its grants, or this many, went there. */
export const MIN_SHARE = 0.2;
export const MIN_GRANTS_HERE = 3;

// ---------- who is a prospect ----------

/** A foundation whose website says it takes applications or has a deadline is an open call, shown in the match list. */
export function hasOpenCall(r: Pick<FoundationRec, "_cycle">): boolean {
  const s = r._cycle?.s;
  return s === "open" || s === "deadline" || s === "apply";
}

/** Mostly scholarships paid to students: not a funder for an organization (same test as the scorer's). */
export function scholarshipFund(r: Pick<FoundationRec, "sample_grants" | "top_purposes">): boolean {
  const samples = (r.sample_grants ?? []).filter((g) => g && typeof g === "object");
  const hits = samples.filter((g) => SCHOLARSHIP.test(g.purpose ?? "")).length;
  const topOnes = (r.top_purposes ?? []).slice(0, 10).filter((p) => SCHOLARSHIP.test(p)).length;
  return (samples.length > 0 && hits / samples.length >= SCHOLARSHIP_SHARE) || topOnes >= 3;
}

// ---------- giving history ----------

export interface GivingFacts {
  grants: number;
  typical: number | null;
  smallest: number | null;
  largest: number | null;
  taxYear: string;
  /** "Florida (12), Georgia (3)": where the grants went, most first. */
  places: string;
  /** Cities of its listed grants, most first. */
  cities: string[];
  /** What the grants were for, as short phrases. */
  kinds: string[];
  /** Every state it gave to, for "gives in N states". */
  spread: number;
}

const JUNK_KIND = /@|^\W*$|\b(n\/?a|none|see (attached|statement)|various|unrestricted)\b|\d{3,}/i;

/** What a foundation's past grants were for, as up to three short phrases (its own words, tidied). */
export function kindsFunded(purposes: string[] | undefined): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of purposes ?? []) {
    const p = String(raw ?? "").replace(/\s+/g, " ").trim().toLowerCase();
    if (p.length < 3 || p.length > 60 || JUNK_KIND.test(p) || seen.has(p)) continue;
    seen.add(p);
    out.push(p);
    if (out.length === 3) break;
  }
  return out;
}

export function givingFacts(r: FoundationRec): GivingFacts {
  const states = Object.entries(r.recipient_states ?? {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  const cityCount = new Map<string, number>();
  for (const g of r.sample_grants ?? []) {
    if (!g || typeof g !== "object" || !g.city) continue;
    const name = g._city_title ?? g._city ?? g.city.toLowerCase().replace(/(^|\s)(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
    cityCount.set(name, (cityCount.get(name) ?? 0) + 1);
  }
  return {
    grants: r.grant_count ?? 0,
    typical: sized(r.grant_median) ? r.grant_median : null,
    smallest: sized(r.grant_min) ? r.grant_min : null,
    largest: sized(r.grant_max) ? r.grant_max : null,
    taxYear: String(r.tax_year ?? ""),
    places: states.slice(0, 3).map(([s, n]) => `${stateName(s)} (${n})`).join(", "),
    cities: [...cityCount.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 3).map(([c]) => c),
    kinds: kindsFunded(r.top_purposes),
    spread: states.length,
  };
}

/** The history as short lines for the card. A missing fact is left out, never guessed. */
export function givingLines(f: GivingFacts): string[] {
  const out: string[] = [];
  if (f.grants) {
    const when = f.taxYear ? ` on its ${f.taxYear} return` : "";
    out.push(`${plural(f.grants, "grant")}${when}`);
  }
  if (f.typical) out.push(f.smallest && f.largest && f.largest !== f.smallest
    ? `Typical grant ${money(f.typical)}, from ${money(f.smallest)} to ${money(f.largest)}`
    : `Typical grant ${money(f.typical)}`);
  if (f.places) out.push(`Gave in ${f.places}`);
  if (f.cities.length) out.push(`Its listed grants include ${f.cities.join(", ")}`);
  if (f.kinds.length) out.push(`Purposes it listed: ${f.kinds.join(", ")}`);
  return out;
}

// ---------- how to approach ----------

export interface ApproachRow { label: string; text?: string; href?: string; linkText?: string }
export interface Approach {
  /** One sentence: what to do first. */
  how: string;
  rows: ApproachRow[];
}

const FREE_MAIL = new Set([
  "gmail.com", "googlemail.com", "yahoo.com", "ymail.com", "aol.com", "hotmail.com", "outlook.com", "msn.com", "live.com",
  "icloud.com", "me.com", "mac.com", "comcast.net", "att.net", "sbcglobal.net", "verizon.net", "bellsouth.net", "cox.net",
  "earthlink.net", "protonmail.com", "optonline.net", "charter.net", "mail.com", "gmx.com", "juno.com", "roadrunner.com", "frontier.com",
]);
// An office mailbox, not a person's: "info@", "grants@", "foundation@". Anything else (a first name, initials) is left out.
const ROLE_BOX = /^(info|contact|grants?|grantmaking|grants-?(admin|manager|team)|giving|apply|applications?|admin|administrator|office|foundation|inquir(y|ies)|programs?|support|hello|mail|communications|funding|requests?|trustees?)$/i;
// Words that mark a bank, firm or office rather than a household. "C/O Bank of America" is a business address.
const BUSINESS = /\b(?:p\.?\s?o\.?\s*box|box\s+\d+|suite|ste\.?\s*\d|floor|unit\s+\w+|bank|trust (?:co|company|dept|department|services)|llp|llc|associates|advis\w*|wealth|capital|partners|cpa|law (?:office|firm))\b|\bn\.a\.|& co\b|#\s*\d/i;
const EMAIL_IN_TEXT = /(?:mailto:)?[\w.+-]+@[\w-]+(?:\.[\w-]+)+/gi;
const PHONE_IN_TEXT = /\(?\b\d{3}\)?[-. ]?\d{3}[-. ]?\d{4}\b/g;

/** Free text from a return with email addresses and phone numbers taken out (they can be a person's). */
export function withoutContacts(text: string | undefined): string {
  return String(text ?? "").replace(EMAIL_IN_TEXT, "").replace(PHONE_IN_TEXT, "").replace(/\s{2,}/g, " ").replace(/\s+([.,;])/g, "$1").trim();
}

/** An email address that is a business mailbox: an office role at a domain that isn't a free mail service. */
export function businessEmail(email: string | undefined): string {
  const e = String(email ?? "").trim().toLowerCase();
  const m = e.match(/^([^@\s]+)@([^@\s]+\.[a-z]{2,})$/);
  if (!m || FREE_MAIL.has(m[2]) || !ROLE_BOX.test(m[1])) return "";
  return e;
}

function phoneText(v: string | undefined): string {
  let d = String(v ?? "").replace(/\D/g, "");
  if (d.length === 11 && d.startsWith("1")) d = d.slice(1);
  return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : "";
}

const MAX_WHAT = 280;

/** How to reach the foundation, from its return, with business contacts only. A private foundation's contact name,
 *  personal email, and a street address that looks like a home are never shown; the website, an office mailbox, a
 *  PO box or suite, and what its return says to send are. */
export function approach(r: FoundationRec, siteHref: string): Approach {
  const a = (r._apply ?? r.apply ?? {}) as Record<string, string>;
  const org = (r.kind ?? "Private foundation") !== "Private foundation";
  const email = businessEmail(a.email);
  const addr = String(a.address ?? "").trim();
  const addrOk = Boolean(addr) && (org || BUSINESS.test(`${addr} ${a.contact ?? ""}`));
  const phone = phoneText(a.phone);
  const phoneOk = Boolean(phone) && (org || addrOk || Boolean(email) || Boolean(siteHref));
  const rows: ApproachRow[] = [];
  if (siteHref) rows.push({ label: "Website", href: siteHref, linkText: siteHref.split("://")[1].replace(/\/$/, "").toLowerCase() });
  if (email) rows.push({ label: "Email", href: `mailto:${email}`, linkText: email });
  if (phoneOk) rows.push({ label: "Phone", text: phone });
  if (addrOk) rows.push({ label: "Mail", text: addr });
  const what = withoutContacts(a.materials).slice(0, MAX_WHAT);
  if (what) rows.push({ label: "What its return says to send", text: what });
  const when = withoutContacts(a.deadlines).slice(0, 160);
  if (when) rows.push({ label: "Deadlines it lists", text: when });
  const closed = r.preselected_only || NO_UNSOLICITED.test(a.restrictions ?? "") || r._cycle?.s === "closed";
  const how = closed
    ? "Ask someone who knows the foundation for an introduction first; a short letter of inquiry may still be read"
    : siteHref ? "Visit its website for how to apply, then send a short letter of inquiry if it doesn't say"
    : "Write a letter of inquiry";
  return { how, rows };
}

// ---------- rules ----------

export type ProspectRule = { why: FitLine } | { check: FitLine } | null;
const why = (text: string): ProspectRule => ({ why: { text } });
const check = (text: string): ProspectRule => ({ check: { text } });

/** Where its grants went against the profile's state. Returns the rule and whether the foundation gives there at all. */
export function stateGivingRule(r: Pick<FoundationRec, "grant_count" | "recipient_states" | "state">, state: string | undefined): ProspectRule {
  const home = stateName(state);
  if (!home || !state) return null;
  const n = r.grant_count ?? 0;
  const inState = r.recipient_states?.[state] ?? 0;
  if (!n) return check("Where it gives isn't listed");
  if (inState / n >= 0.5) return why(`${inState} of its ${n} grants on its latest return went to ${home} groups`);
  if (inState > 0) return check(`Only ${inState} of its ${n} grants on its latest return went to ${home} groups`);
  if (r.state === state) return check(`Based in ${home}, but none of its latest grants went to ${home} groups; check where it gives`);
  return null;
}

/** Its listed grants, and its base, against the person's cities (a county word is already expanded to its places). */
export function countyGivingRule(r: Pick<FoundationRec, "city" | "state" | "sample_grants" | "hist" | "_city_title">, state: string | undefined, cities: string[]): ProspectRule {
  const mine = new Set(cities.map((c) => c.trim().toLowerCase()).filter(Boolean));
  if (!mine.size) return check("Add your county or cities to see whether it funds your area");
  const named = new Set<string>();
  let count = 0;
  for (const g of r.sample_grants ?? []) {
    if (g && typeof g === "object" && g.state === state && mine.has(String(g.city ?? "").toLowerCase())) {
      count += 1;
      named.add(g._city_title ?? String(g.city));
    }
  }
  const past = Object.keys(r.hist?.pl ?? {}).filter((p) => mine.has(p));
  if (count) return why(`Funded ${plural(count, "group")} in ${[...named].sort().join(", ")}, where you work`);
  if (past.length) return why("Has funded groups in your area in past years");
  if (r.state === state && mine.has(String(r.city ?? "").toLowerCase())) return why(`Based in ${r._city_title ?? r.city}, one of your cities`);
  return check("None of its listed grants went to your cities; ask where it funds");
}

/** Past grant purposes against the profile's key words. */
export function focusRule(r: Pick<FoundationRec, "top_purposes" | "sample_grants" | "_mission">, keywords: string[]): { rule: ProspectRule; hits: string[] } {
  const words = keywords.map((k) => k.trim()).filter(Boolean);
  if (!words.length) return { rule: check("Add key words about your work to check whether its past grants match"), hits: [] };
  const text = [...(r.top_purposes ?? []), ...(r.sample_grants ?? []).map((g) => g?.purpose ?? ""), r._mission ?? ""].join(" ");
  const hits = keywordHits(words, text);
  if (hits.length) return { rule: why(`Past grants mention ${hits.slice(0, 4).join(", ")}`), hits };
  return { rule: check("Its past grants don't mention your key words; check what it funds"), hits: [] };
}

/** A typical grant against the budget. Nothing listed is unknown, never a fit. */
export function sizeRule(median: number | null | undefined, band: string): ProspectRule {
  if (!sized(median)) return check("Typical grant size isn't listed");
  const budget = budgetOf(band);
  if (median > budget) return check(`Typical grant (${money(median)}) is large for your budget; ask for a smaller amount or look elsewhere first`);
  if (median > budget / 2) return check(`Typical grant (${money(median)}) is close to your whole budget; check it fits`);
  return why(`Typical grant (${money(median)}) is likely a size you can ask for`);
}

/** Whether the return says it takes requests. "Only to preselected organizations" and "no unsolicited requests" mean no. */
export function requestsRule(r: Pick<FoundationRec, "preselected_only" | "apply" | "_apply" | "_cycle">): { rule: ProspectRule; closed: boolean } {
  const a = (r._apply ?? r.apply ?? {}) as Record<string, string>;
  if (r.preselected_only) return { rule: check("Its return says it gives only to preselected organizations; get an introduction before you send a request"), closed: true };
  if (NO_UNSOLICITED.test(a.restrictions ?? "")) return { rule: check("Its return says it doesn't take unsolicited requests; get an introduction first"), closed: true };
  if (r._cycle?.s === "closed") return { rule: check("Its website says it isn't taking requests right now"), closed: true };
  if (a.materials || a.contact) return { rule: why("Its return says how to apply, so it likely reads requests"), closed: false };
  return { rule: check("Its return doesn't say whether it takes requests; check its website"), closed: false };
}

/** A latest return from years back says little about today. */
export function freshnessRule(taxYear: string | undefined, today: Date): ProspectRule {
  const y = Number(taxYear);
  if (!Number.isInteger(y) || y < 1990) return null;
  const age = today.getFullYear() - y;
  return age >= STALE_YEARS ? check(`Its latest return is from ${y}; its giving may have changed`) : null;
}

// ---------- the list ----------

export interface Prospect {
  rec: FoundationRec;
  score: number;
  /** "Likely" when it gives where you work and its past grants match your key words; otherwise "Possible". */
  label: "Likely prospect" | "Possible prospect";
  why: string[];
  check: string[];
  facts: GivingFacts;
  history: string[];
  approach: Approach;
}

export type KindFilter = (kind: string) => boolean;

/** One foundation as a prospect, or null when the data says it isn't one: an open call (shown in the match list), too
 *  few grants to read, a scholarship fund, no sign it gives in your state, a community foundation for another place,
 *  or a company program limited to places that aren't yours. */
export function prospectFor(r: FoundationRec, p: Pick<Profile, "keywords" | "budgetBand" | "has501c3" | "fiscalSponsor" | "today" | "state">,
  state: string, cities: string[], siteHref: string): Prospect | null {
  const n = r.grant_count ?? 0;
  if (hasOpenCall(r) || n < MIN_GRANTS || scholarshipFund(r)) return null;
  const kind = r.kind || "Private foundation";
  if (kind === "Community foundation" && r.state !== state) return null;
  const mine = new Set(cities.map((c) => c.trim().toLowerCase()).filter(Boolean));
  if (r._corp?.places?.length && mine.size && !r._corp.places.some((x) => mine.has(x))) return null;
  const inState = r.recipient_states?.[state] ?? 0;
  // It has to give in the state in more than a stray grant: a fifth of its grants, or three of them.
  if (inState / n < MIN_SHARE && inState < MIN_GRANTS_HERE) return null;

  const rules: ProspectRule[] = [];
  let points = 0;
  const stateRule = stateGivingRule(r, state);
  const share = inState / n;
  points += share >= 0.5 ? 30 : share >= MIN_SHARE ? 20 : 8;
  rules.push(stateRule);
  const county = countyGivingRule(r, state, cities);
  if (county && "why" in county) points += 20;
  rules.push(county);
  const { rule: focus, hits } = focusRule(r, p.keywords);
  points += Math.min(30, hits.length * 10);
  rules.push(focus);
  const size = sizeRule(r.grant_median, p.budgetBand);
  const median = r.grant_median ?? 0;
  const budget = budgetOf(p.budgetBand);
  points += !sized(median) ? 0 : median <= budget / 2 ? 15 : median <= budget ? 5 : -15;
  rules.push(size);
  const { rule: asks, closed } = requestsRule(r);
  points += closed ? -40 : asks && "why" in asks ? 10 : 0;
  rules.push(asks);
  if (p.has501c3 !== "Yes" && asks501c3(r)) {
    rules.push(check(p.fiscalSponsor ? "Asks for proof of 501(c)(3) status; apply through your fiscal sponsor" : "Asks for proof of 501(c)(3) status; apply once you have it or through a fiscal sponsor"));
    points -= p.fiscalSponsor ? 0 : 10;
  }
  if (n < THIN_GRANTS) { rules.push(check(`Based on only ${n} grants, so what it funds is hard to read`)); points -= 10; }
  rules.push(freshnessRule(r.tax_year, p.today));
  if (kind === "Private foundation" && (r.recipient_states ? Object.values(r.recipient_states).filter(Boolean).length : 0) >= NATIONAL_STATES && share < 0.2) points -= 5;

  const lines = { why: [] as string[], check: [] as string[] };
  for (const x of rules) {
    if (!x) continue;
    if ("why" in x) lines.why.push(x.why.text); else lines.check.push(x.check.text);
  }
  const placeOk = share >= 0.5 || (county !== null && "why" in county);
  const facts = givingFacts(r);
  return {
    rec: r, score: Math.max(0, Math.min(100, Math.round(points))),
    label: placeOk && hits.length && !closed ? "Likely prospect" : "Possible prospect",
    why: lines.why, check: lines.check, facts, history: givingLines(facts), approach: approach(r, siteHref),
  };
}

/** Prospects best fit first. Equal scores go to the one with more grants to your state, then the name. */
export function rankProspects(records: FoundationRec[], p: Parameters<typeof prospectFor>[1], state: string, cities: string[],
  siteOf: (r: FoundationRec) => string, kinds?: string[]): Prospect[] {
  const out: Prospect[] = [];
  for (const r of records) {
    if (kinds && !kinds.includes(r.kind || "Private foundation")) continue;
    const x = prospectFor(r, p, state, cities, siteOf(r));
    if (x) out.push(x);
  }
  const inState = (x: Prospect) => x.rec.recipient_states?.[state] ?? 0;
  return out.sort((a, b) => b.score - a.score || inState(b) - inState(a) || (a.rec._name ?? a.rec.name).localeCompare(b.rec._name ?? b.rec.name));
}
