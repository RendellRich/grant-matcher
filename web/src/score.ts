// Scoring for federal grants, foundations and Florida programs. A line-by-line port of
// grantmatch/match.py and grantmatch/rank_more.py; tests/parity.test.ts checks it against Python.
// Python rounds halves to even and formats with its own rules, so those are copied too.
import SYNONYMS from "./synonyms.json";

export const BUDGET_BANDS: Record<string, number> = {
  "Under $10k": 10_000,
  "$10k to $50k": 50_000,
  "$50k to $250k": 250_000,
  "$250k to $1M": 1_000_000,
  "Over $1M": 5_000_000,
};

/** Band names saved in profiles before the small bands were split, mapped to the band that took their place. */
const OLD_BUDGET_BANDS: Record<string, string> = { "Under $50k": "$10k to $50k" };

// An item that is not for this person is held at the top of Possible, whatever its meaning and key word points say:
// a research program, one aimed at governments or tribes, an invitation-only program, one for other
// counties, or one whose source has gone unread too long. Same as match.py.
export const POSSIBLE_TOP = 59;
// A federal grant that has none of the profile's key words, or their related words, is a Long shot whatever its
// meaning points: meaning alone filled the lists with unrelated notices. Same as match.py.
export const LONG_SHOT_TOP = 34;
// Days a source may go unread before its items are capped: the limits grantmatch/freshness.py flags old at.
const STALE_FEDERAL = 3;
const STALE_FOUNDATIONS = 45;
const STALE_HAND_KEPT = 90;
const STALE_NO_JOB = 14;
// A state's list, by its refresh job in grantmatch/states.py (a test keeps this in step); no job: STALE_NO_JOB.
const STALE_PROGRAMS: Record<string, number> = {
  CA: 3, IL: 3, IA: 3, OH: 3, WA: 3, FL: 10, MI: 10, NJ: 10, NC: 10, TX: 10, WV: 10, WI: 10,
};
const programStaleDays = (state: string | undefined) => STALE_PROGRAMS[state ?? ""] ?? STALE_NO_JOB;

/** "Not updated since Nov 20, 2026" when the source was read more than `limit` days before today; null when it is
 * fresh or carries no readable date. Same as not_updated in match.py. */
export function notUpdated(stamp: string | undefined, today: Date, limit: number): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(stamp ?? "");
  if (!m) return null;
  const read = new Date(+m[1], +m[2] - 1, +m[3]);
  return (utcDay(today) - utcDay(read)) / DAY > limit ? `Not updated since ${fmtDate(read)}` : null;
}

/** The band a saved name means today, so profiles saved before a rename still load. */
export function currentBand(name: string): string {
  return OLD_BUDGET_BANDS[name] ?? name;
}

export const CATEGORY_NAMES: Record<string, string> = {
  AG: "Agriculture", AR: "Arts", BC: "Business and commerce", CD: "Community development",
  CP: "Consumer protection", DPR: "Disaster prevention and relief", ED: "Education",
  ELT: "Employment, labor and training", EN: "Energy", ENV: "Environment",
  FN: "Food and nutrition", HL: "Health", HO: "Housing", HU: "Humanities",
  ISS: "Income security and social services", IS: "Information and statistics",
  LJL: "Law, justice and legal services", NR: "Natural resources", O: "Other",
  RD: "Regional development", RT: "Recreation and tourism",
  ST: "Science, technology and research", T: "Transportation",
};

export const STATE_NAMES: Record<string, string> = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado", CT: "Connecticut",
  DC: "District of Columbia", DE: "Delaware", FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois",
  IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland",
  MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana",
  NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NY: "New York",
  NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania",
  PR: "Puerto Rico", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas",
  UT: "Utah", VT: "Vermont", VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming",
};

// A title that names one state or territory is usually for groups there ("Centers for Independent Living - Guam").
// Washington alone is too often a person or the capital, so only "Washington State" counts. Same as match.py.
const PLACE_NAMES = [...new Set([...Object.entries(STATE_NAMES).filter(([k]) => k !== "WA").map(([, v]) => v), "Washington State",
  "Guam", "American Samoa", "Virgin Islands", "Northern Mariana Islands", "Palau", "Micronesia", "Marshall Islands"])]
  .sort((a, b) => b.length - a.length || (a < b ? -1 : a > b ? 1 : 0));
const PLACE = new RegExp(`\\b(${PLACE_NAMES.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\\b`, "g");
export const PLACE_PENALTY = 25;

/** States or territories a title names, when none of them is the profile's own state. */
export function otherPlaces(title: string, state: string | undefined): string[] {
  if (!state) return [];
  const found = [...new Set([...title.matchAll(PLACE)].map((m) => m[1]))];
  const home = new Set(state === "WA" ? [STATE_NAMES[state], "Washington State"] : [STATE_NAMES[state] ?? ""]);
  return !found.length || found.some((f) => home.has(f)) ? [] : found;
}

// Place names in a mission pull the meaning model toward unrelated programs (Manatee Management & Care), so the
// text it reads swaps them for "the county". Location is scored elsewhere. Same as query_text in match.py.
const LEAD = String.raw`(?!(?:In|We|Our|Serving|Across|Throughout|For|Of|At|To|From|With|Within|The|And)\b)`;
const NAME = LEAD + String.raw`[A-Z][\w.'-]*(?:\s+` + LEAD + String.raw`[A-Z][\w.'-]*)*`;
const COUNTY_PHRASE = new RegExp(NAME + String.raw`(?:\s*,\s*(?:and\s+|&\s+)?` + NAME + String.raw`|\s+(?:and|&)\s+` + NAME + ")*" +
  String.raw`\s+(?:County|Counties|county|counties|Parish|Parishes|parish|parishes)\b`, "g");

/** The text the meaning model reads: the mission and key words, with county and typed city names taken out. */
export function queryText(mission: string, keywords: string, cities = ""): string {
  let text = mission.replace(COUNTY_PHRASE, "the county");
  const names = cities.split(",").map((c) => c.trim()).filter((c) => c.length >= 3).sort((a, b) => b.length - a.length);
  for (const c of names) text = text.replace(new RegExp(String.raw`\b` + c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + String.raw`\b`, "gi"), "");
  return text.replace(/\s+/g, " ").trim() + " " + keywords;
}

