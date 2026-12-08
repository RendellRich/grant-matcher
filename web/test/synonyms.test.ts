// Synonyms for key words. The cases are the same file Python's tests read (tests/fixtures/synonyms.json), so the
// browser and grantmatch/match.py must give the same answers.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import SYNONYMS from "../src/synonyms.json";
import { keywordHits, keywordMatches, keywordScan, scoreFederal, scoreFlorida, stemOf, synonymsOf, type FederalRec, type FloridaRec, type Profile } from "../src/score";

interface MatchCase { name: string; keywords: string[]; text: string; exact: string[]; related: string[][] }
interface Scenario { keywords: string[]; sim: number; records: { id: string; title: string; description: string }[];
  expected: { id: string; score: number; reasons: string[] }[] }
interface Fixture { matches: MatchCase[]; false_texts: { keywords: string[]; text: string }[]; federal: Scenario; federal_group: Scenario }
const fixture = JSON.parse(readFileSync(new URL("../../tests/fixtures/synonyms.json", import.meta.url), "utf8")) as Fixture;

describe("shared match cases", () => {
  it.each(fixture.matches)("$name", (c) => {
    expect(keywordMatches(c.keywords, c.text)).toEqual({ exact: c.exact, related: c.related });
  });
});

describe("the group file", () => {
  it("is a reviewable size, with no repeated or very short terms", () => {
    const seen = new Set<string>();
    expect(SYNONYMS.groups.length).toBeGreaterThanOrEqual(60);
    expect(SYNONYMS.groups.length).toBeLessThanOrEqual(150);
    for (const g of SYNONYMS.groups) {
      expect(g.terms.length, g.topic).toBeGreaterThanOrEqual(3);
      for (const t of g.terms) {
        expect(t.length, t).toBeGreaterThanOrEqual(3);
        expect(seen.has(stemOf(t)), `${t} appears twice`).toBe(false);
        expect(/[–—]/.test(t)).toBe(false);
        seen.add(stemOf(t));
      }
    }
  });

  it("holds the pairs Ren approved, both ways", () => {
    for (const words of [["dyslexia", "literacy", "reading"], ["after-school", "out-of-school time", "youth development"],
      ["food pantry", "food insecurity", "hunger"], ["autism", "developmental disabilities", "special needs"],
      ["seniors", "older adults", "aging"], ["mental health", "behavioral health"]]) {
      for (const a of words) for (const b of words) if (a !== b) expect(synonymsOf(a), `${a} to ${b}`).toContain(b);
    }
  });

  it("is symmetric", () => {
    for (const g of SYNONYMS.groups) for (const a of g.terms) for (const b of g.terms) {
      if (stemOf(a) !== stemOf(b)) expect(synonymsOf(a), `${a} to ${b}`).toContain(b.toLowerCase());
    }
  });
});

describe("generic words", () => {
  it.each(fixture.false_texts)("$text makes no related hit", (c) => {
    expect(keywordMatches(c.keywords, c.text)).toEqual({ exact: [], related: [] });
  });
});

describe("scoring", () => {
  const scoreCase = (c: Scenario) => {
    const profile: Profile = {
      mission: "Reading help.", keywords: c.keywords, has501c3: "Yes", budgetBand: "$50k to $250k", canCostShare: false,
      categories: [], includeForecasted: true, minDaysLeft: 14, today: new Date(2026, 10, 13),
    };
    const records = c.records.map((r): FederalRec => ({
      id: r.id, number: "X-1", title: r.title, agency_code: "ED", agency: "Department of Education", status: "posted",
      close_date: "2027-03-01", award_ceiling: 100000, award_floor: null, cost_sharing: false, applicant_types: ["12"],
      categories: ["ED"], category_labels: ["Education"], description: r.description, eligibility_text: "",
      url: "https://example.org/" + r.id,
    }));
    return scoreFederal(records, profile, new Map(records.map((r) => [r.id, c.sim])), new Date(2026, 10, 13));
  };

  it.each([["federal"], ["federal_group"]] as const)("scores each record in %s the way Python does", (name) => {
    const scored = scoreCase(fixture[name]);
    for (const want of fixture[name].expected) {
      const got = scored.find((s) => s.rec.id === want.id)!;
      expect({ score: got.score, reasons: got.reasons }, want.id).toEqual({ score: want.score, reasons: want.reasons });
    }
  });

  it("gives a related word half the credit of an exact one, and an exact hit still ranks first", () => {
    const scored = scoreCase(fixture.federal);
    const by = (id: string) => scored.find((s) => s.rec.id === id)!.score;
    expect(by("related") * 2).toBe(by("exact"));
    expect(scored.map((s) => s.rec.id)).toEqual(["exact", "related", "none"]);
  });

  it("gives three key words of one group a single related credit, no more than half of one exact hit", () => {
    const scored = scoreCase(fixture.federal_group);
    const by = (id: string) => scored.find((s) => s.rec.id === id)!.score;
    expect(by("related")).toBeGreaterThan(0);
    expect(by("related")).toBeLessThanOrEqual(by("a") / 2);
  });

  it("leaves exact matching alone", () => {
    expect(keywordHits(["tutors", "ADHD", "art"], "Tutoring for adhd; partners")).toEqual(["tutors", "ADHD"]);
  });

  it("finds in one scan what keywordHits finds, short stems inside longer ones included", () => {
    const kws = ["math", "mathematics", "after-school", "school", "Arts", "art", "c++", "#metoo", "-led", " ", "tutors", "ADHD", "children's", "math"];
    const scan = keywordScan(kws);
    const texts = ["Mathematics and after-school arts", "c++ club, #MeToo; peer-led", "math", "aftermath of the storm",
      "schoolhouse tutoring for adhd", "children's museum", "a#metoo", ""];
    for (const t of texts) expect(kws.filter((_, j) => scan(t.toLowerCase())[j]).map((k) => k.trim()), t).toEqual(keywordHits(kws, t));
    expect(scan("mathematics after-school")).toEqual([true, true, true, true, false, false, false, false, false, false, false, false, false, true]);
  });
});

describe("state programs", () => {
  it("say related words after the exact ones and before eligibility, as Python does", () => {
    const profile: Profile = {
      mission: "Reading help.", keywords: ["dyslexia"], has501c3: "Yes", budgetBand: "$50k to $250k", canCostShare: false,
      categories: [], includeForecasted: true, minDaysLeft: 14, today: new Date(2026, 10, 13),
    };
    const prog = {
      id: "fl-1", csfa: "", title: "Literacy Grant", agency: "A", objectives: "Reading for children.", assistance: "Grant",
      applicant_types: "Nonprofits.", nonprofit_eligible: true, earmark: false, restrictions: "", application: "Apply online.",
      award: "", deadlines: "", contact: "", web: "", subjects: "", url: "https://example.org/a", status: "active",
    } as FloridaRec;
    const out = scoreFlorida([prog], profile, new Map([["fl-1", 0.4]]));
    expect(out[0].reasons.slice(0, 2)).toEqual(["Uses related words for dyslexia", "Open to nonprofits"]);
  });
});
