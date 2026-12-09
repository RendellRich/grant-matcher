// "Why it fits" and "Check first" (src/fit.ts): every rule for a match, a miss and an unknown, then the entries and the
// card's lists that carry them.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { federalEntry, floridaEntry, foundationEntry } from "../src/entries";
import {
  areaRule, awardRule, callApplicantRule, coveredBy, daysUntil, deadlineRule, federalApplicantRule, federalFit,
  fitView, foundationPlaceRule, localPlaceRule, programStateRule, titlePlaceRule, typicalGrantRule, type Fit,
} from "../src/fit";
import { scoreFederal, scoreFlorida, scoreFoundations, type FederalRec, type FloridaRec, type FoundationRec, type Profile } from "../src/score";
import { grantSummary } from "../src/summary";

const today = new Date(2026, 10, 30);
const day = (n: number) => new Date(2026, 10, 30 + n);
const profile = (extra: Partial<Profile> = {}): Profile => ({
  mission: "Free literacy tutoring for children.", keywords: ["literacy", "children"], has501c3: "Yes",
  budgetBand: "$50k to $250k", canCostShare: false, categories: [], includeForecasted: true, minDaysLeft: 0,
  today, fiscalSponsor: false, delivery: "in_person", yearFounded: null, minorKeywords: [], registrations: [], state: "OH", ...extra,
});
const texts = (lines: { text: string }[]) => lines.map((l) => l.text);
const ruleText = (r: ReturnType<typeof deadlineRule>) => (r ? ("why" in r ? { why: r.why.text } : { check: r.check.text }) : null);

describe("deadline", () => {
  it("counts local calendar days", () => {
    expect(daysUntil(day(5), today)).toBe(5);
    expect(daysUntil(today, today)).toBe(0);
  });
  it("matches: far enough off is a reason", () => {
    expect(ruleText(deadlineRule(day(45), today))).toEqual({ why: "Deadline is 45 days away (Jan 14, 2027)" });
    expect(ruleText(deadlineRule(day(30), today))).toHaveProperty("why");
  });
  it("no match: close, today and passed are checks first", () => {
    expect(ruleText(deadlineRule(day(5), today))).toEqual({ check: "Deadline in 5 days" });
    expect(ruleText(deadlineRule(day(1), today))).toEqual({ check: "Deadline in 1 day" });
    expect(ruleText(deadlineRule(day(0), today))).toEqual({ check: "Due today" });
    expect(ruleText(deadlineRule(day(-2), today))).toEqual({ check: "The deadline has passed" });
    expect(ruleText(deadlineRule(day(29), today))).toEqual({ check: "Deadline in 29 days" });
  });
  it("unknown: no date, no line", () => {
    expect(deadlineRule(null, today)).toBeNull();
    expect(deadlineRule(undefined, today)).toBeNull();
  });
});

