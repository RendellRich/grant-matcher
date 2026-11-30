// A funder's own small county map, inside its details: the counties its listed grants went to, drawn with the same
// CountyMap as the Foundations tab (one tab stop, spatial arrows, a text line, a list version). The map is built
// only once the details are open, so a long list of funders costs nothing until someone asks.
import { useState } from "preact/hooks";
import { CountyMap, SPLIT_NOTE, type CountyShape } from "./live";
import { givingPlaces } from "./funderplaces";
import { countyPhrase, countyWord, townIndex } from "./placefilter";
import { readable } from "./funders";
import type { FoundationRec } from "./score";

const indexes = new WeakMap<object, Map<string, string[]>>();
/** The city-to-county table for a state's counties, built once per table. */
export function indexFor(counties: Record<string, string[]>): Map<string, string[]> {
  let i = indexes.get(counties);
  if (!i) { i = townIndex(counties); indexes.set(counties, i); }
  return i;
}

const n = (v: number) => v.toLocaleString("en-US");
const TOP = 4;

export function FunderPlaces(p: {
  rec: Pick<FoundationRec, "sample_grants">; name: string; uid: string; state: string; stateName: string;
  counties: Record<string, string[]> | null | undefined; shape: CountyShape | null | undefined; mine: Set<string>;
}) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState("");
  if (!p.counties || !p.shape) return null; // the state's county files didn't load: nothing honest to draw
  const g = open ? givingPlaces(p.rec, p.state, indexFor(p.counties)) : null;
  const word = countyWord(p.state);
  const ranked = g ? [...g.counties].sort((a, b) => (b[1].n - a[1].n) || readable(a[0]).localeCompare(readable(b[0]))) : [];
  return (
    <details class="fmap-d" onToggle={(ev) => setOpen((ev.currentTarget as HTMLDetailsElement).open)}>
      <summary>Where its listed grants went<span class="sr-only"> for {p.name}</span></summary>
      <div class="fmap-body">
        {!g ? null : !g.inState ? (
          <p class="quiet">None of its listed grants went to {p.stateName}, so there is nothing to map here.</p>
        ) : !ranked.length ? (
          <p class="quiet">{n(g.inState)} of its listed {g.inState === 1 ? "grant" : "grants"} went to {p.stateName}, but {g.inState === 1 ? "its city" : "their cities"} didn't match a {word} here.</p>
        ) : (
          <>
            <p class="fmap-say">
              Its listed grants in {p.stateName} went to {ranked.slice(0, TOP).map(([c, v], i) => (
                <span key={c}>{i ? ", " : ""}{countyPhrase(p.state, c)} ({n(v.n)})</span>
              ))}{ranked.length > TOP ? `, and ${n(ranked.length - TOP)} more` : ""}.{" "}
              <span class="quiet">Approximate: a grant lists a city, and each city is matched to its {word}.
              {[...g.counties.values()].some((v) => v.split) ? ` ${SPLIT_NOTE}` : ""}{g.unplaced ? ` ${n(g.unplaced)} ${g.unplaced === 1 ? "grant" : "grants"} had no matching ${word}.` : ""}</span>
            </p>
            <CountyMap shape={p.shape} counts={new Map([...g.counties].map(([c, v]) => [c, v.n]))} mine={p.mine} picked={picked}
                       stateName={p.stateName} word={word} onPick={(c) => setPicked(picked === c ? "" : c)}
                       mini={{ uid: p.uid, title: `Its listed grants by ${word}`, approx: new Set([...g.counties].filter(([, v]) => v.split).map(([c]) => c)) }} />
          </>
        )}
      </div>
    </details>
  );
}
