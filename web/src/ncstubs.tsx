// Listings from sources that bar commercial use: facts only, from the public nc-ST.json file (grantmatch/noncommercial.py).
// They are never in the paid data files, so no score, count, download, calendar file or email includes one.
import { useEffect, useState } from "preact/hooks";
import { CorrectLink } from "./correct";

export interface NcStub {
  id: string; title: string; area: string; opens: string; closes: string;
  summary: string; url: string; note: string; credit: string;
}

const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

/** The listings still open on `today` (yyyy-mm-dd). */
export const openStubs = (list: NcStub[], today: string) => list.filter((s) => !s.closes || s.closes >= today);

export function NcList({ list, stateName }: { list: NcStub[]; stateName: string }) {
  if (!list.length) return null;
  return (
    <section>
      <h3 class="elsewhere">More {stateName} listings, facts only</h3>
      <p class="quiet">{list[0].note} These aren't scored or counted in your matches.</p>
      <ul class="entries">
        {list.map((s) => (
          <li key={s.id}>
            <div class="funder">
              <h4>{s.title}</h4>
              <p class="facts">{s.area}{s.closes ? `. Closes ${day(s.closes)}` : s.opens ? `. Opens ${day(s.opens)}` : ""}</p>
              <p>{s.summary}</p>
              <p><a class="funder-site" href={s.url} target="_blank" rel="noopener noreferrer">
                Source page<span class="sr-only"> for {s.title} (opens in a new tab)</span>
              </a></p>
              <p class="quiet">{s.credit}</p>
              <CorrectLink name={s.title} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function NcStubs({ state, stateName }: { state: string; stateName: string }) {
  const [got, setGot] = useState<{ state: string; list: NcStub[] }>({ state: "", list: [] });
  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}data/nc-${state}.json`)
      .then((r) => (r.ok ? r.json() : []))
      .then((list: NcStub[]) => setGot({ state, list: openStubs(list, new Date().toLocaleDateString("en-CA")) }))
      .catch(() => {});
  }, [state]);
  return got.state === state ? <NcList list={got.list} stateName={stateName} /> : null;
}