describe("award size", () => {
  it("matches: a range inside what the budget can ask for", () => {
    expect(ruleText(awardRule(10_000, 100_000, "$50k to $250k"))).toEqual({ why: "Awards of $10k to $100k are in range for your budget" });
    expect(ruleText(awardRule(null, 50_000, "$50k to $250k"))).toEqual({ why: "Awards of about $50k are in range for your budget" });
  });
  it("no match: a smallest award over three times the budget, or a largest over ten times with no smallest", () => {
    expect(ruleText(awardRule(900_000, 2_000_000, "$50k to $250k"))).toEqual({ check: "Smallest award ($900k) is large for your budget" });
    expect(ruleText(awardRule(null, 5_000_000, "$50k to $250k"))).toEqual({ check: "Awards go up to $5M; ask for an amount that fits your budget" });
    expect(ruleText(awardRule(null, 5_000_000, "Over $1M"))).toHaveProperty("why");
  });
  it("is not 'in range' when the floor is within budget but the ceiling is huge, or the floor is over the band top", () => {
    expect(ruleText(awardRule(5_000, 5_000_000, "$10k to $50k"))).toEqual({ check: "Awards of $5k to $5M; check they fit your budget" });
    expect(ruleText(awardRule(100_000, 5_000_000, "$10k to $50k"))).toEqual({ check: "Awards of $100k to $5M; check they fit your budget" });
    expect(ruleText(awardRule(25_000, 20_000_000, "Under $10k"))).toEqual({ check: "Awards of $25k to $20M; check they fit your budget" });
    expect(ruleText(awardRule(30_000, 40_000, "Under $10k"))).toEqual({ check: "Awards of $30k to $40k; check they fit your budget" });
    // a floor between 1x and 3x the budget
    expect(ruleText(awardRule(400_000, 500_000, "$50k to $250k"))).toEqual({ check: "Awards of $400k to $500k; check they fit your budget" });
    // the edges: floor at the band top and ceiling at three times it are still in range
    expect(ruleText(awardRule(50_000, 150_000, "$10k to $50k"))).toHaveProperty("why");
    expect(ruleText(awardRule(50_000, 150_001, "$10k to $50k"))).toHaveProperty("check");
  });
  it("unknown: no size listed", () => {
    expect(ruleText(awardRule(null, null, "$50k to $250k"))).toEqual({ check: "Award size isn't listed" });
    expect(ruleText(awardRule(0, 0, "$50k to $250k"))).toEqual({ check: "Award size isn't listed" });
  });
  it("reads a foundation's typical grant the same way", () => {
    expect(ruleText(typicalGrantRule(20_000, "$50k to $250k"))).toEqual({ why: "Typical grant ($20k) is a size you can ask for" });
    expect(ruleText(typicalGrantRule(250_000, "$50k to $250k"))).toEqual({ check: "Typical grant ($250k) is close to your whole budget; check it fits" });
    expect(ruleText(typicalGrantRule(125_000, "$50k to $250k"))).toHaveProperty("why");
    expect(ruleText(typicalGrantRule(400_000, "$50k to $250k"))).toEqual({ check: "Typical grant ($400k) is large for your budget" });
    expect(ruleText(typicalGrantRule(null, "$50k to $250k"))).toEqual({ check: "Typical grant size isn't listed" });
  });
  it("reads an old saved band name", () => {
    expect(ruleText(awardRule(200_000, 300_000, "Under $50k"))).toEqual({ check: "Smallest award ($200k) is large for your budget" });
  });
});

describe("program area", () => {
  it("matches: names the areas you picked", () => {
    expect(ruleText(areaRule(["ED", "HL"], ["ED"]))).toEqual({ why: "Funds education, an area you picked" });
  });
  it("no match: filed under none of them", () => {
    expect(ruleText(areaRule(["AG"], ["ED"]))).toEqual({ check: "Filed under funding areas you didn't pick" });
  });
  it("unknown: nothing picked, no line", () => {
    expect(areaRule(["ED"], [])).toBeNull();
  });
});

describe("federal applicant type", () => {
  const t = (types: string[] | undefined, status: Profile["has501c3"] = "Yes") => ruleText(federalApplicantRule(types, status));
  it("matches: Grants.gov lists 501(c)(3) nonprofits, or unrestricted", () => {
    expect(t(["12"])).toEqual({ why: "Open to 501(c)(3) nonprofits" });
    expect(t(["99"])).toEqual({ why: "Open to 501(c)(3) nonprofits" });
    expect(t(["13"], "No")).toEqual({ why: "Open to nonprofits without 501(c)(3) status" });
  });
  it("no match: government only, tribal only, both, other, or no nonprofits", () => {
    expect(t(["00", "02"])).toEqual({ check: "Government agencies only" });
    expect(t(["07", "11"])).toEqual({ check: "Tribal groups only" });
    expect(t(["00", "07"])).toEqual({ check: "Governments and tribal groups only" });
    expect(t(["25"])).toEqual({ check: 'Eligibility says "other", read the posting' });
    expect(t(["20", "22"])).toEqual({ check: "Nonprofits aren't listed as eligible, read the posting" });
    expect(t(["13"])).toEqual({ check: "Lists only nonprofits without 501(c)(3) status, read the posting" });
  });
  it("reads each government code as government, and a public-colleges-only notice as that", () => {
    for (const c of ["00", "01", "02", "04", "05", "08"]) expect(t([c])).toEqual({ check: "Government agencies only" });
    expect(t(["06"])).toEqual({ check: "Public colleges and universities only" });
    expect(t(["06", "05"])).toEqual({ check: "Government agencies only" });
  });
  it("leaves a 501(c)(3)-only grant to the Can we apply? line when you lack the status", () => {
    expect(t(["12"], "No")).toBeNull();
    expect(t(["12"], "Pending")).toBeNull();
  });
  it("unknown: no codes", () => {
    expect(t([])).toEqual({ check: "Eligibility not listed, read the posting" });
    expect(t(undefined)).toEqual({ check: "Eligibility not listed, read the posting" });
  });
});