const RESEARCH_NUMBER = /^(RFA|PAR|PA|NOT)-/i;
const TARGETED: [RegExp, string, number][] = [
  [/\b(tribal|tribes|native american|indian health|alaska native)\b/i,
    "Appears limited to tribal organizations or tribal communities", 25],
  [/\b(state awards|state agencies|state arts agencies|states and territories|state and local governments)\b/i,
    "Appears aimed at state agencies", 20],
  [/\b(embassy|consulate|public diplomacy|mission \w+ public affairs)\b/i,
    "Run by a U.S. embassy for programs abroad", 25],
  [/\bindemnity\b/i, "Insurance for museum exhibitions, not a cash grant", 35],
];
const RESEARCH_TITLE = /\b(research|investigators?|scientists?|fellowships?|clinical trials?)\b/i;
export const SEMANTIC_SPREAD = 0.14;

export const NO_UNSOLICITED = new RegExp(
  "(no|not accept\\w*|does not (accept|consider)|do not (accept|consider)) unsolicited|unsolicited (requests|applications|proposals) (are )?not"
  + "|by invitation only|invitation only|only to pre-?selected|preselected", "i");
export const SCHOLARSHIP = /\bscholarships?\b|\btuition\b|\bstudent aid\b/i;
const SCHOLARSHIP_G = /\bscholarships?\b|\btuition\b|\bstudent aid\b/gi;
// A foundation's own words, in its how-to-apply section, asking for 501(c)(3) status or the IRS letter that proves it.
const ASKS_501C3 = /501\s*\(?\s*c\s*\)?\s*\(?\s*3|tax[- ]exempt|determination letter|public charit|509\s*\(?\s*a/i;
const ASKS_501C3_PENALTY = { Pending: 10, No: 20 } as const;
const ASKS_501C3_CAUTION = {
  Pending: "Asks for proof of 501(c)(3) status; apply once your IRS letter arrives, or through a fiscal sponsor",
  No: "Asks for proof of 501(c)(3) status; you would need a fiscal sponsor",
} as const;

/** Whether a foundation's how-to-apply text asks for 501(c)(3) status. Also drives the filter. */
export function asks501c3(r: { apply?: unknown }): boolean {
  const apply = r.apply && typeof r.apply === "object" ? (r.apply as Record<string, unknown>) : {};
  return ASKS_501C3.test(Object.values(apply).filter((v): v is string => typeof v === "string").join(" "));
}

export const SCHOLARSHIP_SHARE = 0.6; // share of a foundation's listed grants that are scholarships before it counts as a scholarship fund
const SCHOLARSHIP_PENALTY = 40; // enough to take a scholarship fund out of the strong tier
const COMPETITIVE = /\b(competitive|request for (applications|proposals)|rfa|rfp|solicitation|notice of funding|scored|review panel)\b/i;
const STUDENT_GRANT = /\bstudent (assistance|aid) grant|tuition/i;

export type Tier = "Strong" | "Possible" | "Long shot";

export interface Profile {
  mission: string;
  keywords: string[];
  has501c3: "Yes" | "Pending" | "No";
  budgetBand: string;
  canCostShare: boolean;
  categories: string[];
  includeForecasted: boolean;
  minDaysLeft: number;
  today: Date; // a local calendar date; only the year, month and day are used
  fiscalSponsor?: boolean; // can apply through a fiscal sponsor while 501(c)(3) status is pending or absent
  delivery?: "in_person" | "online_state" | "online_national";
  yearFounded?: number | null;
  minorKeywords?: string[]; // words from the ages and populations choices, counted at half weight
  state?: string; // two-letter code; a grant whose title names only other states or territories loses points
  counties?: string[]; // the counties the profile works in (lanes.ts myCounties); a program for one of them earns points
  registrations?: string[]; // "sam", "grantsgov", "audit": what the "Can we apply?" checks read, never scored
}

const MINOR_WEIGHT = 0.5;

// match.py and rank_more.py: the fiscal sponsor, young organization and national giver rules.
const SPONSOR_PENALTY = 10;
const YOUNG_YEARS = 3;
const YOUNG_AWARD = 100_000;
const YOUNG_CAUTION = "A large federal award for a new organization; most go to groups with a few years of results";
const ASKS_501C3_SPONSOR = "Asks for proof of 501(c)(3) status; apply through your fiscal sponsor";
const NATIONAL_STATES = 5;
const REGIONAL_PENALTY = 25;

export interface Scored<T> {
  rec: T;
  score: number;
  tier: Tier;
  reasons: string[];
  cautions: string[];
  matched: string[];
}

// ---------- Python behaviour ----------

/** Python's round(): halves go to the even neighbour. */
export function pyRound(x: number): number {
  const f = Math.floor(x);
  const diff = x - f;
  if (diff > 0.5) return f + 1;
  if (diff < 0.5) return f;
  return f % 2 === 0 ? f : f + 1;
}

/** Python's f"{x:.{d}f}": exact ties (only possible for values a double holds exactly) go to even. */
function pyFixed(x: number, d: number): string {
  // toFixed already rounds the exact binary value; it differs from Python only on an exact tie, where
  // it rounds up and Python rounds to even. Test for a tie exactly: x = m * 2^e, so x * 10^d is a tie
  // when m * 10^d leaves exactly half of 2^-e as remainder.
  if (Number.isInteger(x)) return x.toFixed(d); // a whole number is never a tie
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, Math.abs(x));
  const bits = view.getBigUint64(0);
  const exp = Number((bits >> 52n) & 0x7ffn);
  const frac = bits & ((1n << 52n) - 1n);
  if (exp === 0 || exp === 0x7ff) return x.toFixed(d);
  const m = frac | (1n << 52n);
  const e = exp - 1075; // x = m * 2^e
  if (e < 0 && -e < 120) {
    const scale = 1n << BigInt(-e);
    if ((m * 10n ** BigInt(d)) % scale === scale >> 1n) {
      const down = (m * 10n ** BigInt(d)) / scale; // the even neighbour wins
      const n = down % 2n === 0n ? down : down + 1n;
      const s = n.toString().padStart(d + 1, "0");
      const out = d ? s.slice(0, -d) + "." + s.slice(-d) : s;
      return (x < 0 ? "-" : "") + out;
    }
  }
  return x.toFixed(d);
}

export function grouped(n: number): string {
  // f"{n:,.0f}"
  const [i] = pyFixed(n, 0).split(".");
  const neg = i.startsWith("-");
  const digits = neg ? i.slice(1) : i;
  return (neg ? "-" : "") + digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

const WORD = /[\p{L}\p{N}\p{M}_]/u;

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); // a "u" regex rejects needless escapes such as \-
}

