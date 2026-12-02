// The "Start from an example" profiles (grantmatch/export_web.py EXAMPLES, written to examples.json): each one loads into the
// form with answers the page accepts, and returns real matches on the exported data. Python checks the made-up text
// (tests/test_examples.py). Without the export (`python -m grantmatch.export_web web/test-data --local`) the data tests skip.
import { existsSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import type { Example } from "../src/data";
import { exampleForm, exampleGroups } from "../src/form";
import { ORG_TYPES, parseProfile, STATES } from "../src/profile";
import { rankAll } from "../src/rank";
import { BUDGET_BANDS, CATEGORY_NAMES } from "../src/score";
import { decodeF16 } from "../src/vectors";

const DIR = new URL("../test-data/", import.meta.url);
const have = ["federal.json.gz", "florida.json.gz", "foundations-FL.json.gz", "examples.json"].every((f) => existsSync(new URL(f, DIR)));
function load(name: string) {
  const payload = JSON.parse(gunzipSync(readFileSync(new URL(`${name}.json.gz`, DIR))).toString("utf8"));
  const raw = readFileSync(new URL(`${name}.f16`, DIR));
  return { records: payload.records, vecs: decodeF16(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer, payload.vec_ids, payload.dim) };
}

// Each example must return at least this many Strong matches and this many Strong or Possible ones across the three lists
// for Florida, and at least MIN_ON_TOPIC of those must name one of its key words that is not a generic word. The survey
// (docs/example-profiles-survey.md) measured 7 to 35 Strong, 128 to 310 Strong or Possible and 32 to 118 on topic on 2026-12-02;
// these are floors, low enough that a data refresh does not trip them. The size floors alone cannot tell a broken example from a
// good one (made-up words still rank 150 funders on size and place), so the on-topic floor is the one that catches it.
const MIN_STRONG = 2;
const MIN_MATCHES = 40;
const MIN_ON_TOPIC = 10;
/** Words that say who is served or how, not what the work is: a match that names only these is not on topic. */
const GENERIC = new Set(["families", "family", "youth", "children", "child", "students", "student", "community", "communities", "volunteers",
  "volunteer", "low-income", "training", "adults", "neighborhood", "neighborhoods", "teens", "parents", "residents", "education",
  "young adults", "school", "elementary", "after school", "start-up", "workshops", "outreach", "leadership"]);
const MENTION = /^(Mentions |Past grants mention )/;
/** The key words a match's "why it fits" says it names. */
const mentioned = (e: { fits: string[] }) => (e.fits.find((f) => MENTION.test(f))?.replace(MENTION, "").split(",") ?? []).map((w) => w.trim().toLowerCase());
const onTopic = (list: { tier: string; fits: string[] }[]) => list.filter((e) => e.tier !== "Long shot" && mentioned(e).some((w) => !GENERIC.has(w))).length;

describe("grouping and the form", () => {
  const ex = (group: string, extra: Partial<Example> = {}): Example => ({
    label: "L", group, org_type: "youth", mission: "m", keywords: "k", categories: ["ED"], state: "FL", cities: "", vector: [], ...extra,
  });
  it("lists the examples under their headings in the data's order", () => {
    const groups = exampleGroups({ a: ex("One"), b: ex("Two"), c: ex("One") });
    expect(groups.map(([g, items]) => [g, items.map(([k]) => k)])).toEqual([["One", ["a", "c"]], ["Two", ["b"]]]);
  });
  it("sets the who-you-are answers an example names, and leaves the usual ones otherwise", () => {
    const plain = exampleForm(ex("One"));
    expect(plain).toMatchObject({ has_501c3: "Yes", fiscal_sponsor: false, year_founded: "", budget_band: "$50k to $250k" });
    const sponsored = exampleForm(ex("One", { has_501c3: "No", fiscal_sponsor: true, year_founded: "2024", budget_band: "Under $10k" }));
    expect(sponsored).toMatchObject({ has_501c3: "No", fiscal_sponsor: true, year_founded: "2024", budget_band: "Under $10k" });
  });
});

describe.skipIf(!have)("every example on the test data", () => {
  const examples: Record<string, Example> = have ? JSON.parse(readFileSync(new URL("examples.json", DIR), "utf8")) : {};
  const src = have ? {
    fed: load("federal"), fl: load("florida"), fdn: load("foundations-FL"), flState: "FL",
    counties: existsSync(new URL("counties-FL.json", DIR)) ? JSON.parse(readFileSync(new URL("counties-FL.json", DIR), "utf8")) : null,
  } : null;
  const now = new Date(2026, 10, 17);

  it("keeps the first three keys, with the default first and the buttons on the three", () => {
    expect(Object.keys(examples)[0]).toBe("literacy");
    expect(Object.entries(examples).filter(([, e]) => e.chip).map(([k]) => k)).toEqual(["literacy", "food", "arts"]);
    expect(Object.keys(examples).length).toBeGreaterThanOrEqual(28);
  });

  it("fills the form with valid answers that survive saving and loading a profile file", () => {
    for (const [key, e] of Object.entries(examples)) {
      const f = exampleForm(e);
      expect(ORG_TYPES.some((t) => t.id === e.org_type), key).toBe(true);
      expect(STATES, key).toContain(e.state);
      expect(e.categories.length && e.categories.every((c) => c in CATEGORY_NAMES), key).toBe(true);
      expect(e.mission.trim() && e.keywords.trim() && e.group.trim() && e.label.trim(), key).toBeTruthy();
      expect(f.budget_band in BUDGET_BANDS, key).toBe(true);
      expect(e.vector, key).toHaveLength(384);
      expect(Math.hypot(...e.vector), key).toBeCloseTo(1, 3);
      expect(parseProfile(JSON.stringify(f)), key).toEqual(f);
    }
  });

  it(`returns at least ${MIN_STRONG} strong, ${MIN_MATCHES} strong or possible and ${MIN_ON_TOPIC} on-topic matches each`, () => {
    for (const [key, e] of Object.entries(examples)) {
      const r = rankAll(exampleForm(e), src!, e.vector, now);
      const all = [r.fed, r.fdn, r.acc, r.fl].flatMap((l) => l ?? []);
      const strong = all.filter((x) => x.tier === "Strong").length, ok = all.filter((x) => x.tier !== "Long shot").length;
      expect(strong, `${key}: strong`).toBeGreaterThanOrEqual(MIN_STRONG);
      expect(ok, `${key}: strong or possible`).toBeGreaterThanOrEqual(MIN_MATCHES);
      expect(onTopic(all), `${key}: matches naming a key word that is not generic`).toBeGreaterThanOrEqual(MIN_ON_TOPIC);
    }
  }, 120_000);

  it("would catch an example whose words find nothing", () => {
    // Nonsense text with a real vector still ranks plenty of funders (size and place score on their own), but none on topic.
    const nonsense = { ...exampleForm(examples.literacy), mission: "purple dishwashers for submarine pigeons", keywords: "qwerty, zxcvb, plugh" };
    const r = rankAll(nonsense, src!, examples.literacy.vector, now);
    const all = [r.fed, r.fdn, r.acc, r.fl].flatMap((l) => l ?? []);
    expect(all.filter((x) => x.tier !== "Long shot").length).toBeGreaterThanOrEqual(MIN_MATCHES);
    expect(onTopic(all)).toBeLessThan(MIN_ON_TOPIC);
  });
});
