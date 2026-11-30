// One funder's county map and the "Gave near you" order (funderplaces.ts). Cities are matched to counties by the same
// table the county map uses, so the numbers are approximate and must agree with that table.
import { describe, expect, it } from "vitest";
import { gaveInMine, givingPlaces, sortGaveNear } from "../src/funderplaces";
import { townIndex } from "../src/placefilter";
import type { SampleGrant } from "../src/score";

const counties = { Manatee: ["Bradenton", "Palmetto", "Longboat Key"], Sarasota: ["Sarasota", "Venice", "Longboat Key"], Pinellas: ["St. Petersburg", "Clearwater"] };
const index = townIndex(counties);
const g = (city: string, state = "FL"): SampleGrant => ({ to: "X", city, state, purpose: "", amount: 1000 });
const item = (name: string, grants: SampleGrant[]) => ({ name, rec: { sample_grants: grants } });

describe("givingPlaces", () => {
  it("counts a funder's listed grants by county, in its own state only", () => {
    const p = givingPlaces({ sample_grants: [g("Bradenton"), g("Palmetto"), g("Venice"), g("Boston", "MA")] }, "FL", index);
    expect(p.counties.get("Manatee")).toEqual({ n: 2, split: false });
    expect(p.counties.get("Sarasota")).toEqual({ n: 1, split: false });
    expect(p.inState).toBe(3);
    expect(p.unplaced).toBe(0);
  });
  it("marks a city on a county line as split and counts it in both", () => {
    const p = givingPlaces({ sample_grants: [g("Longboat Key")] }, "FL", index);
    expect(p.counties.get("Manatee")).toEqual({ n: 1, split: true });
    expect(p.counties.get("Sarasota")).toEqual({ n: 1, split: true });
  });
  it("leaves a city with no county off the map and says how many", () => {
    const p = givingPlaces({ sample_grants: [g("Nowhere"), g("Clearwater")] }, "FL", index);
    expect(p.unplaced).toBe(1);
    expect(p.inState).toBe(2);
    expect([...p.counties.keys()]).toEqual(["Pinellas"]);
  });
  it("matches names the way the filters do (St. and Saint, case)", () => {
    expect(givingPlaces({ sample_grants: [g("SAINT PETERSBURG")] }, "FL", index).counties.get("Pinellas")?.n).toBe(1);
  });
});

describe("sortGaveNear", () => {
  const a = item("a", [g("Venice"), g("Venice"), g("Venice")]); // 3 in Sarasota
  const b = item("b", [g("Bradenton")]); // 1 in Manatee
  const c = item("c", [g("Clearwater"), g("Clearwater")]); // 2 in Pinellas, no match for Manatee
  const d = item("d", [g("Boston", "MA")]); // none in the state
  it("ranks by listed grants in the user's county, then the state, then the fit order", () => {
    const out = sortGaveNear([d, a, c, b], "FL", counties, new Set(["Manatee"]));
    expect(out.map((x) => x.name)).toEqual(["b", "a", "c", "d"]);
  });
  it("with no county, ranks by the state and keeps the fit order on ties", () => {
    const e = item("e", [g("Venice")]);
    const f = item("f", [g("Venice")]);
    expect(sortGaveNear([d, e, a, f], "FL", counties, new Set()).map((x) => x.name)).toEqual(["a", "e", "f", "d"]);
  });
  it("counts a grant once even when its city is in two of the user's counties", () => {
    const lbk = item("lbk", [g("Longboat Key")]);
    const two = item("two", [g("Bradenton"), g("Palmetto")]);
    expect(gaveInMine(lbk.rec, "FL", index, new Set(["Manatee", "Sarasota"]))).toBe(1);
    expect(sortGaveNear([lbk, two], "FL", counties, new Set(["Manatee", "Sarasota"])).map((x) => x.name)).toEqual(["two", "lbk"]);
  });
  it("does not change its input and survives missing county data", () => {
    const input = [d, a];
    sortGaveNear(input, "FL", null, new Set(["Manatee"]));
    expect(input.map((x) => x.name)).toEqual(["d", "a"]);
    expect(sortGaveNear(input, "FL", null, new Set()).map((x) => x.name)).toEqual(["a", "d"]);
  });
});