const hitCache = new Map<string, RegExp | null>();

/** The word as the matcher looks for it: lower case, a plural s taken off a long word (grantmatch/synonyms.py stem). */
export function stemOf(word: string): string {
  const k = word.trim().toLowerCase();
  return k.endsWith("s") && k.length > 4 ? k.slice(0, -1) : k;
}

/** re.search(r"\b" + re.escape(stem), text) with Python's Unicode word boundary. */
function stemPattern(kw: string): RegExp | null {
  let re = hitCache.get(kw);
  if (re !== undefined) return re;
  const k = kw.trim().toLowerCase();
  if (!k) re = null;
  else {
    const stem = stemOf(k);
    // \b before the stem: a word start if the stem starts with a word character, else right after one.
    const guard = WORD.test(stem[0]) ? "(?<![\\p{L}\\p{N}\\p{M}_])" : "(?<=[\\p{L}\\p{N}\\p{M}_])";
    re = new RegExp(guard + escapeRe(stem), "u");
  }
  hitCache.set(kw, re);
  return re;
}

export function keywordHits(keywords: string[], text: string): string[] {
  const lower = text.toLowerCase();
  const hits: string[] = [];
  for (const kw of keywords) {
    const re = stemPattern(kw);
    if (re && re.test(lower)) hits.push(kw.trim());
  }
  return hits;
}

/** keywordHits for many lower-case texts, one key word list: for each key word, whether the text has it. One scan of
 *  the text finds every place a stem starts (with the same \b guard), and each stem is then checked there, so a short
 *  stem inside a longer one ("math" in "mathematics", "school" in "after-school") still counts. */
export function keywordScan(keywords: string[]): (lower: string) => boolean[] {
  const stems = keywords.map((kw) => (kw.trim() ? stemOf(kw) : ""));
  const unique = [...new Set(stems.filter(Boolean))];
  const scans = [true, false].flatMap((wordStart) => {
    const group = unique.filter((s) => WORD.test(s[0]) === wordStart);
    const guard = wordStart ? "(?<![\\p{L}\\p{N}\\p{M}_])" : "(?<=[\\p{L}\\p{N}\\p{M}_])";
    const byFirst = new Map<string, string[]>(); // the stems to check where the scan stops, by the letter it stopped on
    for (const s of group) byFirst.set(s[0], [...(byFirst.get(s[0]) ?? []), s]);
    return group.length ? [{ byFirst, re: new RegExp(`(?=${group.map(escapeRe).join("|")})${guard}`, "gu") }] : [];
  });
  return (lower) => {
    const found = new Set<string>();
    for (const { byFirst, re } of scans) {
      for (const m of lower.matchAll(re)) for (const s of byFirst.get(lower[m.index])!) if (lower.startsWith(s, m.index)) found.add(s);
    }
    return stems.map((s) => found.has(s));
  };
}

/** The exact hits as keywordHits gives them, from keywordScan's flags. */
const hitWords = (keywords: string[], flags: boolean[]) => keywords.filter((_, j) => flags[j]).map((kw) => kw.trim());

// ---------- synonyms (grantmatch/synonyms.py) ----------

/** A related group counts this much of an exact hit on its best key word, so synonyms help but never swamp a match. */
export const SYNONYM_WEIGHT = 0.5;

interface SynonymTable { index: Map<string, number>; groups: string[][] }
let synonymTable: SynonymTable | null = null;

function table(): SynonymTable {
  if (synonymTable) return synonymTable;
  const groups = SYNONYMS.groups.map((g) => g.terms.map((t) => t.trim().toLowerCase()).filter(Boolean));
  const index = new Map<string, number>();
  groups.forEach((terms, n) => { for (const t of terms) if (!index.has(stemOf(t))) index.set(stemOf(t), n); });
  return (synonymTable = { index, groups });
}

/** The number of the group a key word belongs to, or undefined. */
export function groupOf(keyword: string): number | undefined {
  return table().index.get(stemOf(keyword));
}

/** The other words in the key word's group, or none. */
export function synonymsOf(keyword: string): string[] {
  const n = groupOf(keyword);
  return n === undefined ? [] : table().groups[n].filter((t) => stemOf(t) !== stemOf(keyword));
}

const groupCache = new Map<number, RegExp>();
/** Any word of a group as a whole word with an optional plural s, so a short term never matches inside a longer word. */
function groupPattern(g: number): RegExp {
  let re = groupCache.get(g);
  if (!re) {
    const terms = table().groups[g].map((t) => escapeRe(stemOf(t))).join("|");
    re = new RegExp(`(?<![\\p{L}\\p{N}\\p{M}_])(?:${terms})s?(?![\\p{L}\\p{N}\\p{M}_])`, "u");
    groupCache.set(g, re);
  }
  return re;
}

/** The key words the text has (exact), and the groups of key words it lacks but speaks of in a synonym's words
 *  (related). A group counts once, and not at all when one of its key words is already an exact hit.
 *  match.py _keyword_matches. */
export function keywordMatches(keywords: string[], text: string): { exact: string[]; related: string[][] } {
  return matchesFrom(keywords, keywordHits(keywords, text), text.toLowerCase());
}

/** keywordMatches from the exact hits already found and the lower-case text. */
function matchesFrom(keywords: string[], exact: string[], lower: string): { exact: string[]; related: string[][] } {
  const exactGroups = new Set(exact.map(groupOf));
  const byGroup = new Map<number, string[]>();
  for (const kw of keywords) {
    const k = kw.trim();
    if (!k || exact.includes(k)) continue;
    const g = groupOf(k);
    if (g === undefined || exactGroups.has(g)) continue;
    byGroup.set(g, [...(byGroup.get(g) ?? []), k]);
  }
  const related = [...byGroup].filter(([g]) => groupPattern(g).test(lower)).map(([, kws]) => kws);
  return { exact, related };
}

/** The key words of the related groups, in order, for the reason line. */
export const relatedNames = (related: string[][]): string[] => related.flat();

function missing(n: unknown): boolean {
  return n === null || n === undefined || (typeof n === "number" && Number.isNaN(n));
}

export function money(n: number | null | undefined): string {
  if (missing(n) || !n) return "not listed";
  const v = n as number;
  if (v >= 1_000_000) return `$${pyFixed(v / 1_000_000, 1)}M`.replace(".0M", "M");
  if (v >= 1_000) return `$${pyFixed(v / 1_000, 0)}k`;
  return `$${grouped(v)}`;
}

