// The "Funders to approach" section under the foundation matches: foundations with no open call that likely give to
// groups like yours, each with its giving history, why it is a prospect, and how to approach it (src/prospects.ts).
import { useMemo, useState } from "preact/hooks";
import { countyWord } from "./placefilter";
import { siteHref } from "./entries";
import { money } from "./score";
import { withoutCareOf } from "./accepting";
import { placeName } from "./prospectproof";
import { FitBlock, ReadyLine, busyBtn } from "./ui";
import { CorrectLink } from "./correct";
import { track } from "./access";
import { COMPARE_PLANS, GET_PRO_MONTH, HIDE_CANNOT, PROSPECTS_ANCHOR, PROSPECTS_ANCHOR_CHECKS, PROSPECTS_INTRO, SAMPLE_GONE, SAMPLE_NONE, SAMPLE_OWN, SAMPLE_REST, SAMPLE_TAG, SAMPLE_UNAVAILABLE, sampleElsewhere } from "./plancopy";
import { cannotApply } from "./ready";
import { STATE_NAMES } from "./profile";
import type { FreeProspects } from "./server/prospects-preview";
import { Spark, type CountyShape } from "./live";
import { FunderPlaces } from "./funderplaceview";
import { sortGaveNear } from "./funderplaces";
import type { Prospect } from "./prospects";

const PAGE = 10;