describe("federal place", () => {
  it("matches: the title names your state", () => {
    expect(ruleText(titlePlaceRule("Ohio Community Literacy Grants", "OH"))).toEqual({ why: "Its title names Ohio, where you work" });
  });
  it("no match: the title names only other places", () => {
    expect(ruleText(titlePlaceRule("Centers for Independent Living - Guam", "OH"))).toEqual({ check: "Looks limited to Guam groups" });
    expect(ruleText(titlePlaceRule("Texas and Oklahoma Rural Health", "OH"))).toEqual({ check: "Looks limited to Texas and Oklahoma groups" });
  });
  it("unknown: no place in the title, or no state in the profile, gives no line", () => {
    expect(titlePlaceRule("Literacy for children", "OH")).toBeNull();
    expect(titlePlaceRule("Centers - Guam", undefined)).toBeNull();
  });
});

describe("call applicant type", () => {
  const rec = (applicant_types: string, nonprofit_eligible = true) => ({ applicant_types, nonprofit_eligible });
  it("matches: the call says who may apply", () => {
    expect(ruleText(callApplicantRule(rec("Nonprofit organizations")))).toEqual({ why: "Lists nonprofits as eligible" });
  });
  it("no match: nonprofits are not eligible", () => {
    expect(ruleText(callApplicantRule(rec("Counties", false)))).toEqual({ check: "Nonprofits aren't listed as eligible, read the posting" });
  });
  it("does not say 'lists' when the text never names nonprofits", () => {
    for (const t of ["Local agencies", "Neighborhood associations"]) {
      expect(ruleText(callApplicantRule(rec(t)))).toEqual({ check: "Marked open to nonprofits, read the posting to confirm" });
    }
    expect(ruleText(callApplicantRule(rec("Organizations with 501(c)(3) status")))).toEqual({ why: "Lists nonprofits as eligible" });
  });
  it("unknown: the call doesn't say", () => {
    expect(ruleText(callApplicantRule(rec("Not stated")))).toEqual({ check: "Eligibility not listed, read the posting" });
    expect(ruleText(callApplicantRule(rec("Who may apply isn't stated in the notice")))).toEqual({ check: "Eligibility not listed, read the posting" });
    expect(ruleText(callApplicantRule(rec("  ")))).toEqual({ check: "Eligibility not listed, read the posting" });
  });
});

describe("county and city programs", () => {
  const places = ["bradenton", "palmetto"];
  it("matches: one of your cities, or a county you typed (already expanded)", () => {
    expect(ruleText(localPlaceRule(places, "Manatee County", ["Palmetto"]))).toEqual({ why: "Funds work in Manatee County, where you work" });
  });
  it("no match: you typed cities and none is served", () => {
    expect(ruleText(localPlaceRule(places, "Manatee County", ["Tampa"]))).toEqual({ check: "Only funds work in Manatee County" });
  });
  it("unknown: you typed no city, so it says to add your county", () => {
    expect(ruleText(localPlaceRule(places, "Manatee County", []))).toEqual({ check: "Only funds work in Manatee County; add your county to check" });
  });
  it("gives no line for a program with no places", () => {
    expect(localPlaceRule([], "Manatee County", ["Tampa"])).toBeNull();
    expect(localPlaceRule(undefined, undefined, [])).toBeNull();
  });
});

