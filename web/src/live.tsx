// The parts that make the results page answer the hand: filter chips, a count that moves, the county map, small
// giving charts, the deadline countdown and loading rows. None of them changes a score or what a filter does; they
// draw what entries.ts and placefilter.ts already work out. All motion is optional: with reduced motion asked for,
// everything is drawn in its final state at once.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { fold, readable } from "./funders";
import type { Entry } from "./entries";

// ---------- motion ----------

export const reducedMotion = () =>
  typeof matchMedia !== "function" || matchMedia("(prefers-reduced-motion: reduce)").matches;

const EASE = "cubic-bezier(.2,.7,.2,1)";

/** A number that counts to its new value over `ms` (200 by default), or jumps there with reduced motion. */
export function useCountUp(value: number, ms = 200): number {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    if (start === value || reducedMotion()) { from.current = value; setShown(value); return; }
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      const v = Math.round(start + (value - start) * (1 - Math.pow(1 - k, 3)));
      from.current = v;
      setShown(v);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return shown;
}

/** Slides a list's items to their new places when it re-sorts or a filter changes it (FLIP, transform only), and
 *  fades in the ones that weren't there. Items carry data-k. */
export function useFlip(ref: { current: HTMLElement | null }, sig: string) {
  const last = useRef<Map<string, number> | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const now = new Map<string, number>();
    const items = [...el.children] as HTMLElement[];
    for (const c of items) if (c.dataset.k) now.set(c.dataset.k, c.offsetTop);
    const before = last.current;
    last.current = now;
    if (!before || reducedMotion() || typeof el.animate !== "function") return;
    const view = window.innerHeight * 2;
    for (const c of items) {
      const k = c.dataset.k;
      if (!k) continue;
      const was = before.get(k);
      const top = c.getBoundingClientRect().top;
      if (top > view || top < -view) continue; // off screen: nothing to see
      if (was === undefined) {
        if (before.size) c.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: EASE });
      } else if (was !== now.get(k)) {
        c.animate([{ transform: `translateY(${was - now.get(k)!}px)` }, { transform: "none" }], { duration: 180, easing: EASE });
      }
    }
  }, [sig]);
}

let seenObserver: IntersectionObserver | null = null;
/** Marks an element data-seen the first time it scrolls into view, so its CSS can draw it in once. */
export function seen(el: Element | null) {
  if (!el || el.hasAttribute("data-seen")) return;
  if (reducedMotion() || typeof IntersectionObserver !== "function") { el.setAttribute("data-seen", ""); return; }
  seenObserver ??= new IntersectionObserver((list) => {
    for (const x of list) if (x.isIntersecting) { x.target.setAttribute("data-seen", ""); seenObserver!.unobserve(x.target); }
  }, { rootMargin: "0px 0px -8% 0px" });
  seenObserver.observe(el);
}

// ---------- small icons ----------

const Svg = (p: { d: string; size?: number }) => (
  <svg class="icon" width={p.size ?? 16} height={p.size ?? 16} viewBox="0 0 24 24" fill="none" stroke="currentColor"
       stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d={p.d} /></svg>
);
const IconTick = () => <Svg d="M5 12.5l4.5 4.5L19 7.5" />;
const IconDown = () => <Svg size={14} d="M6 9l6 6 6-6" />;
export const IconClockSm = () => <Svg d="M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 7.5V12l3 2" />;

// ---------- chips ----------

/** A filter that applies at once: a toggle button with its count. On is shown by the outline, a tick and weight,
 *  never colour alone. */
export function Chip(p: { on: boolean; label: string; count?: number | string | null; onToggle: (on: boolean) => void; id?: string }) {
  return (
    <button type="button" class="chip" id={p.id} aria-pressed={p.on} onClick={() => p.onToggle(!p.on)}>
      {p.on ? <IconTick /> : null}
      <span>{p.label}</span>
      {p.count != null ? <span class="chip-n"><span class="sr-only">(</span>{typeof p.count === "number" ? p.count.toLocaleString("en-US") : p.count}<span class="sr-only">)</span></span> : null}
    </button>
  );
}

