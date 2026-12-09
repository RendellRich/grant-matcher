// "Why it fits" and "Check first": plain reasons a small nonprofit can likely apply, and the flags that may rule it out
// or that the data leaves unknown, for each result. Every rule reads fields the records and the profile already have
// (no outside lookups, no model), so the same grant and profile always give the same lines. A rule gives a "why" line
// when the data says yes, a "check" line when it says no or says nothing, and no line when the fact doesn't apply.
// It never changes a score. The scorer's own lines that these replace are named in `covers`, so the card says each
// thing once (the lines stay on the entry for the filters and the CSV, as with ready.ts).
import {
  BUDGET_BANDS, CATEGORY_NAMES, currentBand, fmtDate, money, otherPlaces, STATE_NAMES,
  type FederalExtra, type FederalRec, type FloridaRec, type FoundationOut, type Profile,
} from "./score";

/** One line for the card. `covers` are the starts of scorer lines this one says instead. */
export interface FitLine { text: string; covers?: string[] }
export interface Fit { why: FitLine[]; check: FitLine[] }

/** What the rules read from the profile. Anything missing reads as "don't know", which never says you fit. */
export type FitProfile = Pick<Profile, "has501c3" | "budgetBand" | "categories" | "today"> & Partial<Pick<Profile, "state">>;

/** A deadline this close (in days) is something to check first. The scorer's "Closes in N days" uses the same line. */
export const SOON_DAYS = 30;

const DAY = 86_400_000;
const dayStart = (d: Date | number) => { const x = new Date(d); return new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(); };
const plural = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;
const stateName = (code: string | undefined) => (code ? (STATE_NAMES as Record<string, string>)[code] ?? "" : "");

const why = (text: string, covers?: string[]): { why: FitLine } => ({ why: { text, ...(covers ? { covers } : {}) } });
const check = (text: string, covers?: string[]): { check: FitLine } => ({ check: { text, ...(covers ? { covers } : {}) } });
type Rule = { why: FitLine } | { check: FitLine } | null;

/** Collects rule results into the two lists, in the order given. */
function gather(rules: Rule[]): Fit {
  const out: Fit = { why: [], check: [] };
  for (const r of rules) {
    if (!r) continue;
    if ("why" in r) out.why.push(r.why); else out.check.push(r.check);
  }
  return out;
}

// ---------- deadline ----------

/** Days left to a due date (local calendar days; 0 is today). */
export function daysUntil(due: Date | number, today: Date): number {
  return Math.round((dayStart(due) - dayStart(today)) / DAY);
}

/** A due date that is still ahead: "Deadline in 5 days" to check first, or a why line when it is far enough off.
 *  No date, no line (the caller says so when a missing date matters). */
export function deadlineRule(due: Date | number | null | undefined, today: Date): Rule {
  if (due == null) return null;
  const n = daysUntil(due, today);
  if (n < 0) return check("The deadline has passed");
  if (n === 0) return check("Due today", ["Closes in "]);
  if (n < SOON_DAYS) return check(`Deadline in ${plural(n, "day")}`, ["Closes in "]);
  return why(`Deadline is ${plural(n, "day")} away (${fmtDate(new Date(due))})`);
}

// ---------- award size against the budget ----------

export const budgetOf = (band: string) => BUDGET_BANDS[currentBand(band)] ?? 250_000;
const sized = (n: number | null | undefined): n is number => typeof n === "number" && Number.isFinite(n) && n > 0;

/** An award range against the profile's budget band, with the same limits the scorer uses (a smallest award over three
 *  times the budget, or a largest over ten times with no smallest). Neither listed is "not listed". */
export function awardRule(floorIn: number | null | undefined, ceilingIn: number | null | undefined, band: string): Rule {
  const floor = sized(floorIn) && floorIn > 1_000 ? floorIn : null;
  const ceiling = sized(ceilingIn) ? ceilingIn : null;
  if (!floor && !ceiling) return check("Award size isn't listed");
  const budget = budgetOf(band);
  if (floor && floor > 3 * budget) return check(`Smallest award (${money(floor)}) is large for your budget`, ["Smallest award ("]);
  if (!floor && ceiling && ceiling > 10 * budget) return check(`Awards go up to ${money(ceiling)}; ask for an amount that fits your budget`, ["Awards go up to "]);
  const range = floor && ceiling && ceiling !== floor ? `Awards of ${money(floor)} to ${money(ceiling)}` : `Awards of about ${money(floor ?? ceiling)}`;
  // "In range" only when the smallest award is within the budget band and the largest is at most about three times it.
  if ((floor ?? 0) <= budget && (ceiling ?? floor ?? 0) <= 3 * budget) return why(`${range} are in range for your budget`);
  return check(`${range}; check they fit your budget`);
}