describe("state program", () => {
  it("matches, doesn't match, and has nothing to say", () => {
    expect(ruleText(programStateRule("Ohio", "OH"))).toEqual({ why: "State program for Ohio, where you work" });
    expect(ruleText(programStateRule("Texas", "OH"))).toEqual({ check: "Only funds Texas groups" });
    expect(programStateRule("", "OH")).toBeNull();
    expect(programStateRule("Ohio", undefined)).toBeNull();
  });
});

describe("foundation place", () => {
  const f = (grant_count: number | null, in_state: number, states: string[] = []) =>
    ({ grant_count, in_state, recipient_states: Object.fromEntries(states.map((s) => [s, 1])) });
  it("matches: near your places, or most grants in your state, or it gives widely and has funded here", () => {
    expect(foundationPlaceRule(f(20, 0), "OH", true)).toBeNull(); // the scorer's own "Funded 3 groups in Tampa" line stays on the card
    expect(foundationPlaceRule(f(20, 15), "OH", false)).toBeNull(); // the scorer's "15 of its 20 grants went to OH organizations" line says it
    expect(ruleText(foundationPlaceRule(f(20, 5, ["OH", "NY", "TX", "CA", "FL"]), "OH", false)))
      .toEqual({ why: "Gives in 5 states: 5 of its 20 grants went to Ohio groups" });
  });
  it("no match: no grants in your state", () => {
    expect(ruleText(foundationPlaceRule(f(20, 0, ["NY"]), "OH", false))).toEqual({ check: "No grants to Ohio groups on its latest return" });
    expect(ruleText(foundationPlaceRule(f(20, 0, ["NY", "TX", "CA", "FL", "PA"]), "OH", false)))
      .toEqual({ check: "No grants to Ohio groups on its latest return, but it gives in 5 states" });
  });
  it("unknown: no grants listed, or no state in the profile", () => {
    expect(ruleText(foundationPlaceRule(f(null, 0), "OH", false))).toEqual({ check: "Where it gives isn't listed" });
    expect(foundationPlaceRule(f(20, 0), undefined, false)).toBeNull();
    expect(foundationPlaceRule(f(20, 5), "OH", false)).toBeNull();
  });
  it("does not say it gives in your state when 1 of 40 grants went there", () => {
    expect(foundationPlaceRule(f(40, 1, ["OH", "NY", "TX", "CA", "FL"]), "OH", false)).toBeNull();
    expect(ruleText(foundationPlaceRule(f(40, 8, ["OH", "NY", "TX", "CA", "FL"]), "OH", false))).toHaveProperty("why");
  });
});

// ---------- the rules together, in entries ----------

const fed = (extra: Partial<FederalRec> = {}): FederalRec => ({
  id: "1", number: "ED-1", title: "Literacy for children", agency_code: "ED", agency: "Department of Education", status: "posted",
  close_date: "2027-02-01", award_ceiling: 100000, award_floor: 10000, cost_sharing: false, applicant_types: ["12"],
  categories: ["ED"], category_labels: ["Education"], description: "Literacy tutoring for children.", eligibility_text: "",
  url: "https://www.grants.gov/x", ...extra,
});