function awardRange(floor: number | null, ceiling: number | null): string {
  const hasCeiling = !missing(ceiling) && (ceiling as number) > 0;
  if (floor && hasCeiling && Math.abs(floor - (ceiling as number)) < 1) return money(ceiling);
  if (floor && hasCeiling) return `${money(floor)} to ${money(ceiling)}`;
  if (hasCeiling) return `up to ${money(ceiling)}`;
  if (floor) return `from ${money(floor)}`;
  return "amount not listed";
}

/** Each key word's weight from how many records have it (`hits`: keywordScan's flags, one row per record). */
function keywordWeights(keywords: string[], hits: boolean[][], minor: string[] = []): [Map<string, number>, number] {
  const weights = new Map<string, number>();
  for (const [j, kw] of keywords.entries()) {
    const share = hits.length ? hits.filter((h) => h[j]).length / hits.length : 0;
    const w = 1.0 - Math.min(0.85, share * 8); // a word in 10%+ of records keeps only 15% weight
    weights.set(kw, minor.includes(kw) ? w * MINOR_WEIGHT : w);
  }
  const best3 = [...weights.values()].sort((a, b) => b - a).slice(0, 3).reduce((a, b) => a + b, 0) || 1.0;
  return [weights, best3];
}

function coverageOf(matched: string[], related: string[][], weights: Map<string, number>, best3: number): number {
  const w = (m: string) => weights.get(m) ?? 0.15;
  const got = matched.reduce((t, m) => t + w(m), 0) + SYNONYM_WEIGHT * related.reduce((t, g) => t + Math.max(...g.map(w)), 0);
  return Math.min(1.0, got / best3);
}

function tierOf(shown: number): Tier {
  return shown >= 60 ? "Strong" : shown >= 35 ? "Possible" : "Long shot";
}

const clip01 = (x: number) => Math.min(1, Math.max(0, x));

/** Embedding similarity above the source's median, scaled to 0..1 (rank_more._scale). */
function scaler(semantic: Map<string, number> | null, yardstick?: Map<string, number> | null): (id: string) => number {
  if (!semantic || semantic.size === 0) return () => 0.5;
  const base = median([...(yardstick && yardstick.size ? yardstick : semantic).values()]);
  return (id) => clip01(((semantic.get(id) ?? base) - base) / SEMANTIC_SPREAD);
}

// ---------- federal ----------

/** Stamped by grantmatch/export_web.py: when the record's source was read, and what the weekly freshness check found for
 *  its link. The cards show both; the read date also caps a stale record at Possible (notUpdated), the link never scores. */
export interface Stamps {
  _checked?: string; // yyyy-mm-dd, or the data file's full fetched_at
  _link?: string; // "ok" or "dead"
  _link_at?: string; // yyyy-mm-dd, when the link was last checked
  _old_after?: number; // days after which the source counts as old (docs/freshness.md); the email guard reads it
  /** The export's cluster key (grantmatch/dedup.py): the same grant has the same key wherever it is listed. The meter keys on it. */
  cluster?: string;
  /** The other records the export folded into this one: a fixed label ("Grants.gov forecast") and the removed record's key. */
  _also?: { s: string; k: string }[];
}

export interface FederalRec extends Stamps {
  id: string; number: string; title: string; agency_code: string; agency: string; status: string;
  close_date: string | null; award_ceiling: number | null; award_floor: number | null;
  cost_sharing: boolean; applicant_types: string[]; categories: string[]; category_labels: string[];
  cost_sharing_unstated?: boolean; // set only when Grants.gov's record left cost sharing out; display only
  description: string; eligibility_text: string; url: string; _title?: string;
}

export interface FederalExtra {
  close: Date | null; days_left: number | null; award_range: string; size_ref: number | null;
}

const DAY = 86_400_000;
const utcDay = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());

/** load_frame: close dates, with far-future placeholders ("2099-01-01") read as no date. */
export function closeDate(raw: string | null, now: Date): Date | null {
  if (!raw) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  const limit = new Date(now.getFullYear() + 4, now.getMonth(), now.getDate(), now.getHours(), now.getMinutes());
  return d < limit ? d : null;
}

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const fmtDate = (d: Date) => `${MONTHS[d.getMonth()]} ${String(d.getDate()).padStart(2, "0")}, ${d.getFullYear()}`;