/** A foundation's typical grant against the budget (the scorer's limit: over the budget is large). Nothing listed is unknown. */
export function typicalGrantRule(median: number | null | undefined, band: string): Rule {
  if (!sized(median)) return check("Typical grant size isn't listed");
  if (median > budgetOf(band)) return check(`Typical grant (${money(median)}) is large for your budget`, ["Typical grant ("]);
  // Close to the whole budget is not "a size you can ask for": that needs at most half of it.
  if (median > budgetOf(band) / 2) return check(`Typical grant (${money(median)}) is close to your whole budget; check it fits`);
  return why(`Typical grant (${money(median)}) is a size you can ask for`);
}

// ---------- program area ----------

/** Federal funding areas the profile picked, against the areas the notice is filed under. Nothing picked, no line. */
export function areaRule(recCategories: string[] | undefined, picked: string[]): Rule {
  if (!picked.length) return null;
  const hit = (recCategories ?? []).filter((c) => picked.includes(c));
  if (!hit.length) return check("Filed under funding areas you didn't pick");
  return why(`Funds ${hit.map((c) => (CATEGORY_NAMES[c] ?? c).toLowerCase()).join(", ")}, an area you picked`, ["In your categories"]);
}

// ---------- federal ----------

// Grants.gov applicant codes: 00 state governments, 01 counties, 02 cities and townships, 04 special districts, 05 school
// districts, 06 public colleges, 07 and 11 tribal governments and organizations, 08 housing authorities, 12 nonprofits
// with 501(c)(3) status, 13 nonprofits without it, 20 private colleges, 21 individuals, 22 and 23 for-profits, 25 others,
// 99 unrestricted.
const GOVERNMENT = new Set(["00", "01", "02", "04", "05", "06", "08"]);
const TRIBAL = new Set(["07", "11"]);
const ELIGIBILITY_OTHER = ['Eligibility is "other"'];

/** Who Grants.gov says may apply, against the profile's 501(c)(3) status. A grant that needs 501(c)(3) status you
 *  don't have is left to "Can we apply?" (ready.ts), which says it with your fiscal sponsor options. */
export function federalApplicantRule(applicantTypes: string[] | undefined, has501c3: Profile["has501c3"]): Rule {
  const types = new Set(applicantTypes ?? []);
  if (!types.size) return check("Eligibility not listed, read the posting", ELIGIBILITY_OTHER);
  const t = (c: string) => types.has(c);
  if (has501c3 === "Yes") {
    if (t("12") || t("99")) return why("Open to 501(c)(3) nonprofits", ["Open to 501(c)(3) nonprofits"]);
  } else {
    if (t("13") || t("99")) return why("Open to nonprofits without 501(c)(3) status", ["Open to nonprofits without"]);
    if (t("12") && !t("13") && !t("25") && !t("99")) return null;
  }
  const all = [...types];
  if (all.every((c) => c === "06")) return check("Public colleges and universities only", ELIGIBILITY_OTHER);
  if (all.every((c) => GOVERNMENT.has(c))) return check("Government agencies only", ELIGIBILITY_OTHER);
  if (all.every((c) => TRIBAL.has(c))) return check("Tribal groups only", ELIGIBILITY_OTHER);
  if (all.every((c) => GOVERNMENT.has(c) || TRIBAL.has(c))) return check("Governments and tribal groups only", ELIGIBILITY_OTHER);
  if (t("25")) return check('Eligibility says "other", read the posting', ELIGIBILITY_OTHER);
  if (t("13")) return check("Lists only nonprofits without 501(c)(3) status, read the posting", ELIGIBILITY_OTHER);
  return check("Nonprofits aren't listed as eligible, read the posting", ELIGIBILITY_OTHER);
}

/** Federal notices carry no place field, so the only place signal is a state or territory named in the title. */
export function titlePlaceRule(title: string, state: string | undefined): Rule {
  const home = stateName(state);
  if (!home) return null;
  const others = otherPlaces(title, state);
  if (others.length) return check(`Looks limited to ${others.join(" and ")} groups`, [`Appears limited to ${others[0]}`]);
  return new RegExp(`\\b${home}\\b`).test(title) ? why(`Its title names ${home}, where you work`) : null;
}

export function federalFit(r: FederalRec & Partial<FederalExtra>, p: FitProfile): Fit {
  const close = r.close ?? null;
  const dated: Rule = r.status === "forecasted" ? null
    : close ? deadlineRule(close, p.today)
    : check("No close date listed, read the posting", ["No close date listed"]);
  return gather([
    federalApplicantRule(r.applicant_types, p.has501c3),
    titlePlaceRule(r.title, p.state),
    areaRule(r.categories, p.categories),
    dated,
    awardRule(r.award_floor, r.award_ceiling, p.budgetBand),
  ]);
}

// ---------- state, county and city programs ----------