describe("federal fit", () => {
  it("builds the lists from one record", () => {
    const f = federalFit({ ...fed(), close: new Date(2027, 1, 1) }, profile({ categories: ["ED"] }));
    expect(texts(f.why)).toEqual([
      "Open to 501(c)(3) nonprofits", "Funds education, an area you picked", "Deadline is 63 days away (Feb 01, 2027)",
      "Awards of $10k to $100k are in range for your budget",
    ]);
    expect(f.check).toEqual([]);
  });
  it("flags a close deadline, a government-only notice and a large award", () => {
    const f = federalFit({ ...fed({ applicant_types: ["00"], award_floor: 900_000, award_ceiling: 2_000_000 }), close: day(5) }, profile());
    expect(texts(f.check)).toEqual(["Government agencies only", "Deadline in 5 days", "Smallest award ($900k) is large for your budget"]);
  });
  it("says so when a posted notice has no close date, and says nothing about a forecast's", () => {
    expect(texts(federalFit({ ...fed(), close: null }, profile()).check)).toEqual(["No close date listed, read the posting"]);
    expect(texts(federalFit({ ...fed({ status: "forecasted" }), close: null }, profile()).check)).toEqual([]);
  });
});

describe("the entry carries it, and the card says each thing once", () => {
  // floridaEntry reads a call's window against the real clock (localWindow), and the state call closes
  // 2026-12-10, so pin the clock to the profile's day.
  beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 10, 30, 12)); });
  afterEach(() => { vi.useRealTimers(); });

  it("a federal entry drops the scorer lines the fit lines replace", () => {
    const r = fed({ applicant_types: ["12"], close_date: "2026-12-05", award_floor: 900_000, award_ceiling: 2_000_000, categories: ["ED"] });
    const p = profile({ categories: ["ED"] });
    const [s] = scoreFederal([r], p, null, today);
    const e = federalEntry(s, true, p);
    expect(texts(e.fit!.check)).toEqual(["Deadline in 5 days", "Smallest award ($900k) is large for your budget"]);
    // the scorer still wrote them (the filters and CSV read these)
    expect(e.cautions.some((c) => c.startsWith("Closes in "))).toBe(true);
    expect(e.cautions.some((c) => c.startsWith("Smallest award ("))).toBe(true);
    const view = fitView(e)!;
    expect(view.check).toEqual(["Deadline in 5 days", "Smallest award ($900k) is large for your budget"]);
    expect(view.why).toContain("Open to 501(c)(3) nonprofits");
    expect(view.why.filter((x) => x.startsWith("In your categories"))).toEqual([]);
    expect(view.why.some((x) => x.startsWith("Mentions "))).toBe(true);
  });

  it("has no fit without a profile, so the card draws its plain lists", () => {
    const [s] = scoreFederal([fed()], profile(), null, today);
    const e = federalEntry(s, true);
    expect(e.fit).toBeUndefined();
    expect(fitView(e)).toBeNull();
  });

  const call = (extra: Partial<FloridaRec> = {}): FloridaRec => ({
    id: "oh-1", csfa: "", title: "Literacy grants", agency: "Ohio Department of Education", objectives: "Literacy tutoring for children",
    assistance: "Grant", applicant_types: "Nonprofit organizations", nonprofit_eligible: true, earmark: false, restrictions: "",
    application: "", award: "", deadlines: "", contact: "", web: "", subjects: "", url: "", status: "active", closes: "2026-12-10", ...extra,
  });
  it("a state call and a county program carry their lines", () => {
    const p = profile();
    const sc = scoreFlorida([
      call(),
      call({ id: "local-oh-2", level: "County", area: "Franklin County", places: ["columbus"], closes: "2027-03-01", applicant_types: "Not stated" }),
    ], p, null, false, ["Columbus"]);
    const byId = new Map(sc.map((s) => [s.rec.id, floridaEntry(s, true, p, ["Columbus"])]));
    expect(texts(byId.get("oh-1")!.fit!.why)).toEqual(["Lists nonprofits as eligible", "State program for Ohio, where you work"]);
    expect(texts(byId.get("oh-1")!.fit!.check)).toEqual(["Deadline in 10 days"]);
    const local = byId.get("local-oh-2")!;
    expect(texts(local.fit!.why)).toEqual(["Funds work in Franklin County, where you work", "Deadline is 91 days away (Mar 01, 2027)"]);
    expect(texts(local.fit!.check)).toEqual(["Eligibility not listed, read the posting"]);
    // the scorer's own place line is said once, by the fit line
    expect([...local.fits, ...local.also].some((x) => x.startsWith("Funds work in "))).toBe(true);
    expect(fitView(local)!.why.filter((x) => x.startsWith("Funds work in "))).toHaveLength(1);
  });

  it("a county program for places you didn't type is a check first", () => {
    const p = profile();
    const [s] = scoreFlorida([call({ id: "local-oh-3", level: "County", area: "Franklin County", places: ["columbus"] })], p, null, false, ["Toledo"]);
    const e = floridaEntry(s, true, p, ["Toledo"]);
    expect(texts(e.fit!.check)).toContain("Only funds work in Franklin County");
    expect(fitView(e)!.check.filter((x) => x.startsWith("Only for work in"))).toEqual([]);
  });

  const fdn = (extra: Partial<FoundationRec> = {}): FoundationRec => ({
    ein: "123456789", name: "Sample Fund", city: "Toledo", state: "OH", tax_year: "2025", kind: "Private foundation",
    website: null, preselected_only: false, apply: { contact: "Write us" }, grant_count: 20, grant_median: 20_000, grants_total: 400_000,
    recipient_states: { OH: 18, MI: 2 }, top_purposes: ["literacy"], sample_grants: [], url: "https://example.org/x", ...extra,
  });
  it("a foundation's place and typical grant", () => {
    const p = profile();
    const [s] = scoreFoundations([fdn()], p, "OH", [], null);
    const e = foundationEntry(s, "OH", true, [], p);
    expect(texts(e.fit!.why)).toEqual(["Typical grant ($20k) is a size you can ask for"]);
    const [far] = scoreFoundations([fdn({ recipient_states: { MI: 20 }, grant_median: 900_000 })], p, "OH", [], null);
    const e2 = foundationEntry(far, "OH", true, [], p);
    expect(texts(e2.fit!.check)).toEqual(["No grants to Ohio groups on its latest return", "Typical grant ($900k) is large for your budget"]);
    // the scorer's matching cautions are not shown twice
    const shown = fitView(e2)!.check;
    expect(shown.filter((x) => x.startsWith("No grants to Ohio"))).toHaveLength(1);
    expect(shown.filter((x) => x.startsWith("Typical grant ("))).toHaveLength(1);
  });
});