export function scoreFederal(records: FederalRec[], p: Profile, semantic: Map<string, number> | null,
                             now: Date = new Date()): Scored<FederalRec & FederalExtra>[] {
  const today = utcDay(p.today);
  let work = records.map((r) => ({ ...r, close: closeDate(r.close_date, now) } as FederalRec & FederalExtra));
  if (!p.includeForecasted) work = work.filter((r) => r.status === "posted");
  if (p.categories.length) work = work.filter((r) => r.categories.some((c) => p.categories.includes(c)));
  for (const r of work) r.days_left = r.close ? Math.round((utcDay(r.close) - today) / DAY) : null;
  work = work.filter((r) => r.days_left === null || r.days_left >= p.minDaysLeft);
  if (!work.length) return [];

  let sims: number[];
  if (semantic && semantic.size) {
    const baseline = median([...semantic.values()]);
    sims = work.map((r) => clip01(((semantic.get(r.id) ?? baseline) - baseline) / SEMANTIC_SPREAD));
  } else {
    sims = work.map(() => 0.5); // the model could not load: key words carry the ranking
  }

  const texts = work.map((r) => (r.title + " " + r.description).toLowerCase());
  const hits = texts.map(keywordScan(p.keywords));
  const [weights, best3] = keywordWeights(p.keywords, hits, p.minorKeywords);
  const budget = BUDGET_BANDS[currentBand(p.budgetBand)] ?? 250_000;
  const allUndated = work.every((r) => r.days_left === null);
  const out: Scored<FederalRec & FederalExtra>[] = [];

  work.forEach((r, idx) => {
    const { exact: matched, related } = matchesFrom(p.keywords, hitWords(p.keywords, hits[idx]), texts[idx]);
    let points = 100 * (0.70 * sims[idx] + 0.30 * coverageOf(matched, related, weights, best3));
    const reasons: string[] = [];
    const cautions: string[] = [];
    let capped = false;
    if (matched.length) reasons.push("Mentions " + matched.slice(0, 5).join(", "));
    if (related.length) reasons.push("Uses related words for " + relatedNames(related).slice(0, 3).join(", "));
    const cats = r.categories.map((c) => CATEGORY_NAMES[c] ?? c);
    if (p.categories.length && r.categories.some((c) => p.categories.includes(c))) {
      reasons.push("In your categories: " + cats.join(", "));
    }

    const types = new Set(r.applicant_types);
    if (p.has501c3 === "Yes") {
      if (types.has("12") || types.has("99")) reasons.push("Open to 501(c)(3) nonprofits");
      else { points -= 5; cautions.push('Eligibility is "other"; read the eligibility notes'); }
    } else if (types.has("13") || types.has("99")) {
      reasons.push("Open to nonprofits without 501(c)(3) status");
    } else if (types.has("12") && !["13", "25", "99"].some((t) => types.has(t))) {
      if (p.fiscalSponsor) {
        points -= SPONSOR_PENALTY;
        cautions.push("Requires 501(c)(3) status; apply through your fiscal sponsor");
      } else {
        points -= 40;
        cautions.push(p.has501c3 === "Pending"
          ? "Requires 501(c)(3) status; apply once your IRS letter arrives, or through a fiscal sponsor"
          : "Requires 501(c)(3) status; you would need a fiscal sponsor");
      }
    } else {
      points -= 5; cautions.push('Eligibility is "other"; read the eligibility notes');
    }

    if (r.cost_sharing && !p.canCostShare) {
      points -= 20; cautions.push("Requires cost sharing or matching funds");
    }

    const floor = r.award_floor && r.award_floor > 1_000 ? r.award_floor : null;
    const ceiling = missing(r.award_ceiling) ? null : r.award_ceiling;
    const sizeRef = floor || ceiling;
    if (floor && floor > 3 * budget) {
      points -= 15;
      cautions.push(`Smallest award (${money(floor)}) is large for your budget; funders usually want a track record at that size`);
    } else if (ceiling && ceiling > 10 * budget && !floor) {
      points -= 5;
      cautions.push(`Awards go up to ${money(ceiling)}; ask for an amount that fits your budget`);
    }

    const biggest = Math.max(floor ?? 0, ceiling && ceiling > 0 ? ceiling : 0);
    if (p.yearFounded && p.today.getFullYear() - p.yearFounded < YOUNG_YEARS && biggest >= YOUNG_AWARD) {
      points -= 5; cautions.push(YOUNG_CAUTION);
    }

    const nih = RESEARCH_NUMBER.test(r.number || "") && String(r.agency_code).startsWith("HHS-NIH");
    if (nih || RESEARCH_TITLE.test(r.title) || String(r.agency_code) === "NSF") {
      points -= 35; capped = true; cautions.push("Research grant; usually needs a research team and institution");
    } else if (r.categories.includes("ST") && r.categories.length === 1) {
      points -= 8; cautions.push("Research and development funding");
    }

    for (const [pattern, note, penalty] of TARGETED) {
      if (pattern.test(r.title)) { points -= penalty; capped = true; cautions.push(note); break; }
    }
    const places = otherPlaces(r.title, p.state);
    if (places.length) { points -= PLACE_PENALTY; cautions.push("Appears limited to " + places.join(" and ")); }

    if (r.status === "forecasted") {
      const due = r.close ? `estimated due ${fmtDate(r.close)}` : "dates not set yet";
      reasons.push(`Forecast, not open yet (${due}); time to prepare`);
    } else if (r.days_left !== null && r.days_left < 30) {
      cautions.push(`Closes in ${r.days_left} days`);
    } else if (r.days_left === null && allUndated) {
      // match.py checks `is None`, but pandas stores a missing day count as NaN once any grant has one,
      // so this caution only appears when no grant in the list has a date. Kept as is to match the app.
      cautions.push("No close date listed; check the notice");
    }

    const old = notUpdated(r._checked, p.today, STALE_FEDERAL);
    if (old) { capped = true; cautions.push(old); }

    const noWords = p.keywords.length > 0 && !matched.length && !related.length;
    const final = Math.min(Math.max(0, Math.min(100, points)), capped ? POSSIBLE_TOP : 100, noWords ? LONG_SHOT_TOP : 100);
    const shown = pyRound(final);
    out.push({
      rec: { ...r, award_range: awardRange(floor, ceiling), size_ref: sizeRef ?? null },
      score: shown, tier: tierOf(shown), reasons, cautions, matched,
    });
  });
  // score high to low, then the soonest deadline; no deadline last
  return out.sort((a, b) => b.score - a.score
    || (a.rec.days_left ?? Infinity) - (b.rec.days_left ?? Infinity));
}

// ---------- foundations ----------

export interface SampleGrant {
  to: string; city: string; state: string; purpose: string; amount: number | null;
  _to?: string; _city?: string; _city_title?: string; _purpose?: string;
  /** 1 when the export vouches that the recipient is an organization (grantmatch/peerorgs.py); without it nothing about the row is shown. */
  o?: number;
  /** 1 when the export took out a name that reads as a person's (export_web.py scrub_grant). */
  p?: number;
}

export interface FoundationRec extends Stamps {
  ein: string; name: string; city: string; state: string; tax_year: string; kind?: string;
  website?: string | null; preselected_only: boolean; apply?: Record<string, string> | null;
  grant_count: number | null; grant_median: number | null; grants_total: number | null;
  grant_min?: number | null; grant_max?: number | null;
  recipient_states: Record<string, number>; top_purposes: string[]; top_recipients?: string[];
  sample_grants: SampleGrant[]; url: string;
  _name?: string; _city?: string; _city_title?: string; _mission?: string; _site?: string;
  _apply?: Record<string, string>;
  /** What its website said at the last weekly check (grantmatch.cycles). Shown on the card; "closed" also costs points. */
  _cycle?: WebsiteCycle;
  /** A company foundation and its local program (grantmatch/corporate.py); scored only through its places. */
  _corp?: CompanyGiving;
  /** Its giving over several years (grantmatch/history.py). Shown on the card; only `pl` is scored (the regional rule). */
  hist?: GivingHistory;
}

export interface GivingHistory {
  y: number[]; // tax years with grants, oldest first
  n: number[]; // grants in each of those years
  steady?: boolean; // grants in each of the last four years
  new?: number | null; // share of the latest year's grantees it hadn't funded before
  pl?: Record<string, number>; // places in this state (lowercase), with the first year it funded there
}

