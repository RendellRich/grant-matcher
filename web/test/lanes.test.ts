// The free lanes (src/lanes.ts) and the honest cycle dates, on made-up records shaped like grantmatch/local.py's,
// and on the real hand-kept files.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { floridaEntry, profileNarrow, type Entry } from "../src/entries";
import { laneOf, myCounties } from "../src/lanes";
import { BLANK, type ProfileForm } from "../src/profile";
import { toProfile } from "../src/rank";
import { scoreFlorida, type FloridaRec } from "../src/score";
import { preview } from "../src/server/preview";

const NOW = new Date(2026, 11, 1, 12);
const COUNTIES = { Manatee: ["Bradenton", "Palmetto"], Sarasota: ["Sarasota", "Venice"], Leon: ["Tallahassee"] };
const form: ProfileForm = { ...BLANK, mission: "Reading tutoring for children and families", keywords: "children, families, youth, reading", state: "FL", cities: "Bradenton" };

function rec(id: string, kind: FloridaRec["entry_kind"], counties: string[], over: Partial<FloridaRec> = {}): FloridaRec {
  return {
    id: `local-${id}`, csfa: "", title: `Children and youth grants ${id}`, agency: `Funder ${id}`, objectives: "Programs for children, youth and families, including reading.",
    assistance: "Grant", applicant_types: "Nonprofit organizations", nonprofit_eligible: true, earmark: false, restrictions: "",
    application: "Apply on the funder's page.", award: "Up to $10,000.", deadlines: "Applications open and close on the dates shown.", contact: "", web: "https://example.org/apply",
    subjects: "Children; Youth; Families", fiscal_year: "", url: "https://example.org/apply", level: counties.length ? "County" : "State",
    area: counties.join(", ") || "all of Florida", places: counties.flatMap((c) => [c, ...(COUNTIES[c as keyof typeof COUNTIES] ?? [])]).map((p) => p.toLowerCase()),
    requires_501c3: true, opens: "2026-12-04", closes: "2027-01-15", rolling: false, checked: "2026-11-18", _checked: "2026-11-18",
    entry_kind: kind, counties, ...over,
  } as FloridaRec;
}

// Shaped like what ETO sees: two Manatee county programs and a regional community foundation.
const MINE = [
  rec("manatee-childrens", "local", ["Manatee"], { opens: "2026-12-07", closes: "2027-01-29" }),
  rec("manatee-health", "local", ["Manatee"]),
  rec("regional-cf", "cf_cycle", ["Sarasota", "Manatee"], { level: "Community foundation", closes: null, opens: "2026-12-01" }),
];
const OTHERS = [
  rec("statewide", "local", []),
  rec("cdbg", "cdbg", ["Manatee"], { title: "CDBG children and youth grants", opens: null, closes: null }),
  rec("leon", "local", ["Leon"]),
  rec("catalog", undefined, [], { id: "state-123", level: undefined, entry_kind: undefined }),
];
const src = (records: FloridaRec[]) => ({
  fed: null, fdn: null, flState: "FL", counties: COUNTIES,
  fl: { records, vecs: { ids: [], dim: 384, data: new Float32Array(0) } },
});