describe("one location reason on a foundation card", () => {
  const fdn = (extra: Partial<FoundationRec> = {}): FoundationRec => ({
    ein: "123456789", name: "Sample Fund", city: "Toledo", state: "OH", tax_year: "2025", kind: "Private foundation",
    website: null, preselected_only: false, apply: { contact: "Write us" }, grant_count: 20, grant_median: 20_000, grants_total: 400_000,
    recipient_states: { OH: 18, MI: 2 }, top_purposes: ["literacy"], sample_grants: [], url: "https://example.org/x", ...extra,
  });
  const lines = (r: FoundationRec) => {
    const p = profile();
    const [s] = scoreFoundations([r], p, "OH", [], null);
    const e = foundationEntry(s, "OH", true, [], p);
    const v = fitView(e)!;
    return [...v.why, ...v.check].filter((x) => /grants went to|grant went to|Gives in|Most of its grants/.test(x));
  };
  it("most grants in your state: the scorer's count line only", () => {
    expect(lines(fdn())).toEqual(["18 of its 20 grants went to OH organizations"]);
    expect(lines(fdn({ grant_count: 1, recipient_states: { OH: 1 } }))).toEqual(["Its only grant went to a OH organization"]);
  });
  it("a funder that gives in many states says it once, with the count", () => {
    const five = { OH: 6, NY: 5, TX: 5, CA: 2, FL: 2 };
    expect(lines(fdn({ recipient_states: five }))).toEqual(["Gives in 5 states: 6 of its 20 grants went to Ohio groups"]);
  });
  it("a small share keeps the scorer's own caution, and no fit line repeats it", () => {
    expect(lines(fdn({ recipient_states: { OH: 2, MI: 18 } }))).toEqual(["Only 2 of its 20 grants went to OH"]);
  });
});