/** A chip that opens a small panel (a select or a date): award size, closes by, place. Escape or a click outside closes it. */
export function PopChip(p: { label: string; value?: string; on: boolean; children: preact.ComponentChildren; id: string }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (ev: Event) => {
      const d = ref.current;
      if (!d?.open) return;
      if (ev instanceof KeyboardEvent) {
        if (ev.key !== "Escape") return;
        d.open = false;
        (d.querySelector("summary") as HTMLElement | null)?.focus();
      } else if (!d.contains(ev.target as Node)) d.open = false;
    };
    document.addEventListener("click", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("click", close); document.removeEventListener("keydown", close); };
  }, []);
  return (
    <details class="chip-pop" ref={ref} id={p.id}>
      <summary class="chip" aria-label={`${p.label}${p.value ? `: ${p.value}` : ""}`} data-on={p.on ? "" : undefined}>
        {p.on ? <IconTick /> : null}
        <span>{p.label}{p.value ? <span class="chip-val">: {p.value}</span> : null}</span>
        <IconDown />
      </summary>
      <div class="pop">{p.children}</div>
    </details>
  );
}

/** "Showing 14 of 184 strong and possible foundations": the number counts to its new value, and a screen reader
 *  hears the finished sentence once. */
export function Showing(p: { shown: number; of: number; noun: string; narrowed: boolean; onClear: () => void }) {
  const n = useCountUp(p.shown);
  const text = p.narrowed
    ? `Showing ${p.shown.toLocaleString("en-US")} of ${p.of.toLocaleString("en-US")} strong and possible ${p.noun}.`
    : `Showing all ${p.of.toLocaleString("en-US")} strong and possible ${p.noun}.`;
  return (
    <div class="showing">
      <p class="showing-line">
        <span aria-hidden="true">{p.narrowed
          ? <>Showing <span class="fig">{n.toLocaleString("en-US")}</span> of <span class="fig">{p.of.toLocaleString("en-US")}</span> strong and possible {p.noun}</>
          : <>Showing all <span class="fig">{p.of.toLocaleString("en-US")}</span> strong and possible {p.noun}</>}</span>
        <span class="sr-only" role="status">{text}</span>
      </p>
      {p.narrowed ? <button type="button" class="link-btn" onClick={p.onClear}>Clear filters</button> : null}
    </div>
  );
}

// ---------- the giving chart and the deadline ----------

/** A foundation's grants per year as thin bars, 64 by 20. The words beside it carry the meaning, so it is hidden from
 *  screen readers. */
export function Spark({ y, n }: { y: number[]; n: number[] }) {
  const years = y.slice(-6), counts = n.slice(-years.length);
  const max = Math.max(1, ...counts);
  const w = 64, h = 20, bw = 5;
  const gap = years.length > 1 ? (w - bw * years.length) / (years.length - 1) : 0;
  return (
    <svg class="spark" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" focusable="false">
      <line x1="0" x2={w} y1={h - 0.5} y2={h - 0.5} class="spark-base" />
      {counts.map((c, i) => {
        const bh = c ? Math.max(2, (c / max) * (h - 2)) : 0;
        return <rect key={years[i]} x={i * (bw + gap)} y={h - 1 - bh} width={bw} height={bh} rx="1" />;
      })}
    </svg>
  );
}

const DAY = 86_400_000;
const SOON = 14;
const shortDate = (t: number) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" });

/** Days from today to a deadline (a time stamp at the start of its day). */
export function daysLeft(t: number, today = new Date()): number {
  const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const d = new Date(t);
  return Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - t0) / DAY);
}

/** The right-hand figure on an entry: "Closes Jan 3 · 34 days", "12 days left" when it is close (with the amber
 *  clock), or the entry's own words (a typical grant, "Rolling", "No close date"). */
