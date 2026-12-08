// The search function's preview (src/server/preview.ts): what a visitor sees before making an account.
import { existsSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { BLANK, type ProfileForm } from "../src/profile";
import { rankAll } from "../src/rank";
import { profileNarrow } from "../src/entries";
import { FREE_SIZE, preview, PREVIEW_SIZE, searchSignature, shownSources } from "../src/server/preview";
import { decodeF16 } from "../src/vectors";
import { matchesShown } from "../src/lanes";
import { lockHeading } from "../src/plancopy";

describe("the search signature", () => {
  const form: ProfileForm = { ...BLANK, mission: "Synthetic literacy", keywords: "reading", categories: ["ED", "HU"] };
  it("ignores refinements, so changing them never counts as a new search", () => {
    const refined = { ...form, min_days_left: 30, include_forecasted: false, ask_max: "5000", hide: ["declined"], timing: "open" as const };
    expect(searchSignature(refined)).toBe(searchSignature(form));
    expect(searchSignature({ ...form, categories: ["HU", "ED"] })).toBe(searchSignature(form));
  });
  it("changes with what is searched for", () => {
    expect(searchSignature({ ...form, mission: "Synthetic food pantry" })).not.toBe(searchSignature(form));
    expect(searchSignature({ ...form, state: "CA" })).not.toBe(searchSignature(form));
    expect(searchSignature({ ...form, focus_areas: ["animals"] })).not.toBe(searchSignature(form));
  });
  it("follows the profile's funder choices", () => {
    expect(shownSources(BLANK, true)).toEqual(["fed", "fdn", "acc", "fl"]);
    expect(shownSources({ ...BLANK, funder_types: ["federal"] }, true)).toEqual(["fed"]);
    expect(shownSources(BLANK, false)).toEqual(["fed", "fdn", "acc"]);
  });
  it("shows nothing for an empty profile", () => {
    expect(preview(BLANK, { fed: null, fdn: null, fl: null, counties: null }, null)).toEqual({ counts: {}, source: null, lists: {} });
  });
});

const DIR = new URL("../test-data/", import.meta.url);
const have = ["federal.json.gz", "florida.json.gz", "foundations-FL.json.gz", "examples.json"].every((f) => existsSync(new URL(f, DIR)));
function load(name: string) {
  const payload = JSON.parse(gunzipSync(readFileSync(new URL(`${name}.json.gz`, DIR))).toString("utf8"));
  const raw = readFileSync(new URL(`${name}.f16`, DIR));
  return { records: payload.records, vecs: decodeF16(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer, payload.vec_ids, payload.dim) };
}

describe.skipIf(!have)("on the test data", () => {
  const src = have ? {
    fed: load("federal"), fl: load("florida"), fdn: load("foundations-FL"), flState: "FL",
    counties: existsSync(new URL("counties-FL.json", DIR)) ? JSON.parse(readFileSync(new URL("counties-FL.json", DIR), "utf8")) : null,
  } : null;
  const examples = have ? JSON.parse(readFileSync(new URL("examples.json", DIR), "utf8")) : {};
  const now = new Date(2026, 10, 19);
  // Runs the first three examples (examples.test.ts runs them all once). Ranks the full page once per example, filters each
  // list once, and checks both previews against that. A correctness check, not a speed budget.
  it("counts and shows the same matches the full page ranks first", () => {
    for (const ex of ["literacy", "food", "arts"].map((k) => examples[k]) as { mission: string; keywords: string; categories: string[]; state: string; cities: string; vector: number[] }[]) {
      const f: ProfileForm = { ...BLANK, mission: ex.mission, keywords: ex.keywords, categories: ex.categories, state: ex.state, cities: ex.cities };
      const full = rankAll(f, src!, ex.vector, now);
      const page = Object.fromEntries((["fed", "fdn", "acc", "fl"] as const).map((k) => [k, profileNarrow(full[k], f, now).entries ?? []]));
      const pv = preview(f, src!, ex.vector, now);
      for (const k of ["fed", "fdn", "fl"] as const) {
        const kept = page[k];
        expect(pv.counts[k]).toEqual({ strong: kept.filter((e) => e.tier === "Strong").length, possible: kept.filter((e) => e.tier === "Possible").length });
      }
      expect(pv.source).not.toBeNull();
      expect(Object.keys(pv.lists)).toEqual([pv.source]);
      const top = page[pv.source!].slice(0, PREVIEW_SIZE);
      expect(pv.lists[pv.source!]!.map((e) => e.key)).toEqual(top.map((e) => e.key));
      expect(pv.lists[pv.source!]).toEqual(top);
      // a free account: the top ten in every source that has a match
      const free = preview(f, src!, ex.vector, now, FREE_SIZE, true);
      expect(free.counts).toEqual(pv.counts);
      for (const k of ["fed", "fdn", "fl"] as const) {
        const kept = page[k].filter((e) => e.tier !== "Long shot");
        // Past the top ten, only free-lane listings follow (lanes.test.ts): hand-kept ones, in full or as facts.
        if (kept.length) {
          expect(free.lists[k]!.slice(0, FREE_SIZE)).toEqual(kept.slice(0, FREE_SIZE));
          expect(free.lists[k]!.slice(FREE_SIZE).every((e) => e.entryKind)).toBe(true);
        }
        else expect(free.lists[k]).toBeUndefined();
      }
    }
  }, 20_000);
  it("shows a free account every program for its own county, long shots too, without counting them", () => {
    const ex = examples.food as { mission: string; keywords: string; categories: string[]; vector: number[] };
    const f: ProfileForm = { ...BLANK, mission: ex.mission, keywords: ex.keywords, categories: ex.categories, state: "FL", cities: "Clearwater" };
    const page = profileNarrow(rankAll(f, src!, ex.vector, now).fl, f, now).entries ?? [];
    const mine = page.filter((e) => e.counties?.includes("Pinellas"));
    expect(mine.some((e) => e.tier === "Long shot"), "an off-topic Pinellas program keeps its honest score").toBe(true);
    const free = preview(f, src!, ex.vector, now, FREE_SIZE, true);
    expect(free.lists.fl!.map((e) => e.key)).toEqual(expect.arrayContaining(mine.map((e) => e.key)));
    // The only long shots shown are the account's own-county programs, and the counts are strong and possible matches only.
    expect(free.lists.fl!.filter((e) => e.tier === "Long shot").every((e) => e.counties?.includes("Pinellas"))).toBe(true);
    expect(free.counts.fl!.strong + free.counts.fl!.possible).toBe(page.filter((e) => e.tier !== "Long shot").length);
    // A visitor never sees a long shot.
    const visitor = preview(f, src!, ex.vector, now);
    expect(Object.values(visitor.lists).flat().some((e) => e!.tier === "Long shot")).toBe(false);
  });
  it("gives a free account its own-county programs even when the state has no strong or possible match", () => {
    if (!existsSync(new URL("programs-KY.json.gz", DIR))) return;
    const ky = { ...src!, fl: load("programs-KY"), flState: "KY", fdn: null,
      counties: JSON.parse(readFileSync(new URL("counties-KY.json", DIR), "utf8")) };
    const ex = examples.food as { mission: string; keywords: string; categories: string[]; vector: number[] };
    const f: ProfileForm = { ...BLANK, mission: ex.mission, keywords: ex.keywords, categories: ex.categories, state: "KY", cities: "Owsley County" };
    const free = preview(f, ky, ex.vector, now, FREE_SIZE, true);
    const mine = (free.lists.fl ?? []).filter((e) => e.counties?.includes("Owsley"));
    expect(mine.length, "an Owsley County program is listed").toBeGreaterThan(0);
    expect(free.counts.fl!.strong + free.counts.fl!.possible).toBe((free.lists.fl ?? []).filter((e) => e.tier !== "Long shot").length);
    expect(preview(f, ky, ex.vector, now).lists.fl ?? []).toEqual([]);
  });
  it("never meters an own-county long shot, lists it after the matches and leaves it out of the lock heading", () => {
    const ex = examples.food as { mission: string; keywords: string; categories: string[]; vector: number[] };
    // A profile almost nothing fits (no key word hits, the food meaning turned around): 9 matches, then the own-county long
    // shots. A take of 20 puts every one of them, the city CDBG calls too, inside the metered slots.
    const f: ProfileForm = { ...BLANK, mission: "Synthetic beekeeping club", keywords: "beekeeping", categories: ex.categories, state: "FL", cities: "Clearwater" };
    const take = 20;
    const free = preview(f, src!, ex.vector.map((x) => -x), now, take, true, new Set()); // the meter on, nothing opened yet
    const fl = free.lists.fl!;
    const matches = matchesShown(fl);
    const first = fl.findIndex((e) => e.tier === "Long shot");
    expect(free.counts.fl!.strong + free.counts.fl!.possible).toBeLessThan(FREE_SIZE);
    expect(first).toBeGreaterThanOrEqual(0);
    expect(fl.length).toBeLessThanOrEqual(take);
    expect(fl.slice(first).every((e) => e.tier === "Long shot"), "matches come first").toBe(true);
    const shots = fl.slice(first);
    expect(shots.some((e) => e.entryKind === "cdbg"), "a city CDBG call, whose lane is facts").toBe(true);
    expect(shots.filter((e) => e.closed)).toEqual([]);
    expect([...free.withheld!.values()].filter((e) => e.tier === "Long shot")).toEqual([]);
    // The lock card says how many matches the list shows, not how many entries.
    const c = free.counts.fl!;
    expect(lockHeading(c.strong, c.possible, ["program", "programs"], matches)).toMatch(new RegExp(`This list shows ${matches}\.$|more worth a look\.$`));
    const app = readFileSync(new URL("../src/app.tsx", import.meta.url), "utf8");
    expect(app).toContain("lockHeading(c.strong, c.possible, [NOUN[k][2], NOUN[k][1]], matches)");
    expect(app).toContain("lockCard(k, more, matches)");
  });
  it("ranks the same from the slim copy the search function reads", () => {
    if (!existsSync(new URL("foundations-FL.slim.json.gz", DIR))) return;
    const slimPayload = JSON.parse(gunzipSync(readFileSync(new URL("foundations-FL.slim.json.gz", DIR))).toString("utf8"));
    const slim = { ...src!, fdn: { records: slimPayload.records, vecs: src!.fdn.vecs } };
    for (const ex of ["literacy", "food", "arts"].map((k) => examples[k]) as { mission: string; keywords: string; categories: string[]; state: string; cities: string; vector: number[] }[]) {
      const f: ProfileForm = { ...BLANK, mission: ex.mission, keywords: ex.keywords, categories: ex.categories, state: ex.state, cities: ex.cities };
      expect(preview(f, slim, ex.vector, now)).toEqual(preview(f, src!, ex.vector, now));
    }
  });
});
