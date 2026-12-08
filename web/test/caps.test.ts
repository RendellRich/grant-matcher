// The Possible cap (accuracy gate M8): an item that is not for this person, or whose source has gone unread too
// long, never shows as Strong. Same rules and words as match.py and rank_more.py; tests/test_accuracy_gate.py holds
// the hand-labelled cases for the Python scorer.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { notUpdated, POSSIBLE_TOP, scoreFederal, scoreFlorida, scoreFoundations, type FederalRec, type FloridaRec, type FoundationRec, type Profile } from "../src/score";

const TODAY = new Date(2026, 11, 2);
const profile: Profile = {
  mission: "Reading tutoring for children with dyslexia.", keywords: ["dyslexia", "reading", "tutoring", "children"], has501c3: "Yes",
  budgetBand: "$50k to $250k", canCostShare: false, categories: [], includeForecasted: true, minDaysLeft: 14,
  today: TODAY, fiscalSponsor: false, delivery: "in_person", yearFounded: null, minorKeywords: [], state: "FL",
};
const TEXT = "dyslexia reading tutoring children";
// A median of 0.5 with the record one spread above it: full meaning points.
const full = (id: string) => new Map<string, number>([[id, 0.64], ["pad-1", 0.5], ["pad-2", 0.5], ["pad-3", 0.5]]);

const fed = (extra: Partial<FederalRec> = {}): FederalRec => ({
  id: "f1", number: "", title: "Reading tutoring for children with dyslexia", agency_code: "ED", agency: "Example", status: "posted",
  close_date: "2027-03-01", award_ceiling: 150_000, award_floor: 0, cost_sharing: false, applicant_types: ["12"], categories: [],
  category_labels: [], description: TEXT, eligibility_text: "", url: "https://example.org/f1", _checked: "2026-12-01", ...extra,
});

const prog = (extra: Partial<FloridaRec> = {}): FloridaRec => ({
  id: "local-reading-fund", csfa: "", title: "Reading Fund", agency: "Sample County", objectives: TEXT, assistance: "Grant",
  applicant_types: "Nonprofits.", nonprofit_eligible: true, earmark: false, restrictions: "", application: "Apply online.", award: "Not stated.",
  deadlines: "", contact: "", web: "https://example.org/r", subjects: "", url: "https://example.org/r", level: "County", area: "Pinellas County",
  places: ["pinellas", "pinellas county", "clearwater"], requires_501c3: true, opens: "2026-11-15", closes: "2027-01-31", checked: "2026-11-28",
  _checked: "2026-11-28", ...extra,
});

const fdn = (extra: Partial<FoundationRec> = {}): FoundationRec => ({
  ein: "99-1", name: "Example Fund", city: "Clearwater", state: "FL", tax_year: "2025", kind: "Private foundation", website: null,
  preselected_only: false, apply: { materials: "Letter" }, grant_count: 40, grant_median: 10_000, grants_total: 400_000,
  recipient_states: { FL: 36 }, top_purposes: [TEXT], sample_grants: [], url: "https://example.org/fdn", _checked: "2026-12-01", ...extra,
});

describe("the Possible cap", () => {
  it("leaves a fresh, in-area, open item alone", () => {
    const f = scoreFederal([fed()], profile, full("f1"))[0];
    expect(f.score).toBeGreaterThanOrEqual(60);
    expect(f.tier).toBe("Strong");
    expect(scoreFlorida([prog()], profile, full("local-reading-fund"), false, ["clearwater"])[0].tier).toBe("Strong");
    expect(scoreFoundations([fdn()], profile, "FL", ["clearwater"], full("99-1"))[0].tier).toBe("Strong");
  });

  it("holds research, government-only and tribal-only notices at Possible", () => {
    for (const extra of [
      { title: "Research on reading", number: "RFA-HD-27-001", agency_code: "HHS-NIH11" },
      { title: "State Awards for State Agencies: reading tutoring" },
      { title: "Tribal reading tutoring for tribal communities" },
    ]) {
      const f = scoreFederal([fed(extra)], profile, full("f1"))[0];
      expect(f.score).toBeLessThanOrEqual(POSSIBLE_TOP);
      expect(f.tier).not.toBe("Strong");
    }
  });

  it("holds a program for other counties at Possible, and only when the profile says where it works", () => {
    const one = (cities: string[]) => scoreFlorida([prog()], profile, full("local-reading-fund"), false, cities)[0];
    expect(one(["clearwater"]).tier).toBe("Strong");
    expect(one(["bradenton"]).score).toBeLessThanOrEqual(POSSIBLE_TOP);
    expect(one(["bradenton"]).cautions).toEqual(["Only for work in Pinellas County"]);
    expect(one([]).cautions).toEqual(["Only for work in Pinellas County; add your cities to check"]);
    expect(one([]).tier).toBe("Strong"); // no cities given: where it works is unknown, so nothing is held back
  });

  it("holds an invitation-only program and a foundation that takes no unsolicited requests", () => {
    expect(scoreFlorida([prog({ by_invitation: true })], profile, full("local-reading-fund"), false, ["clearwater"])[0].tier).toBe("Possible");
    const f = scoreFoundations([fdn({ apply: { restrictions: "We do not accept unsolicited requests." } })], profile, "FL", ["clearwater"], full("99-1"))[0];
    expect(f.tier).toBe("Possible");
    expect(f.cautions).toContain("Says it does not accept unsolicited requests");
    expect(scoreFoundations([fdn({ preselected_only: true })], profile, "FL", ["clearwater"], full("99-1"), true)[0].tier).toBe("Possible");
  });

  it("holds a company program for other counties at Possible", () => {
    const f = scoreFoundations([fdn({ _corp: { company: "Example Co", places: ["manatee"], area: "Manatee County" } })], profile, "FL", ["clearwater"], full("99-1"))[0];
    expect(f.score).toBeLessThanOrEqual(POSSIBLE_TOP);
  });
});