export interface CompanyGiving {
  company: string;
  places?: string[]; // lowercase counties and their cities, when the company's page limits grants to them
  area?: string; // how the card names those places
  program?: { name: string; who: string; amount: string; when: string; how: string; focus?: string; url: string; checked: string; link?: string };
}

export interface WebsiteCycle {
  s: "open" | "deadline" | "closed" | "apply"; // applications open, a deadline ahead, not taking requests, an apply link
  d?: string; // yyyy-mm-dd, the next deadline it gave
  q?: string; // the words found
  u?: string; // the page they were on
  at: string; // yyyy-mm-dd, when it was checked
}

export type FoundationOut = FoundationRec & { in_state: number };

const pyTitle = (s: string) => s.toLowerCase().replace(/(^|[^\p{L}])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());

const purposeCache = new WeakMap<FoundationRec, string>();
/** A foundation's purposes, grant purposes and recipients, lower case: kept per record, since every ranking reads it. */
function purposeOf(r: FoundationRec): string {
  let t = purposeCache.get(r);
  if (t === undefined) {
    const recipients = Array.isArray(r.top_recipients) ? r.top_recipients : [];
    t = (r.top_purposes.join(" ") + " " + r.sample_grants.map((g) => g.purpose).join(" ") + " " + recipients.join(" ")).toLowerCase();
    purposeCache.set(r, t);
  }
  return t;
}

export function scoreFoundations(records: FoundationRec[], p: Profile, state: string, cities: string[],
                                 semantic: Map<string, number> | null, showPreselected = false): Scored<FoundationOut>[] {
  if (!records.length) return [];
  const recs = records.map((r) => ({
    ...r, kind: r.kind || "Private foundation", top_recipients: Array.isArray(r.top_recipients) ? r.top_recipients : [],
  }));
  const purposeText = records.map(purposeOf);
  const hits = purposeText.map(keywordScan(p.keywords));
  const [weights, best3] = keywordWeights(p.keywords, hits, p.minorKeywords);
  const fit = scaler(semantic);
  const budget = BUDGET_BANDS[currentBand(p.budgetBand)] ?? 250_000;
  const citySet = new Set(cities.map((c) => c.trim().toLowerCase()).filter(Boolean));
  const out: Scored<FoundationOut>[] = [];

  recs.forEach((r, i) => {
    const apply = r.apply && typeof r.apply === "object" ? r.apply : {};
    const restrictions = apply.restrictions ?? "";
    const reasons: string[] = [];
    const cautions: string[] = [];
    let capped = false;
    const { exact: matched, related } = matchesFrom(p.keywords, hitWords(p.keywords, hits[i]), purposeText[i]);
    let points = 60 * fit(r.ein) + 15 * coverageOf(matched, related, weights, best3);
    if (matched.length) reasons.push("Past grants mention " + matched.slice(0, 5).join(", "));
    if (related.length) reasons.push("Past grants use related words for " + relatedNames(related).slice(0, 3).join(", "));

    const n = r.grant_count || 0;
    const inState = r.recipient_states?.[state] ?? 0;
    const share = n ? inState / n : 0;
    // A group serving people online across the country can reach a funder that gives in many states.
    const reach = Object.values(r.recipient_states ?? {}).filter(Boolean).length;
    const national = p.delivery === "online_national" && reach >= NATIONAL_STATES;
    const wentTo = n === 1 ? `Its only grant went to a ${state} organization` : `${inState} of its ${n} grants went to ${state} organizations`;
    if (share >= 0.5) { points += 20; reasons.push(wentTo); }
    else if (share >= 0.2) { points += 12; reasons.push(wentTo); }
    else if (inState) {
      points -= national ? 0 : share < 0.1 && r.state !== state ? 15 : 5;
      cautions.push(`Only ${inState} of its ${n} grants went to ${state}`);
    } else if (r.state === state) points += 6;
    else if (national) { points -= 5; cautions.push(`No grants to ${state} in its latest return, but it gives in ${reach} states`); }
    else { points -= 20; cautions.push(`No grants to ${state} in its latest return`); }

    const isPublic = r.kind !== "Private foundation";
    if (r.kind === "Community foundation" && r.state !== state) {
      points -= 25;
      cautions.push(`Serves a community outside ${state}; its grants here are usually from donors' own funds`);
    }
    const cityLower = String(r.city).toLowerCase();
    if (citySet.has(cityLower) && r.state === state) {
      points += 5;
      reasons.push(`Based in ${r._city_title ?? pyTitle(String(r.city))}, one of your cities`);
    }
    if (n < 3) {
      points -= 20;
      cautions.push(`Made only ${n} grant${n !== 1 ? "s" : ""} last year, so its interests are hard to read`);
    }
    const local = r.sample_grants.filter((g) => citySet.has(g.city.toLowerCase()) && g.state === state);
    if (local.length) {
      points += local.length >= 3 ? 10 : 5;
      const names = [...new Set(local.map((g) => g._city_title ?? pyTitle(g.city)))].sort();
      reasons.push(`Funded ${local.length} group${local.length > 1 ? "s" : ""} in ${names.join(", ")}`);
    }
    const servesYou = r.state === state && (citySet.has(cityLower) || local.length >= 3);
    if (r.kind === "Community foundation" && servesYou) {
      points += 15;
      reasons.unshift("A community foundation serving your area; these often run grant cycles for local nonprofits");
    }
    // A community foundation or United Way in your state that, by its base, its past grants and the places it has
    // funded (hist.pl), gives in another part of it. Only when the page recognized the profile's places (its counties
    // are known), so a misspelled or unknown town name never triggers it. Same as rank_more.py.
    const regional = r.kind === "Community foundation" || r.kind === "United Way or federated fund";
    if (regional && r.state === state && citySet.size && p.counties?.length && !citySet.has(cityLower) && !local.length
        && !Object.keys(r.hist?.pl ?? {}).some((x) => citySet.has(x))) {
      points -= REGIONAL_PENALTY; capped = true;
      cautions.push(`Gives in another part of ${STATE_NAMES[state] ?? state}`);
    }

    const med = r.grant_median;
    if (missing(med)) reasons.push(`Typical grant ${money(null)}`); // pandas reads a missing median as NaN, which is truthy
    else if (med && med > budget) { points -= 10; cautions.push(`Typical grant (${money(med)}) is large next to your budget`); }
    else if (med && med < 1000) cautions.push(`Mostly small gifts (typical ${money(med)})`);
    else if (med) reasons.push(`Typical grant ${money(med)}`);

    if (isPublic && typeof r.website === "string" && r.website) reasons.push("Check its website for open grant cycles");
    if (r.preselected_only) {
      if (!showPreselected) return;
      points -= 25; capped = true;
      cautions.push("Says it only funds preselected organizations; an introduction letter may still be read");
    }
    if (NO_UNSOLICITED.test(restrictions)) {
      points -= 30; capped = true; cautions.push("Says it does not accept unsolicited requests");
    }
    // Its website said it isn't taking new requests. The weekly check can be out of date, so the funder is held at
    // Possible, never hidden; the card already quotes the website, so no caution is added. Same as rank_more.py.
    if (r._cycle?.s === "closed") { points -= 30; capped = true; }
    if (Object.keys(apply).length && (apply.materials || apply.contact || apply.listed)) reasons.push("Publishes how to apply");
    if (p.has501c3 !== "Yes" && asks501c3(r)) {
      if (p.fiscalSponsor) cautions.push(ASKS_501C3_SPONSOR);
      else { points -= ASKS_501C3_PENALTY[p.has501c3]; cautions.push(ASKS_501C3_CAUTION[p.has501c3]); }
    }
    // Scholarship funds pay students (or a college on a student's behalf), so a nonprofit cannot apply.
    // Judge by what its grants were for: most of the listed grants, or a purpose list made of scholarships.
    const samples = r.sample_grants;
    const scholar = samples.filter((g) => SCHOLARSHIP.test(g.purpose)).length;
    const purposes = r.top_purposes.slice(0, 10).join(" ");
    if ((samples.length && scholar / samples.length >= SCHOLARSHIP_SHARE) || (purposes.match(SCHOLARSHIP_G)?.length ?? 0) >= 3) {
      points -= SCHOLARSHIP_PENALTY; cautions.push("Mostly scholarships paid to students, not grants to organizations");
    }

    // A company whose own page limits its grants to named counties (grantmatch/corporate.py)
    if (r._corp?.places?.length) {
      const [pts, more, warn] = placeChecks(r._corp.places, r._corp.area || "its counties", citySet);
      points += pts; reasons.push(...more); cautions.push(...warn);
      capped = capped || outside(r._corp.places, citySet);
    }
    const old = notUpdated(r._checked, p.today, STALE_FOUNDATIONS);
    if (old) { capped = true; cautions.push(old); }

    if (n < 3) points = Math.min(points, 55); // too little history to call it a strong match
    const shown = pyRound(Math.min(Math.max(0, Math.min(100, points)), capped ? POSSIBLE_TOP : 100));
    out.push({ rec: { ...r, in_state: inState }, score: shown, tier: tierOf(shown), reasons, cautions, matched });
  });
  // Equal scores are common once the meaning points top out, so the closer meaning comes first among them.
  const sim = (ein: string) => semantic?.get(ein) ?? 0;
  return out.sort((a, b) => b.score - a.score || sim(b.rec.ein) - sim(a.rec.ein) || (b.rec.grant_count ?? 0) - (a.rec.grant_count ?? 0));
}