describe("which listings stay free", () => {
  it("finds the person's counties from a city or a county name", () => {
    expect([...myCounties("Bradenton", COUNTIES)]).toEqual(["Manatee"]);
    expect([...myCounties("Manatee County", COUNTIES)]).toEqual(["Manatee"]);
    expect([...myCounties("", COUNTIES)]).toEqual([]);
  });
  it("decides one entry at a time", () => {
    const mine = new Set(["Manatee"]);
    expect(laneOf({ entryKind: "posted" }, mine)).toBe("everyone");
    expect(laneOf({ entryKind: "cf_cycle", counties: ["Leon"] }, mine)).toBe("account");
    expect(laneOf({ entryKind: "local", counties: ["Manatee"] }, mine)).toBe("account");
    expect(laneOf({ entryKind: "local", counties: ["Leon"] }, mine)).toBe("");
    expect(laneOf({ entryKind: "local", counties: [] }, mine)).toBe("facts");
    expect(laneOf({ entryKind: "local" }, mine)).toBe("facts");
    expect(laneOf({ entryKind: "cdbg", counties: ["Manatee"] }, mine)).toBe("facts");
    expect(laneOf({ nc: true }, mine)).toBe("account"); // no bar_type yet
    expect(laneOf({ nc: true, barType: "licence" }, mine)).toBe("account");
    expect(laneOf({ nc: true, barType: "terms" }, mine)).toBe("");
    expect(laneOf({}, mine)).toBe("");
  });
  // take = 0: nothing is inside the plan's limit, so only the lanes can show.
  it("shows a free account both county programs and the regional foundation in full, outside every locked count", () => {
    const pv = preview(form, src([...MINE, ...OTHERS]), null, NOW, 0, true);
    const shown = new Map((pv.lists.fl ?? []).map((e) => [e.key, e]));
    for (const r of MINE) {
      const e = shown.get(`fl:${r.id}`)!;
      expect(e, r.id).toBeDefined();
      expect(e.factsOnly).toBeUndefined();
      expect(e.rows?.some((x) => x.label === "How to apply")).toBe(true);
    }
    const locked = pv.counts.fl!.strong + pv.counts.fl!.possible - shown.size;
    const lockedKeys = scoreFlorida([...MINE, ...OTHERS], toProfile(form, NOW), null, false, ["Bradenton"])
      .filter((s) => s.tier !== "Long shot").map((s) => `fl:${s.rec.id}`).filter((k) => !shown.has(k));
    expect(locked).toBe(lockedKeys.length);
    for (const r of MINE) expect(lockedKeys).not.toContain(`fl:${r.id}`);
  });
  it("gives statewide and CDBG listings their facts and apply link only", () => {
    const pv = preview(form, src([...MINE, ...OTHERS]), null, NOW, 0, true);
    for (const key of ["fl:local-statewide", "fl:local-cdbg"]) {
      const e = pv.lists.fl!.find((x) => x.key === key)!;
      expect(e.factsOnly).toBe(true);
      expect(e.url).toBe("https://example.org/apply");
      expect(e.facts[0]).toMatch(/^Funder /);
      expect(e.ready?.length).toBeGreaterThan(0);
      expect(e.checked).toBeDefined();
      expect(e.fits).toEqual([]);
      expect(e.fit?.why ?? []).toEqual([]);
      expect(e.rows?.map((r) => r.label)).toEqual(["Deadlines", "Source"]);
    }
    expect(pv.lists.fl!.map((e) => e.key)).not.toContain("fl:state-123");
  });
  it("leaves a visitor's preview as it was", () => {
    const pv = preview(form, src([...MINE, ...OTHERS]), null, NOW);
    expect(pv.lists.fl).toHaveLength(3);
    expect(pv.lists.fl!.some((e) => e.factsOnly)).toBe(false);
  });
});

describe("honest cycle dates", () => {
  const entry = (r: FloridaRec): Entry => floridaEntry(scoreFlorida([r], toProfile(form, NOW), null, false, [])[0], true, toProfile(form, NOW));
  const cf = (over: Partial<FloridaRec>) => rec("cf", "cf_cycle", ["Manatee"], { level: "Community foundation", opens: null, ...over });
  it("hides a foundation cycle from its closing day", () => {
    const kept = (closes: string) => profileNarrow([entry(cf({ closes }))], BLANK, NOW);
    expect(kept("2026-12-02").entries).toHaveLength(1);
    expect(kept("2026-12-01")).toEqual({ entries: [], hidden: 0 });
    expect(kept("2026-11-30").entries).toEqual([]);
  });
  it("says when dates aren't posted, with no estimate, and labels the day it was checked", () => {
    const e = entry(cf({ closes: null, deadlines: "No dates are posted yet." }));
    expect(e.side).toBe("Dates not posted. See their site");
    expect(e.ready?.find((c) => c.key === "open")?.label).toBe("Dates not posted");
    expect(e.entryKind).toBe("cf_cycle");
    expect(entry(cf({ closes: null, deadlines: "Due April 1 and September 1 each year." })).side).toBe("See Deadlines");
  });
  it("goes by the US Eastern day, not the server's UTC day", () => {
    const evening = new Date(Date.UTC(2026, 11, 1, 2)); // still November 30 in New York
    expect(profileNarrow([entry(cf({ closes: "2026-12-01" }))], BLANK, evening).entries).toHaveLength(1);
  });
  it("never counts an undated CDBG listing as open", () => {
    const e = entry(rec("cdbg", "cdbg", ["Manatee"], { opens: null, closes: null }));
    expect(profileNarrow([e], { ...BLANK, timing: "open", include_rolling: true }, NOW).entries).toEqual([]);
  });
  // The pipeline: every hand-kept file through the same entry and filter steps the page and the preview use.
  it("shows no foundation cycle on or past its closing day, in any state's file", () => {
    const dir = new URL("../../data/", import.meta.url);
    const cycles = readdirSync(dir).filter((f) => /^local-[A-Z]{2}\.json$/.test(f))
      .flatMap((f) => (JSON.parse(readFileSync(new URL(f, dir), "utf8")).programs as (FloridaRec & { slug: string })[]))
      .filter((p) => p.level === "Community foundation");
    expect(cycles.length).toBeGreaterThan(100);
    const entries = cycles.map((p, i) => entry(cf({ id: `local-${i}`, title: p.title, opens: p.opens ?? null, closes: p.closes ?? null })));
    const shown = profileNarrow(entries, BLANK, NOW).entries!;
    expect(shown.filter((e) => e.closes && e.closes <= "2026-12-01")).toEqual([]);
    expect(shown.length).toBeLessThan(entries.length);
  });
});
