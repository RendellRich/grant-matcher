// The cluster key and "Also listed under" the export's dedup writes (grantmatch/dedup.py). Both are display and identity only:
// no score, reason or caution reads them.
import { describe, expect, it } from "vitest";
import { lastChecked } from "../src/entries";
import { AlsoListed } from "../src/listed";
import { scoreFlorida, type FloridaRec, type Profile } from "../src/score";

const rec = (extra: Partial<FloridaRec> = {}): FloridaRec => ({
  id: "fl-1", csfa: "48.001", title: "Synthetic Reading Program", agency: "Sample Department",
  objectives: "Literacy programs for children.", assistance: "Grant", applicant_types: "Nonprofit organizations",
  nonprofit_eligible: true, earmark: false, restrictions: "", application: "Apply online.", award: "Not stated.",
  deadlines: "", contact: "", web: "", subjects: "", url: "https://example.org/a", ...extra,
});

const profile: Profile = {
  mission: "Free literacy tutoring for children.", keywords: ["literacy", "children"], has501c3: "Yes",
  budgetBand: "$50k to $250k", canCostShare: false, categories: [], includeForecasted: true, minDaysLeft: 14,
  today: new Date(2026, 10, 26), fiscalSponsor: false, delivery: "in_person", yearFounded: null, minorKeywords: [],
};

/** Every piece of text in a component's tree, in reading order, without a DOM. */
function words(node: unknown): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(words).join("");
  const v = node as { type?: unknown; props?: Record<string, unknown> };
  return typeof v.type === "string" ? words(v.props?.children) : "";
}

describe("cluster key and also listed under", () => {
  it("puts the key and the distinct labels, in order, on the entry", () => {
    const got = lastChecked({
      cluster: "fed:0a1b2c3d4e5f",
      _also: [{ s: "Grants.gov forecast", k: "fed:2" }, { s: "Grants.gov forecast", k: "fed:3" }, { s: "Ohio programs", k: "st:oh-1" }],
    });
    expect(got).toEqual({ cluster: "fed:0a1b2c3d4e5f", listed: ["Grants.gov forecast", "Ohio programs"] });
    expect(lastChecked({})).toEqual({});
    expect(lastChecked({ _also: [] })).toEqual({});
  });

  it("is a line of the card a screen reader reads, and nothing when the grant is listed once", () => {
    expect(words(AlsoListed({ listed: ["Grants.gov forecast", "Ohio programs"] }))).toContain(", Also listed under Grants.gov forecast, Ohio programs");
    expect(AlsoListed({ listed: [] })).toBeNull();
    expect(AlsoListed({})).toBeNull();
  });

  it("never changes a score, reason or caution", () => {
    const plain = scoreFlorida([rec()], profile, null)[0];
    const stamped = scoreFlorida([rec({ cluster: "lnk:0a1b2c3d4e5f", _also: [{ s: "Ohio programs", k: "st:x" }] })], profile, null)[0];
    expect([stamped.score, stamped.tier, stamped.reasons, stamped.cautions]).toEqual([plain.score, plain.tier, plain.reasons, plain.cautions]);
  });
});