export function SideFigure({ e, today }: { e: Entry; today?: Date }) {
  const t = e.sortClose;
  if (typeof t === "number" && Number.isFinite(t)) {
    const d = daysLeft(t, today);
    if (d >= 0) {
      const est = e.forecast ? "Est. " : "";
      if (d <= SOON) {
        return (
          <span class="side due-soon">
            <IconClockSm />
            <span>{d === 0 ? "Closes today" : <><span class="fig">{d}</span> {d === 1 ? "day" : "days"} left</>}</span>
            <span class="sr-only">, {est ? "estimated " : ""}closes {shortDate(t)}</span>
          </span>
        );
      }
      return (
        <span class="side">
          {est || "Closes "}{shortDate(t)}<span class="sep" aria-hidden="true"> · </span><span class="sr-only">, </span>
          <span class="fig">{d}</span> days
        </span>
      );
    }
  }
  return e.side ? <span class={`side${e.sideQuiet ? " quiet" : ""}`}>{e.side}</span> : null;
}

// ---------- loading ----------

/** The shape of the answer while it loads: three ruled rows with the ledger margin, pulsing slowly (still under
 *  reduced motion). The words say what is happening. */
export function Skeleton({ label }: { label: string }) {
  return (
    <div class="skel">
      <p class="skel-label" role="status">{label}</p>
      <ol class="skel-rows" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <li key={i}>
            <span class="skel-margin"><span /><span /></span>
            <span class="skel-body"><span class="w30" /><span class="w70 big" /><span class="w55" /><span class="w80" /><span class="w45" /></span>
          </li>
        ))}
      </ol>
    </div>
  );
}

// ---------- the county map ----------

export interface CountyShape { w: number; h: number; c: Record<string, string> }

/** How many of the listed funders have something on record in each county, as foundationsByCounty counts it. */
export type CountyCounts = Map<string, number>;

/** Said wherever a funder's county numbers rest on a city name that is in more than one county. */
export const SPLIT_NOTE = "A city name found in more than one county counts in each, so these numbers can add up to more than its listed grants.";
const STEPS = 4;
function stepFor(n: number, max: number): number {
  if (!n) return 0;
  if (max <= STEPS) return Math.min(STEPS, n);
  return Math.min(STEPS, 1 + Math.floor(((n - 1) / max) * STEPS));
}
function bands(max: number): string[] {
  if (max <= STEPS) return Array.from({ length: max }, (_, i) => String(i + 1));
  const out: string[] = [];
  for (let s = 1; s <= STEPS; s++) {
    const lo = Math.floor(((s - 1) * max) / STEPS) + 1, hi = Math.floor((s * max) / STEPS);
    out.push(lo === hi ? String(lo) : `${lo} to ${hi}`);
  }
  return out;
}

/** The state with its counties shaded by how many of these funders gave there; the profile's own counties outlined.
 *  A county is a button: it picks that county, the same as the "Gave in" chip. One tab stop, arrow keys move between
 *  counties, and "Show as a list" gives the same numbers as a table. */
