// Where one funder's listed grants went, by county, and the "Gave near you" order for Funders to approach. A grant
// record names a city, not a county, so each city is matched to its county (or counties) by the same city-to-county
// table the county map and the "Gave in" filter use (townIndex). That is an inference, so every number here is
// shown as approximate. Nothing here is scored, and nothing changes a score, a fit rule or a prospect rule.
import { fold } from "./funders";
import { townIndex } from "./placefilter";
import type { FoundationRec } from "./score";

export interface GivingPlaces {
  /** Per county: how many listed grants went to a city in it, and whether any of those cities sits in more than one county. */
  counties: Map<string, { n: number; split: boolean }>;
  /** Listed grants that went to this state at all. */
  inState: number;
  /** Listed grants in this state whose city matched no county, so they are not on the map. */
  unplaced: number;
}

type Grants = Pick<FoundationRec, "sample_grants">;

export function givingPlaces(r: Grants, state: string, index: Map<string, string[]>): GivingPlaces {
  const counties = new Map<string, { n: number; split: boolean }>();
  let inState = 0, unplaced = 0;
  for (const g of r.sample_grants ?? []) {
    if (!g || g.state !== state) continue;
    inState++;
    const hit = index.get(fold(g.city ?? ""));
    if (!hit?.length) { unplaced++; continue; }
    for (const c of hit) {
      const cur = counties.get(c) ?? { n: 0, split: false };
      cur.n++;
      if (hit.length > 1) cur.split = true;
      counties.set(c, cur);
    }
  }
  return { counties, inState, unplaced };
}

/** How many of its listed grants went to one of `mine` (a grant counts once, however many of those counties its city is in). */
export function gaveInMine(r: Grants, state: string, index: Map<string, string[]>, mine: Set<string>): number {
  if (!mine.size) return 0;
  let n = 0;
  for (const g of r.sample_grants ?? []) {
    if (!g || g.state !== state) continue;
    if (index.get(fold(g.city ?? ""))?.some((c) => mine.has(c))) n++;
  }
  return n;
}

/** "Gave near you": most listed grants to the profile's counties, then most to its state, then the order it came in
 *  (the fit order). Returns a new array; the input is not changed. */
export function sortGaveNear<T extends { rec: Grants }>(items: T[], state: string, counties: Record<string, string[]> | null | undefined,
                                                       mine: Set<string>): T[] {
  const index = townIndex(counties ?? {});
  const keyed = items.map((x, i) => ({
    x, i,
    here: gaveInMine(x.rec, state, index, mine),
    inState: (x.rec.sample_grants ?? []).filter((g) => g && g.state === state).length,
  }));
  keyed.sort((a, b) => (b.here - a.here) || (b.inState - a.inState) || (a.i - b.i));
  return keyed.map((k) => k.x);
}