describe("not updated since", () => {
  it("reads the limit as days past, and no stamp as nothing to say", () => {
    expect(notUpdated("2026-11-29", TODAY, 3)).toBeNull();
    expect(notUpdated("2026-11-28T08:00+00:00", TODAY, 3)).toBe("Not updated since Nov 28, 2026");
    expect(notUpdated(undefined, TODAY, 3)).toBeNull();
  });

  it("caps a federal record at 3 days, a foundation at 45, a hand-kept program at 90", () => {
    const f = scoreFederal([fed({ _checked: "2026-11-20" })], profile, full("f1"))[0];
    expect(f.tier).toBe("Possible");
    expect(f.cautions).toContain("Not updated since Nov 20, 2026");
    expect(scoreFederal([fed({ _checked: "2026-11-29" })], profile, full("f1"))[0].tier).toBe("Strong");
    const old = scoreFoundations([fdn({ _checked: "2026-09-20" })], profile, "FL", ["clearwater"], full("99-1"))[0];
    expect([old.tier, old.cautions]).toEqual(["Possible", ["Not updated since Sep 20, 2026"]]);
    expect(scoreFoundations([fdn({ _checked: "2026-10-20" })], profile, "FL", ["clearwater"], full("99-1"))[0].tier).toBe("Strong");
    const hand = scoreFlorida([prog({ _checked: "2026-08-01" })], profile, full("local-reading-fund"), false, ["clearwater"])[0];
    expect([hand.tier, hand.cautions]).toEqual(["Possible", ["Not updated since Aug 01, 2026"]]);
  });

  it("gives a state's list the limit of its refresh job", () => {
    const state = (p: Partial<Profile>) => scoreFlorida([prog({ id: "fl-1", places: undefined, level: undefined, _checked: "2026-11-20" })],
      { ...profile, ...p }, full("fl-1"))[0];
    expect(state({ state: "FL" }).cautions).toContain("Not updated since Nov 20, 2026"); // weekly: 10 days
    expect(state({ state: "CA" }).cautions).toContain("Not updated since Nov 20, 2026"); // daily: 3 days
    expect(state({ state: "NY" }).cautions).toEqual([]); // no refresh job: 14 days
  });
});

describe("a funder whose website says it isn't taking requests (N13)", () => {
  // The same records and expected rows tests/test_rank_more.py checks the Python scorer against.
  const fx = JSON.parse(readFileSync(new URL("../../tests/fixtures/closed-funders.json", import.meta.url), "utf8"));
  it("loses 30 and is held at Possible, never hidden, exactly as Python scores it", () => {
    const [y, m, d] = fx.profile.today.split("-").map(Number);
    const p: Profile = { ...profile, mission: fx.profile.mission, keywords: fx.profile.keywords, today: new Date(y, m - 1, d), state: undefined };
    const got = scoreFoundations(fx.records, p, fx.state, fx.cities, new Map(Object.entries(fx.semantic)))
      .map((s) => ({ id: s.rec.ein, score: s.score, tier: s.tier, reasons: s.reasons, cautions: s.cautions }));
    expect(got).toEqual(fx.expected);
  });
});

describe("rules checked against Python's rows (tests/fixtures/scoring-rules.json)", () => {
  const fx = JSON.parse(readFileSync(new URL("../../tests/fixtures/scoring-rules.json", import.meta.url), "utf8"));
  const [y, m, d] = fx.today.split("-").map(Number);
  const base: Profile = { ...profile, mission: fx.mission, today: new Date(y, m - 1, d) };
  type Row = { id: string; score: number; tier: string; reasons: string[]; cautions: string[] };
  const byId = (rows: Row[]) => [...rows].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  it("caps a regional funder that gives in another part of the state, unless it funded your places (N11)", () => {
    const rg = fx.regional;
    for (const run of rg.runs) {
      const p: Profile = { ...base, keywords: rg.keywords, state: rg.state, counties: run.counties };
      const got = scoreFoundations(rg.records, p, rg.state, rg.cities, new Map(Object.entries(rg.semantic)))
        .map((s) => ({ id: s.rec.ein, score: s.score, tier: s.tier, reasons: s.reasons, cautions: s.cautions }));
      expect(byId(got), `counties ${JSON.stringify(run.counties)}`).toEqual(run.expected);
    }
    const placed = Object.fromEntries(rg.runs[0].expected.map((e: Row) => [e.id, e]));
    expect(placed["20"].cautions).toContain("Gives in another part of Florida");
    expect(placed["21"].tier).toBe("Strong"); // hist.pl names Tampa
    expect(placed["22"].tier).toBe("Strong"); // a sample grant went to Tampa
  });

  it("holds a federal grant with no key word or related word at 34 (N12)", () => {
    const fed = fx.federal;
    for (const run of fed.runs) {
      const p: Profile = { ...base, keywords: run.keywords, state: fed.state };
      const got = scoreFederal(fed.records, p, new Map(Object.entries(fed.semantic)), base.today)
        .map((s) => ({ id: s.rec.id, score: s.score, tier: s.tier, reasons: s.reasons, cautions: s.cautions }));
      expect(byId(got), `key words ${JSON.stringify(run.keywords)}`).toEqual(run.expected);
    }
    expect(fx.federal.runs[0].expected.find((e: Row) => e.id === "2")).toMatchObject({ score: 34, tier: "Long shot" });
  });
});