export function CountyMap(p: {
  shape: CountyShape; counts: CountyCounts; mine: Set<string>; picked: string; stateName: string; word: string;
  onPick: (county: string) => void;
  /** One funder's small map (funderplaces.tsx): its own ids and words, the same keys, list and text line, and a
   *  pick only marks a county (no filter). `approx` are counties whose number rests on a city on a county line. */
  mini?: { uid: string; title: string; approx: Set<string> };
}) {
  const names = useMemo(() => Object.keys(p.shape.c).sort((a, b) => readable(a).localeCompare(readable(b))), [p.shape]);
  const max = Math.max(0, ...p.counts.values());
  const [asList, setAsList] = useState(false);
  const [hot, setHot] = useState(""); // hovered or focused
  const [cursor, setCursor] = useState("");
  const refs = useRef<Record<string, SVGPathElement | null>>({});
  const focusable = cursor || p.picked || [...names].sort((a, b) => (p.counts.get(b) ?? 0) - (p.counts.get(a) ?? 0))[0] || names[0];
  const mini = p.mini;
  const label = (c: string) => {
    const n = p.counts.get(c) ?? 0;
    if (mini) return `${readable(c)}: ${n ? `${n.toLocaleString("en-US")} of its listed ${n === 1 ? "grant" : "grants"}, approximate${mini.approx.has(c) ? " (a city name found in more than one county)" : ""}` : "none of its listed grants"}`;
    return `${readable(c)}: ${n ? `${n.toLocaleString("en-US")} ${n === 1 ? "funder" : "funders"} gave here` : "none of these gave here on record"}`;
  };
  const shown = hot || p.picked;
  const step = (c: string) => stepFor(p.counts.get(c) ?? 0, max);
  // Each county's middle, for arrow keys that move on the map: the nearest county in the arrow's direction.
  const centres = useMemo(() => {
    const out: Record<string, [number, number]> = {};
    for (const [name, d] of Object.entries(p.shape.c)) {
      const nums = d.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = 0; i + 1 < nums.length; i += 2) {
        x0 = Math.min(x0, nums[i]); x1 = Math.max(x1, nums[i]); y0 = Math.min(y0, nums[i + 1]); y1 = Math.max(y1, nums[i + 1]);
      }
      out[name] = [(x0 + x1) / 2, (y0 + y1) / 2];
    }
    return out;
  }, [p.shape]);
  function key(ev: KeyboardEvent, c: string) {
    const dir = ({ ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] } as Record<string, [number, number]>)[ev.key];
    const to = dir ? nearest(c, dir, centres) : ev.key === "Home" ? names[0] : ev.key === "End" ? names[names.length - 1] : "";
    if (dir || to) ev.preventDefault(); // at the map's edge an arrow does nothing, rather than scroll the page
    if (to) { setCursor(to); refs.current[to]?.focus(); return; }
    if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); p.onPick(c); }
  }
  const legend = bands(max);
  const listed = names.filter((c) => (p.counts.get(c) ?? 0) > 0).sort((a, b) => (p.counts.get(b)! - p.counts.get(a)!) || a.localeCompare(b));
  const hId = mini ? `${mini.uid}-h` : "cmap-h";
  const patId = mini ? `${mini.uid}-none` : "cmap-none";
  const H = mini ? "h4" : "h3";
  const splitNote = mini && mini.approx.size ? SPLIT_NOTE : "";
  return (
    <section class={`cmap${mini ? " mini" : ""}`} aria-labelledby={hId}>
      <div class="cmap-head">
        <H id={hId}>{mini ? mini.title : `Where these funders gave in ${p.stateName}`}</H>
        <button type="button" class="link-btn" aria-pressed={asList} onClick={() => setAsList(!asList)}>{asList ? "Show the map" : "Show as a list"}</button>
      </div>
      {asList ? (
        listed.length ? (
          <div class="table-wrap cmap-table" role="region" aria-label={mini ? `Listed grants by ${p.word}` : `Funders by ${p.word}`} tabIndex={0}>
            <table class="coverage-table">
              <thead><tr><th scope="col">{p.word.replace(/^./, (x) => x.toUpperCase())}</th><th scope="col" class="n">{mini ? "Listed grants (approximate)" : "Funders that gave there"}</th>{mini ? null : <th scope="col"><span class="sr-only">Filter</span></th>}</tr></thead>
              <tbody>
                {listed.map((c) => (
                  <tr key={c}>
                    <th scope="row">{readable(c)}{p.mine.has(c) ? <span class="quiet"> (yours)</span> : null}</th>
                    <td class="n">{p.counts.get(c)!.toLocaleString("en-US")}{mini?.approx.has(c) ? <span class="quiet"><span aria-hidden="true">*</span><span class="sr-only"> (a city name found in more than one county counts in each)</span></span> : null}</td>
                    {mini ? null : <td><button type="button" class="link-btn" aria-pressed={p.picked === c} onClick={() => p.onPick(c)}>
                      {p.picked === c ? "Showing only these" : "Show only these"}<span class="sr-only"> for {readable(c)}</span></button></td>}
                  </tr>
                ))}
              </tbody>
            </table>
            {splitNote ? <p class="quiet cmap-split"><span aria-hidden="true">* </span>{splitNote}</p> : null}
          </div>
        ) : <p class="quiet">{mini ? `None of its listed grants matched a ${p.word} here.` : `None of these funders has a grant or an address on record in a ${p.word} here.`}</p>
      ) : (
        <div class="cmap-body">
          <div class="cmap-frame">
            <svg viewBox={`0 0 ${p.shape.w} ${p.shape.h}`} class="cmap-svg" role="group" aria-label={`Map of ${p.stateName} by ${p.word}. Use the arrow keys to move to the next ${p.word} in that direction, ${mini ? "Enter to read its count" : "Enter to show only the funders that gave there"}. Show as a list gives the same numbers.`}
                 onMouseLeave={() => setHot("")}>
              <defs>
                <pattern id={patId} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <rect width="6" height="6" class="cmap-hatch-bg" /><line x1="0" y1="0" x2="0" y2="6" class="cmap-hatch" />
                </pattern>
              </defs>
              {names.map((c) => (
                <path key={c} d={p.shape.c[c]} ref={(el) => { refs.current[c] = el; }}
                      class={`cty s${step(c)}${p.mine.has(c) ? " mine" : ""}${p.picked === c ? " picked" : ""}`}
                      style={mini && !step(c) ? { fill: `url(#${patId})` } : undefined}
                      role="button" {...{ tabindex: c === focusable ? 0 : -1 }} aria-label={label(c)} aria-pressed={p.picked === c}
                      onClick={() => { setCursor(c); p.onPick(c); }} onKeyDown={(ev) => key(ev as KeyboardEvent, c)}
                      onFocus={() => setHot(c)} onBlur={() => setHot("")} onMouseEnter={() => setHot(c)} />
              ))}
              {/* outlines drawn last, so a neighbour never covers them */}
              {names.filter((c) => p.mine.has(c) || p.picked === c).map((c) => (
                <path key={`o-${c}`} d={p.shape.c[c]} class={`cty-line${p.picked === c ? " picked" : ""}`} aria-hidden="true" />
              ))}
            </svg>
          </div>
          <div class="cmap-side">
          <p class="cmap-say" aria-hidden="true">{shown ? label(shown) + "." + (splitNote ? ` ${splitNote}` : "") : mini
            ? `Darker means more of its listed grants went there. Shading is approximate: each grant lists a city, matched to its ${p.word}.${splitNote ? ` ${splitNote}` : ""}${p.mine.size ? ` Your ${p.word === "county" ? "counties are" : "places are"} outlined.` : ""}`
            : `Darker means more of these funders gave there.${p.mine.size ? ` Your ${p.word === "county" ? "counties are" : "places are"} outlined.` : ""} Pick a ${p.word} to show only its funders.`}</p>
          <ul class="cmap-key" aria-label="Key">
            <li><span class="sw s0" aria-hidden="true" />{mini ? "None listed" : "None on record"}</li>
            {legend.map((b, i) => <li key={b}><span class={`sw s${max <= STEPS ? Math.min(STEPS, i + 1) : i + 1}`} aria-hidden="true" />{b}</li>)}
            {p.mine.size ? <li><span class="sw mine" aria-hidden="true" />Yours</li> : null}
          </ul>
          </div>
        </div>
      )}
    </section>
  );
}