// ---------- Florida programs ----------

export interface FloridaRec extends Stamps {
  id: string; csfa: string; title: string; agency: string; objectives: string; assistance: string;
  applicant_types: string; nonprofit_eligible: boolean; earmark: boolean; restrictions: string;
  application: string; award: string; deadlines: string; contact: string; web: string; subjects: string;
  url: string; _title?: string; _assist?: string;
  // County and city programs only (grantmatch/local.py)
  level?: string; area?: string; places?: string[]; requires_501c3?: boolean | null;
  opens?: string | null; closes?: string | null; rolling?: boolean; checked?: string; _cycle?: WebsiteCycle;
  source_note?: string; // something the program's page gets wrong or leaves unclear
  // Open calls only (grantmatch/california.py)
  state?: string; number?: string; status?: string; match?: string; loan?: boolean; funding_method?: string;
  match_none?: boolean; // the list's own match field says none is needed; display only (ready.ts)
  by_invitation?: boolean; // a hand-kept program open only by invitation or prior award; display only (ready.ts)
  // The free lane (lanes.ts), set at export. Only `counties` is scored (forMyCounty).
  entry_kind?: import("./lanes").EntryKind; counties?: string[]; nc?: boolean; noncommercial_only?: boolean; bar_type?: string;
  loi?: boolean; updated?: string | null; _catalog?: string;
}

// County and city programs serve named counties and may need 501(c)(3) status. Same as rank_more.py.
const REQUIRES_501C3_CAUTION = {
  Pending: "Requires 501(c)(3) status; apply once your IRS letter arrives",
  No: "Requires 501(c)(3) status",
} as const;
const REQUIRES_501C3_SPONSOR = "Requires 501(c)(3) status; ask whether you can apply through your fiscal sponsor";

/** True when the profile names where it works and none of it is in the program's places. Same as outside in rank_more.py. */
export const outside = (places: string[], citySet: Set<string>) => citySet.size > 0 && !places.some((x) => citySet.has(x));

/** Money limited to named places: a reason when the profile works there, a caution and fewer points when not.
 * Same as place_checks in rank_more.py. */
export function placeChecks(places: string[], area: string, citySet: Set<string>): [number, string[], string[]] {
  if (places.some((x) => citySet.has(x))) return [0, [`Funds work in ${area}, where you work`], []];
  if (citySet.size) return [-40, [], [`Only for work in ${area}`]];
  return [-10, [], [`Only for work in ${area}; add your cities to check`]];
}

// A county or city program for the profile's own county earns points when it is on topic: one of the key words or a
// related word, or a meaning fit above the state programs' median. Matched on the county as well as the places, so a
// town name two counties share lifts neither. Off-topic ones still show in a free account's list (preview.ts), as long
// shots. Same as rank_more.py.
const MY_COUNTY_POINTS = 25;

/** True when the program's places take in the profile's cities and one of its counties is the profile's. */
export function forMyCounty(r: FloridaRec, p: Profile, citySet: Set<string>): boolean {
  const mine = new Set((p.counties ?? []).map((c) => c.toLowerCase()));
  return Array.isArray(r.places) && r.places.some((x) => citySet.has(x))
    && Array.isArray(r.counties) && r.counties.some((c) => mine.has(c.toLowerCase()));
}