describe("coveredBy and the card lists", () => {
  const fit: Fit = { why: [{ text: "a", covers: ["In your"] }], check: [{ text: "b", covers: ["Closes in "] }, { text: "c" }] };
  it("names only the scorer lines whose start a fit line covers", () => {
    expect(coveredBy(fit, ["In your categories: Education", "Closes in 4 days", "Mentions x"])).toEqual(["In your categories: Education", "Closes in 4 days"]);
  });
  it("fitView puts fit lines after the scorer's own, and the link flag among the checks", () => {
    const v = fitView({ fits: ["Mentions literacy"], cautions: ["Research grant"], fit, covered: [] }, ["Link didn't open when last checked"]);
    expect(v).toEqual({ why: ["Mentions literacy", "a"], check: ["b", "c", "Link didn't open when last checked", "Research grant"] });
  });
});

describe("the one-page summary", () => {
  it("groups the lines under Why it fits and Check first", () => {
    const r = fed({ applicant_types: ["00"], close_date: "2026-12-05" });
    const p = profile();
    const [s] = scoreFederal([r], p, null, today);
    const text = grantSummary(federalEntry(s, true, p), today);
    expect(text).toContain("WHY IT FITS");
    expect(text).toContain("CHECK FIRST");
    expect(text).toContain("- Government agencies only");
    expect(text).toContain("- Deadline in 5 days");
    expect(text).not.toContain("CAUTIONS");
  });
});

// The web app has no browser test setup, so the card's block is checked as the tree it returns.
type Node = { type?: unknown; props?: { children?: unknown; class?: string; id?: string } } | string | null | false | undefined | Node[];
const walk = (n: Node, out: { tag: string; cls?: string; text: string; id?: string }[] = []) => {
  if (Array.isArray(n)) { n.forEach((c) => walk(c, out)); return out; }
  if (n && typeof n === "object" && "props" in n) {
    const kids = n.props?.children as Node;
    if (typeof n.type === "string") {
      const text: string[] = [];
      const grab = (k: Node) => { if (Array.isArray(k)) k.forEach(grab); else if (typeof k === "string") text.push(k); else if (k && typeof k === "object" && "props" in k && typeof k.type === "string") grab(k.props?.children as Node); };
      grab(kids);
      out.push({ tag: n.type, cls: n.props?.class, text: text.join(""), id: n.props?.id });
    }
    walk(kids, out);
  }
  return out;
};

describe("the card block", () => {
  it("has a heading and a list for each group, and leaves out an empty group", async () => {
    const { FitBlock } = await import("../src/ui");
    const both = walk(FitBlock({ view: { why: ["Open to 501(c)(3) nonprofits"], check: ["Deadline in 5 days", "Government agencies only"] }, id: "f-x" }) as Node);
    expect(both.filter((x) => x.tag === "h4").map((x) => x.text)).toEqual(["Why it fits", "Check first"]);
    expect(both.filter((x) => x.tag === "li").map((x) => [x.cls, x.text])).toEqual([
      ["good", "Open to 501(c)(3) nonprofits"], ["warn", "Deadline in 5 days"], ["warn", "Government agencies only"],
    ]);
    // a plain block under its heading, not a region: a landmark per card repeated "Why it fits" down the page (axe landmark-unique)
    expect(both.filter((x) => x.tag === "section")).toHaveLength(0);
    expect(both.filter((x) => x.tag === "div" && /fit-group/.test(x.cls ?? "")).map((x) => x.cls)).toEqual(["fit-group is-why", "fit-group is-check"]);
    const only = walk(FitBlock({ view: { why: ["a"], check: [] }, id: "f-y" }) as Node);
    expect(only.filter((x) => x.tag === "h4").map((x) => x.text)).toEqual(["Why it fits"]);
    expect(FitBlock({ view: { why: [], check: [] }, id: "f-z" })).toBeNull();
  });
});