const safe = (u: unknown) => (typeof u === "string" && /^https:\/\//i.test(u) ? u : "");

/** The giving figures on a prospect: grants per year as a small chart, its grants in the state, and since when it has
 *  given in the profile's places. Words carry each number; the chart is for the eye. */
function GivingFigures({ x, state, cities }: { x: Prospect; state: string; cities: string[] }) {
  const h = x.rec.hist;
  const last = h && Array.isArray(h.y) ? h.y.length - 1 : -1;
  const inState = x.rec.recipient_states?.[state] ?? 0;
  const pl = h?.pl ?? {};
  const years = cities.map((c) => pl[c.trim().toLowerCase()]).filter((y): y is number => typeof y === "number");
  const parts: preact.ComponentChildren[] = [];
  if (h && last > 0) parts.push(<span class="spark-wrap"><Spark y={h.y} n={h.n} /><span>{(h.n[last] ?? 0).toLocaleString("en-US")} {h.n[last] === 1 ? "grant" : "grants"} in {h.y[last]}</span></span>);
  if (inState) parts.push(<span>{inState.toLocaleString("en-US")} {inState === 1 ? "grant" : "grants"} in {state}</span>);
  if (years.length) parts.push(<span>Gave in your places since {Math.min(...years)}</span>);
  if (!parts.length) return null;
  return <p class="figs">{parts.map((part, i) => <span key={i}>{i ? <><span class="sep" aria-hidden="true"> · </span><span class="sr-only">, </span></> : null}{part}</span>)}</p>;
}

/** Proof it funds work like yours: one sentence, then the kinds of groups, the typical grant and how many went to your area. */
function Proof({ x, id, state }: { x: Prospect; id: string; state: string }) {
  const p = x.proof;
  if (!p.sentence && !p.themes.length) return null;
  // "Work like yours" is claimed only when a key word of yours matched; otherwise it says what the funder funds.
  const title = p.matched ? "Proof they fund work like yours" : "What it has funded";
  return (
    <section aria-labelledby={`${id}-p`}>
      <h4 class="fit-head" id={`${id}-p`}>{title}</h4>
      {p.sentence ? <p class="proof">{p.sentence}</p> : null}
      <ul class="plain">
        {p.themes.length ? <li>Kinds of groups in its listed grants: {p.themes.map((t) => `${t.theme} (${t.n})`).join(", ")}</li> : null}
        {p.median ? <li>Median grant {money(p.median)} across all its grants{p.matchedMedian ? `; ${money(p.matchedMedian)} for groups like yours` : ""}</li> : null}
        {state && p.stateTotal ? <li>{p.inState.toLocaleString("en-US")} of its {p.stateTotal.toLocaleString("en-US")} grants went to groups in {state}{p.here ? `; ${p.here} of its listed grants went to your cities` : ""}</li> : null}
      </ul>
    </section>
  );
}

/** Peer organizations (never people) it funded that look most like yours. Each has its own way to ask to be taken off,
 *  carrying the listing's EIN (a return's grant list gives none for the grantee). */
function Peers({ x, id, funder }: { x: Prospect; id: string; funder: string }) {
  if (!x.peers.length) return null;
  return (
    <section aria-labelledby={`${id}-r`}>
      <h4 class="fit-head" id={`${id}-r`}>Organizations like yours it funded</h4>
      <ul class="plain peers">
        {x.peers.map((q) => (
          <li key={q.name}>
            {q.href ? <a href={q.href} target="_blank" rel="noopener">{q.name}<span class="sr-only"> on ProPublica (opens in a new tab)</span></a> : q.name}
            <span class="quiet">, {q.place}{q.amount ? `, ${money(q.amount)}` : ""}{q.why ? ` (${q.why})` : ""}</span>
            <CorrectLink name={`${q.name}, listed under ${funder}`} ein={x.rec.ein} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** What a card needs to draw its funder's county map: the state's county table and outline, and the profile's counties. */
export interface PlaceKit {
  stateName: string; counties: Record<string, string[]> | null | undefined; shape: CountyShape | null | undefined; mine: Set<string>;
}

export function ProspectCard({ x, id, state = "", cities = [], kit }: { x: Prospect; id: string; state?: string; cities?: string[]; kit?: PlaceKit }) {
  const r = x.rec;
  const site = siteHref(r._site ?? "");
  const link = site || safe(r.url);
  const name = withoutCareOf(r._name || r.name, r.ein);
  return (
    <article class="entry prospect" aria-labelledby={`${id}-t`}>
      <div class="entry-top">
        <h3 class="entry-title" id={`${id}-t`}>
          {link ? <a href={link} target="_blank" rel="noopener">{name}<span class="sr-only"> (opens in a new tab)</span></a> : name}
        </h3>
        <div class="entry-head">
          <span class={`prospect-label${x.label === "Likely prospect" ? " likely" : ""}`}>{x.label}</span>
          {x.facts.typical ? <span class="side quiet">Typical {money(x.facts.typical)}</span> : null}
        </div>
      </div>
      <p class="facts">
        <span class="catalog">{r.kind ?? "Private foundation"}</span>
        <span class="fact"><span class="sep" aria-hidden="true"> · </span><span class="sr-only">, </span>{[placeName({ city: r._city || r.city }), r.state].filter(Boolean).join(", ")}</span>
      </p>
      {x.ready?.length ? <ReadyLine checks={x.ready} id={`${id}-ready`} /> : null}
      {state ? <GivingFigures x={x} state={state} cities={cities} /> : null}
      {state && kit ? <FunderPlaces rec={r} name={name} uid={`${id}-map`} state={state} {...kit} /> : null}
      <Proof x={x} id={id} state={state} />
      <section aria-labelledby={`${id}-h`}>
        <h4 class="fit-head" id={`${id}-h`}>Giving history</h4>
        <ul class="plain">{x.history.map((l) => <li key={l}>{l}</li>)}</ul>
      </section>
      <FitBlock view={{ why: x.why, check: x.check }} id={id} />
      <section aria-labelledby={`${id}-a`}>
        <h4 class="fit-head" id={`${id}-a`}>How to approach</h4>
        <p class={`door door-${x.door.kind}`}><strong>{x.door.label}</strong></p>
        <p class="quiet door-basis">Based on their filings: {x.door.basis}. This is a reading of the filings, not a promise.</p>
        <p class="approach-how">{x.approach.how}</p>
        {x.approach.rows.length ? (
          <dl class="rows">
            {x.approach.rows.map((row) => (
              <>
                <dt>{row.label}</dt>
                <dd>{row.href ? <a href={row.href} {...(row.href.startsWith("http") ? { target: "_blank", rel: "noopener" } : {})}>{row.linkText}</a> : row.text}</dd>
              </>
            ))}
          </dl>
        ) : null}
        {safe(r.url) ? <p class="quiet approach-src"><a href={r.url} target="_blank" rel="noopener">Its tax filings on ProPublica<span class="sr-only"> (opens in a new tab)</span></a></p> : null}
      </section>
      {/* Above the peers, so the funder's link isn't read as the last grantee's. */}
      <CorrectLink name={name} ein={r.ein} />
      <Peers x={x} id={id} funder={name} />
    </article>
  );
}

/** The section: a heading, a plain toggle, and the ranked cards ten at a time. When the toggle is off only the heading and
 *  the toggle stay, so someone who doesn't want the list can put it away. */
export function ProspectSection(p: {
  prospects: Prospect[]; busy?: boolean; on: boolean; onToggle: (on: boolean) => void; stateName: string;
  state?: string; cities?: string[]; kit?: PlaceKit;
}) {
  const [shown, setShown] = useState(PAGE);
  const [sort, setSort] = useState<"fit" | "near">("fit");
  const [hide, setHide] = useState(false);
  const sorted = useMemo(() => sort === "near" && p.state ? sortGaveNear(p.prospects, p.state, p.kit?.counties, p.kit?.mine ?? new Set()) : p.prospects,
    [sort, p.prospects, p.state, p.kit?.counties, p.kit?.mine]);
  const list = useMemo(() => (hide ? sorted.filter((x) => !cannotApply(x.ready)) : sorted), [hide, sorted]);
  const hidden = p.prospects.length - list.length;
  const n = Math.min(shown, list.length);
  const more = Math.min(PAGE, list.length - n);
  return (
    <section class="prospects" aria-labelledby="prospects-h">
      <h2 id="prospects-h">Funders to approach</h2>
      <p class="quiet">
        {PROSPECTS_INTRO} {p.busy || !p.on ? "" : `${p.prospects.length.toLocaleString("en-US")} found for ${p.stateName}.`}
      </p>
      <label class="check">
        <input type="checkbox" checked={p.on} onChange={(e) => p.onToggle((e.target as HTMLInputElement).checked)} />
        <span>Show funders to approach</span>
      </label>
      {p.on && p.busy ? <p class="quiet" role="status">Finding funders to approach.</p> : p.on ? (
        p.prospects.length === 0 ? (
          <p class="empty">No foundations without an open call give where you work yet. Add key words or your county, or look through the matches above.</p>
        ) : (
          <>
            {p.state ? (
              <div class="list-tools">
                <label class="sort">Sort funders by
                  <select value={sort} onChange={(ev) => { setSort((ev.target as HTMLSelectElement).value as "fit" | "near"); setShown(PAGE); }}>
                    <option value="fit">Best fit</option>
                    <option value="near">Gave near you</option>
                  </select>
                </label>
                <p class="quiet sort-say" role="status">{sort === "near"
                  ? (p.kit?.mine.size
                    ? `Most listed grants to your ${countyWord(p.state)}, then to ${p.kit.stateName}, then best fit. Counties are matched from each grant's city, so this is approximate.`
                    : `Add your ${countyWord(p.state)} or cities to rank by ${countyWord(p.state)}. For now: most listed grants to ${p.kit?.stateName ?? p.stateName}, then best fit.`)
                  : "Best fit first."}</p>
              </div>
            ) : null}
            <label class="check">
              <input type="checkbox" checked={hide} onChange={(e) => { setHide((e.target as HTMLInputElement).checked); setShown(PAGE); }} />
              <span>{HIDE_CANNOT}</span>
            </label>
            <p class="quiet" role="status">{hide ? `${hidden.toLocaleString("en-US")} hidden because something stops you from applying.` : ""}</p>
            <ol class="entries">
              {list.slice(0, n).map((x, i) => (
                <li key={x.rec.ein}><ProspectCard x={x} id={`prospect-${i + 1}`} state={p.state} cities={p.cities} kit={p.kit} /></li>
              ))}
            </ol>
            <div class="list-end">
              <p class="count">{n < list.length ? `Showing the top ${n} of ${list.length.toLocaleString("en-US")} funders to approach.` : `Showing all ${list.length.toLocaleString("en-US")} funders to approach.`}</p>
              {n < list.length ? <button type="button" class="btn" onClick={() => setShown(n + more)}>Show {more} more</button> : null}
            </div>
          </>
        )
      ) : null}
    </section>
  );
}

const SAMPLE_NOTES = { own: SAMPLE_OWN, gone: SAMPLE_GONE, none: SAMPLE_NONE, unavailable: SAMPLE_UNAVAILABLE };

/** A free account's view, drawn only from what the search function sent: the one sample in full, and for every other
 *  funder its name, its "Can we apply?" checks and its filings. No proof or peers of theirs ever reach the page. */
export function FreeProspectSection(p: {
  data: FreeProspects; stateName: string; state: string; cities: string[]; kit?: PlaceKit; busy: boolean; onUpgrade: () => void;
}) {
  const [shown, setShown] = useState(PAGE);
  const { sample, rows, total, sampleState } = p.data;
  const n = Math.min(shown, rows.length);
  const more = Math.min(PAGE, rows.length - n);
  /** Focus goes to the first row just shown, so it isn't lost when the button goes away. */
  const showMore = () => { setShown(n + more); window.setTimeout(() => document.getElementById(`free-prospect-${n}`)?.focus(), 50); };
  const note = sampleState === "shown" ? "" : sampleState === "elsewhere"
    ? sampleElsewhere((STATE_NAMES as Record<string, string>)[p.data.sampleIn ?? ""] ?? "another state") : SAMPLE_NOTES[sampleState];
  return (
    <section class="prospects" aria-labelledby="prospects-h">
      <h2 id="prospects-h">Funders to approach</h2>
      <p class="quiet">{PROSPECTS_INTRO} {total.toLocaleString("en-US")} found for {p.stateName}.</p>
      {total === 0 ? (
        <p class="empty">No foundations without an open call give where you work yet. Add key words or your county, or look through the matches above.</p>
      ) : (
        <>
          <p>{sampleState === "shown" ? PROSPECTS_ANCHOR : PROSPECTS_ANCHOR_CHECKS}</p>
          <div class="lock-actions">
            <button type="button" class="btn primary" {...busyBtn(p.busy, p.onUpgrade)}>{GET_PRO_MONTH}</button>
            <a class="link-btn" href="#/plans" onClick={() => track("plans_view")}>{COMPARE_PLANS}</a>
          </div>
          {sample ? (
            <>
              <p class="sample-tag">{SAMPLE_TAG}</p>
              <ol class="entries"><li><ProspectCard x={sample} id="prospect-sample" state={p.state} cities={p.cities} kit={p.kit} /></li></ol>
            </>
          ) : <p class="note">{note}</p>}
          {rows.length ? (
            <>
              <h3 class="section-head">{sample ? SAMPLE_REST : "Can we apply?"}</h3>
              <ol class="entries">
                {rows.slice(0, n).map((x, i) => (
                  <li key={x.ein}>
                    <article class="entry prospect" aria-labelledby={`free-prospect-${i}`}>
                      <div class="entry-top">
                        <h4 class="entry-title" id={`free-prospect-${i}`} tabIndex={-1}>{x.name}</h4>
                        <div class="entry-head"><span class={`prospect-label${x.label === "Likely prospect" ? " likely" : ""}`}>{x.label}</span></div>
                      </div>
                      <p class="facts">
                        <span class="catalog">{x.kind}</span>
                        <span class="fact"><span class="sep" aria-hidden="true"> · </span><span class="sr-only">, </span>{x.place}</span>
                      </p>
                      <ReadyLine checks={x.ready} id={`free-ready-${i}`} />
                      {safe(x.url) ? <p class="approach-src"><a href={x.url} target="_blank" rel="noopener">Its tax filings on ProPublica<span class="sr-only"> for {x.name} (opens in a new tab)</span></a></p> : null}
                      <CorrectLink name={x.name} ein={x.ein} />
                    </article>
                  </li>
                ))}
              </ol>
              <div class="list-end">
                <p class="count" role="status">{n < rows.length ? `Showing ${n} of ${rows.length.toLocaleString("en-US")}.` : `Showing all ${rows.length.toLocaleString("en-US")}.`}</p>
                {n < rows.length ? <button type="button" class="btn" onClick={showMore}>Show {more} more</button> : null}
              </div>
            </>
          ) : null}
        </>
      )}
    </section>
  );
}