export function localChecks(r: FloridaRec, p: Profile, citySet: Set<string>, onTopic = false): [number, string[], string[]] {
  if (!Array.isArray(r.places) || !r.places.length) return [0, [], []];
  let points = 0;
  const reasons: string[] = [];
  const cautions: string[] = [];
  const area = r.area || "its county";
  if (r.places.some((x) => citySet.has(x))) {
    reasons.push(`Funds work in ${area}, where you work`);
    if (onTopic && forMyCounty(r, p, citySet)) points += MY_COUNTY_POINTS;
  } else if (citySet.size) { points -= 40; cautions.push(`Only for work in ${area}`); }
  else { points -= 10; cautions.push(`Only for work in ${area}; add your cities to check`); }
  if (r.requires_501c3 === true && (p.has501c3 === "Pending" || p.has501c3 === "No")) {
    if (p.fiscalSponsor) cautions.push(REQUIRES_501C3_SPONSOR);
    else { points -= ASKS_501C3_PENALTY[p.has501c3]; cautions.push(REQUIRES_501C3_CAUTION[p.has501c3]); }
  }
  return [points, reasons, cautions];
}

// Open calls say what a catalog of programs doesn't: a required match, loans, and how the money is paid.
// Same as rank_more.py.
const LOAN_CAUTION = "A loan, not a grant";
const REIMBURSED_CAUTION = "Pays by reimbursement: you spend first and are paid back";

export function callChecks(r: FloridaRec, p: Profile): [number, string[]] {
  let points = 0;
  const cautions: string[] = [];
  if (typeof r.match === "string" && r.match && !p.canCostShare) { points -= 20; cautions.push(`Requires matching funds (${r.match})`); }
  if (r.loan === true) { points -= 25; cautions.push(LOAN_CAUTION); }
  if (typeof r.funding_method === "string" && r.funding_method.startsWith("Reimbursement")) cautions.push(REIMBURSED_CAUTION);
  return [points, cautions];
}

// A hand-kept program with no window open or announced, and nothing on its website saying it is taking
// applications, ranks below the ones a nonprofit can apply to now or soon. Same as rank_more.py.
export const BETWEEN_ROUNDS = "Between rounds: no application window is open or announced";
const BETWEEN_ROUNDS_PENALTY = 15;

const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function betweenRounds(r: FloridaRec, today: Date): boolean {
  if (!r.id.startsWith("local-") || r.rolling === true) return false;
  const day = isoDay(today);
  if (typeof r.closes === "string" && r.closes >= day) return false;
  if (typeof r.opens === "string" && r.opens > day) return false;
  return !(r._cycle && (r._cycle.s === "open" || r._cycle.s === "deadline"));
}

// What an adapter writes in "who can apply" when the list or notice doesn't say. Such a call is kept, but its card
// must not claim it is open to nonprofits. Same as rank_more.py.
export const ELIGIBILITY_UNSTATED = /^(?:Not stated|Who may apply isn't stated)\b|\bWhether nonprofits can apply isn't stated\b/;
const UNSTATED_REASON = "Who may apply isn't listed; read the notice";

export function scoreFlorida(records: FloridaRec[], p: Profile, semantic: Map<string, number> | null,
                             showEarmarks = false, cities: string[] = []): Scored<FloridaRec>[] {
  let recs = records.filter((r) => r.nonprofit_eligible);
  if (!showEarmarks) recs = recs.filter((r) => !r.earmark);
  if (!recs.length) return [];
  const text = recs.map((r) => (r.title + " " + r.objectives + " " + r.subjects).toLowerCase());
  const hits = text.map(keywordScan(p.keywords));
  // Measured on the state programs only, as in rank_more.py, so county programs never move a state program's score.
  const isLocal = (id: string) => id.startsWith("local-");
  const stateHits = hits.filter((_, i) => !isLocal(recs[i].id));
  const [weights, best3] = keywordWeights(p.keywords, stateHits.length ? stateHits : hits, p.minorKeywords);
  const fit = scaler(semantic, semantic ? new Map([...semantic].filter(([k]) => !isLocal(k))) : null);
  const citySet = new Set(cities.map((c) => c.trim().toLowerCase()).filter(Boolean));
  const hasMeaning = Boolean(semantic && semantic.size); // without the model every fit is 0.5, which says nothing
  const out = recs.map((r, i): Scored<FloridaRec> => {
    const { exact: matched, related } = matchesFrom(p.keywords, hitWords(p.keywords, hits[i]), text[i]);
    let points = 75 * fit(r.id) + 25 * coverageOf(matched, related, weights, best3);
    const reasons = [ELIGIBILITY_UNSTATED.test(r.applicant_types ?? "") ? UNSTATED_REASON : "Open to nonprofits"];
    const cautions: string[] = [];
    if (related.length) reasons.unshift("Uses related words for " + relatedNames(related).slice(0, 3).join(", "));
    if (matched.length) reasons.unshift("Mentions " + matched.slice(0, 5).join(", "));
    if (COMPETITIVE.test(r.award + " " + r.application)) reasons.push("Awarded through a competitive application");
    if (SCHOLARSHIP.test(r.title) || STUDENT_GRANT.test(r.title)) {
      points -= 25; cautions.push("Student aid paid to individuals or schools, not to nonprofits");
    }
    if (r.earmark) { points -= 40; cautions.push("Set aside by the Legislature for a named organization"); }
    const onTopic = matched.length > 0 || related.length > 0 || (hasMeaning && fit(r.id) > 0);
    const [extra, moreReasons, moreCautions] = localChecks(r, p, citySet, onTopic);
    points += extra; reasons.push(...moreReasons); cautions.push(...moreCautions);
    let capped = r.by_invitation === true || (Array.isArray(r.places) && r.places.length > 0 && outside(r.places, citySet));
    const [callPoints, callCautions] = callChecks(r, p);
    points += callPoints; cautions.push(...callCautions);
    if (betweenRounds(r, p.today)) { points -= BETWEEN_ROUNDS_PENALTY; cautions.push(BETWEEN_ROUNDS); }
    const old = notUpdated(r._checked, p.today, r.id.startsWith("local-") ? STALE_HAND_KEPT : programStaleDays(p.state));
    if (old) { capped = true; cautions.push(old); }
    const shown = pyRound(Math.min(Math.max(0, Math.min(100, points)), capped ? POSSIBLE_TOP : 100));
    return { rec: r, score: shown, tier: tierOf(shown), reasons, cautions, matched };
  });
  const sim = (id: string) => semantic?.get(id) ?? 0;
  return out.sort((a, b) => b.score - a.score || sim(b.rec.id) - sim(a.rec.id));
}
