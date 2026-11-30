// The county map's counts and the small live parts of the results page (live.tsx, placefilter.ts countsByCounty).
// They draw what the filters already work out and must never disagree with them.
import { existsSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { countsByCounty, foundationsByCounty } from "../src/placefilter";
import { daysLeft, profileCounties } from "../src/live";
import type { FoundationRec } from "../src/score";

const counties = { Manatee: ["Bradenton", "Palmetto", "Longboat Key"], Sarasota: ["Sarasota", "Venice", "Longboat Key"], Pinellas: ["St. Petersburg", "Clearwater"] };

function rec(ein: string, p: Partial<FoundationRec>): FoundationRec {
  return {
    ein, name: ein, city: "", state: "FL", tax_year: "2024", preselected_only: false, grant_count: 3, grant_median: 5000,
    grants_total: 15000, recipient_states: { FL: 3 }, top_purposes: [], sample_grants: [], url: "", ...p,
  } as FoundationRec;
}

describe("the county map's counts", () => {
  const recs = [
    rec("1", { city: "BRADENTON" }),
    rec("2", { city: "Tampa", sample_grants: [{ to: "x", city: "Longboat Key", state: "FL", amount: 1, purpose: "" } as never] }),
    rec("3", { city: "Miami", hist: { y: [2023, 2024], n: [1, 2], pl: { clearwater: 2024 } } }),
    rec("4", { city: "Venice", state: "NY" }), // based in another state's Venice: not on record here
    rec("5", { city: "Orlando", _corp: { company: "Co", places: ["sarasota county"] } as never }),
    rec("6", { city: "Bradenton" }), // not in the list on screen
  ];
  const keys = new Set(["fdn:1", "fdn:2", "fdn:3", "fdn:4", "fdn:5"]);
  it("counts each listed foundation in every county it has an address, a listed grant or a funded place in", () => {
    const c = countsByCounty(recs, keys, "FL", counties);
    expect(Object.fromEntries(c)).toEqual({ Manatee: 2, Sarasota: 2, Pinellas: 1 });
  });
  it("gives each county the same number its \"Gave in\" filter leaves", () => {
    const c = countsByCounty(recs, keys, "FL", counties);
    for (const [county, towns] of Object.entries(counties)) {
      const { outside, unrecorded } = foundationsByCounty(recs, "FL", county, towns);
      const kept = [...keys].filter((k) => !outside.has(k) && !unrecorded.has(k)).length;
      expect(c.get(county) ?? 0, county).toBe(kept);
    }
  });

  const DIR = new URL("../test-data/", import.meta.url);
  it.skipIf(!existsSync(new URL("foundations-FL.json.gz", DIR)) || !existsSync(new URL("counties-FL.json", DIR)))("agrees with the filter on the Florida test data", () => {
    const all: FoundationRec[] = JSON.parse(gunzipSync(readFileSync(new URL("foundations-FL.json.gz", DIR))).toString("utf8")).records;
    const fl: Record<string, string[]> = JSON.parse(readFileSync(new URL("counties-FL.json", DIR), "utf8"));
    const some = new Set(all.slice(0, 400).map((r) => `fdn:${r.ein}`));
    const c = countsByCounty(all, some, "FL", fl);
    for (const county of ["Hillsborough", "Miami-Dade", "Leon", "Liberty"]) {
      const { outside, unrecorded } = foundationsByCounty(all, "FL", county, fl[county]);
      expect(c.get(county) ?? 0, county).toBe([...some].filter((k) => !outside.has(k) && !unrecorded.has(k)).length);
    }
  });
});

describe("the profile's counties on the map", () => {
  it("takes counties named, with or without the word county, and the counties of named cities", () => {
    expect([...profileCounties("Manatee County, Clearwater", counties)].sort()).toEqual(["Manatee", "Pinellas"]);
    expect([...profileCounties("Longboat Key", counties)].sort()).toEqual(["Manatee", "Sarasota"]);
    expect(profileCounties("", counties).size).toBe(0);
    expect(profileCounties("Tampa", null).size).toBe(0);
  });
});

describe("the deadline countdown", () => {
  it("counts whole days from today to the deadline's day", () => {
    const today = new Date(2026, 10, 30, 15, 0);
    expect(daysLeft(new Date(2027, 0, 3).getTime(), today)).toBe(34);
    expect(daysLeft(new Date(2026, 10, 30).getTime(), today)).toBe(0);
    expect(daysLeft(new Date(2026, 10, 29).getTime(), today)).toBe(-1);
  });
});