/** The nearest county whose middle lies in the arrow's direction (within 60 degrees of it), the closest first and
 *  straighter ahead breaking near ties. Null at the edge of the map, so focus stays put. */
export function nearest(from: string, [dx, dy]: [number, number], centres: Record<string, [number, number]>): string {
  const [x, y] = centres[from] ?? [0, 0];
  let best = "", score = Infinity;
  for (const [name, [cx, cy]] of Object.entries(centres)) {
    if (name === from) continue;
    const ahead = (cx - x) * dx + (cy - y) * dy;
    const side = Math.abs((cx - x) * dy - (cy - y) * dx);
    if (ahead <= 0 || side > ahead * 1.75) continue;
    const s = ahead + side * 2;
    if (s < score) { score = s; best = name; }
  }
  return best;
}

/** The profile's counties: those named, or holding a named city. */
export function profileCounties(cities: string, counties: Record<string, string[]> | null | undefined): Set<string> {
  const out = new Set<string>();
  if (!counties) return out;
  const want = cities.split(",").map((c) => fold(c.replace(/\s+(county|parish)$/i, ""))).filter(Boolean);
  if (!want.length) return out;
  for (const [county, towns] of Object.entries(counties)) {
    const here = new Set([fold(county), ...towns.map(fold)]);
    if (want.some((w) => here.has(w))) out.add(county);
  }
  return out;
}