const UNSTATED = /^(?:Not stated|Who may apply isn't stated)\b|\bWhether nonprofits can apply isn't stated\b/; // score.ts ELIGIBILITY_UNSTATED

/** A call's own "who can apply" text. A call that doesn't say never claims to be open to nonprofits. */
export function callApplicantRule(r: Pick<FloridaRec, "applicant_types" | "nonprofit_eligible">): Rule {
  if (r.nonprofit_eligible === false) return check("Nonprofits aren't listed as eligible, read the posting");
  const text = (r.applicant_types ?? "").trim();
  if (!text || UNSTATED.test(text)) return check("Eligibility not listed, read the posting", ["Who may apply isn't listed"]);
  // The list's flag says nonprofits may apply; say "lists" only when the text itself names them.
  if (/non-?profit|not-for-profit|501\s*\(?c\)?|charit/i.test(text)) return why("Lists nonprofits as eligible", ["Open to nonprofits"]);
  return check("Marked open to nonprofits, read the posting to confirm", ["Open to nonprofits"]);
}

/** A county or city program's places against the person's cities and counties (a county word is already expanded to
 *  its places). No places listed on the program is no line; no cities typed is unknown. */
export function localPlaceRule(places: string[] | undefined, area: string | undefined, cities: string[]): Rule {
  if (!Array.isArray(places) || !places.length) return null;
  const where = area || "its county";
  const mine = new Set(cities.map((c) => c.trim().toLowerCase()).filter(Boolean));
  if (places.some((x) => mine.has(x))) return why(`Funds work in ${where}, where you work`, ["Funds work in "]);
  if (mine.size) return check(`Only funds work in ${where}`, ["Only for work in "]);
  return check(`Only funds work in ${where}; add your county to check`, ["Only for work in "]);
}

/** A state program's state against the profile's. The lists only reach people in the state they cover, so this is
 *  mostly the plain statement of where it applies. */
export function programStateRule(programState: string, state: string | undefined): Rule {
  const home = stateName(state);
  if (!home || !programState) return null;
  return programState === home ? why(`State program for ${home}, where you work`) : check(`Only funds ${programState} groups`);
}

/** `due` is the program's own due date as a time (the entry's sortClose); none is no line. */
export function callFit(r: FloridaRec, p: FitProfile, cities: string[], programState: string, due: number | null): Fit {
  const local = Boolean(r.level);
  return gather([
    callApplicantRule(r),
    local && Array.isArray(r.places) && r.places.length ? localPlaceRule(r.places, r.area, cities) : programStateRule(programState, p.state),
    deadlineRule(due, p.today),
  ]);
}

// ---------- foundations ----------

const NATIONAL_STATES = 5; // score.ts: gives in this many states or more

/** Where a foundation's past grants went, against the profile's state and cities. `near` is the scorer's own finding
 *  that it is based in, or has funded groups in, one of the person's cities. */
export function foundationPlaceRule(r: Pick<FoundationOut, "grant_count" | "in_state" | "recipient_states">, state: string | undefined, near: boolean): Rule {
  const home = stateName(state);
  if (near) return null; // the scorer's own line ("Funded 3 groups in Tampa", "Based in Orlando...") already says it, with names
  if (!home) return null;
  const count = r.grant_count ?? 0;
  const spread = Object.values(r.recipient_states ?? {}).filter(Boolean).length;
  if (!count) return check("Where it gives isn't listed");
  // Most of its grants in your state: the scorer's own "N of its M grants went to ..." line already says it, with the count.
  if (r.in_state / count >= 0.5) return null;
  if (r.in_state === 0) {
    return check(spread >= NATIONAL_STATES ? `No grants to ${home} groups on its latest return, but it gives in ${spread} states`
      : `No grants to ${home} groups on its latest return`, ["No grants to "]);
  }
  // One line for both: the scorer's "N of its M grants went to ..." line (given for a share of 0.2 or more) is folded in.
  return spread >= NATIONAL_STATES && r.in_state / count >= 0.2
    ? why(`Gives in ${spread} states: ${r.in_state} of its ${count} grants went to ${home} groups`, [`${r.in_state} of its ${count} grants went to `]) : null;
}

export function foundationFit(r: FoundationOut, p: FitProfile, near: boolean, due: number | null): Fit {
  return gather([
    foundationPlaceRule(r, p.state, near),
    deadlineRule(due, p.today),
    typicalGrantRule(r.grant_median, p.budgetBand),
  ]);
}

/** The scorer's lines a fit replaces, found by their starts. */
export function coveredBy(fit: Fit, lines: string[]): string[] {
  const starts = [...fit.why, ...fit.check].flatMap((l) => l.covers ?? []);
  return lines.filter((x) => starts.some((s) => x.startsWith(s)));
}

/** The two lists a card or summary shows under "Why it fits" and "Check first": the scorer's own lines that no check
 *  already says, then the fit lines. `extra` are further flags the card adds (a link that didn't open). Without a fit
 *  (no profile yet) there is nothing to group, so it returns null and the caller draws the plain lists. */
export function fitView(e: { fits: string[]; cautions: string[]; fit?: Fit; covered?: string[] }, extra: string[] = []): { why: string[]; check: string[] } | null {
  if (!e.fit) return null;
  const covered = new Set(e.covered ?? []);
  return {
    why: [...e.fits.filter((x) => !covered.has(x)), ...e.fit.why.map((l) => l.text)],
    check: [...e.fit.check.map((l) => l.text), ...extra, ...e.cautions.filter((x) => !covered.has(x))],
  };
}
