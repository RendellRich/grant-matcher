import { Fragment } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { seen, SideFigure, Spark, useFlip } from "./live";
import { track } from "./access";
import { SEARCH_FAILED_NOTE, TRY_AGAIN, TRYING_AGAIN } from "./plancopy";
import { CorrectLink, funderOf } from "./correct";
import { checkedLabel, DEAD_LINK, type Entry } from "./entries";
import { AlsoListed } from "./listed";
import { fitView } from "./fit";
import { readySummary, type ReadyCheck } from "./ready";
import { noticesFor } from "./disclaimers";
import { download } from "./exports";
import { NAMES_WITHHELD } from "./plancopy";
import { grantSummary, summaryFileName } from "./summary";
import { chooseTheme, savedTheme, shownTheme, type Theme } from "./theme";

// ---------- icons: one stroke family, 1.75px at 20px ----------

const Svg = (p: { d: string; size?: number }) => (
  <svg class="icon" width={p.size ?? 18} height={p.size ?? 18} viewBox="0 0 24 24" fill="none" stroke="currentColor"
       stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
    <path d={p.d} />
  </svg>
);
export const IconCheck = () => <Svg d="M5 12.5l4.5 4.5L19 7.5" />;
export const IconAlert = () => <Svg d="M12 3.5 2.5 20h19L12 3.5zM12 10v4.5M12 17.5v.01" />;
export const IconClock = () => <Svg d="M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 7.5V12l3 2" />;
export const IconInfo = () => <Svg d="M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 11v5M12 8v.01" />;
export const IconMark = (p: { on: boolean }) => (
  <svg class="icon" width="18" height="18" viewBox="0 0 24 24" fill={p.on ? "currentColor" : "none"} stroke="currentColor"
       stroke-width="2" stroke-linejoin="round" aria-hidden="true" focusable="false">
    <path d="M6.5 3.5h11v17l-5.5-4-5.5 4z" />
  </svg>
);
export const IconDownload = () => <Svg d="M12 4v11M7 10.5l5 5 5-5M5 19.5h14" />;
export const IconMore = () => <Svg d="M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 8v8M8 12h8" />;
export const IconHide = () => <Svg d="M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM8.5 8.5l7 7M15.5 8.5l-7 7" />;
export const IconSearch = () => <Svg d="M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM20 20l-4.9-4.9" />;
export const IconClear = () => <Svg size={16} d="M6 6l12 12M18 6L6 18" />;
export const IconExternal = () => <Svg size={14} d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />;
export const IconUser = () => <Svg d="M12 12.5a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5" />;
export const IconChevron = () => <Svg size={16} d="M9 6l6 6-6 6" />;
const IconMoon = () => <Svg d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />;
const IconSun = () => <Svg d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.5v2M12 19.5v2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M2.5 12h2M19.5 12h2M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />;

/** The light or dark button in the masthead. Pressed means dark. With no saved choice it tracks the system setting. */
export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(shownTheme);
  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    if (!mq?.addEventListener) return;
    const follow = () => { if (!savedTheme()) setTheme(shownTheme()); };
    mq.addEventListener("change", follow);
    return () => mq.removeEventListener("change", follow);
  }, []);
  const dark = theme === "dark";
  return (
    <button type="button" class="band-btn theme-btn" aria-pressed={dark} title={dark ? "Switch to light mode" : "Switch to dark mode"}
      onClick={() => { const next: Theme = dark ? "light" : "dark"; chooseTheme(next); setTheme(next); }}>
      {dark ? <IconSun /> : <IconMoon />}<span class="sr-only">Dark mode</span>
    </button>
  );
}

const TIER_LABEL = { Strong: "Strong match", Possible: "Possible match", "Long shot": "Long shot" } as const;

/** The tier in words, and the score for a screen reader. The score itself is drawn in the ledger margin. */
export function ScoreRule(p: { score: number; tier: Entry["tier"] }) {
  return (
    <span class={`score tier-${p.tier.split(" ")[0].toLowerCase()}`}>
      <span class="tier">{TIER_LABEL[p.tier]}</span>
      <span class="sr-only">, score {p.score} of 100</span>
    </span>
  );
}

/** The signature: the ledger margin. Every entry's score as a large figure beside the one fixed 0 to 100 rule, set
 *  upright with marks at 35 and 60, so the margin alone reads like page numbers falling off down a printed directory.
 *  The rule fills the first time the entry scrolls into view. The tier line carries the score for screen readers. */
export function Ledger(p: { score: number; tier: Entry["tier"] }) {
  return (
    <div class={`ledger tier-${p.tier.split(" ")[0].toLowerCase()}`} aria-hidden="true" ref={seen}>
      <span class="ledger-num">{p.score}</span>
      <span class="ledger-rule">
        <span class="fill" style={{ "--s": String(p.score / 100) }} />
        <span class="tick t35" />
        <span class="tick t60" />
      </span>
    </div>
  );
}

/** The figures line: a foundation's grants per year as a small chart with its latest year in words, then short
 *  number facts, set in the figure face and separated by middle dots. */
function Figures({ e, typical, cls = "" }: { e: Entry; typical: boolean; cls?: string }) {
  const last = e.spark ? e.spark.y.length - 1 : -1;
  const parts: preact.ComponentChildren[] = [];
  if (e.spark && last >= 0) {
    parts.push(<span class="spark-wrap" key="spark"><Spark y={e.spark.y} n={e.spark.n} />
      <span>{(e.spark.n[last] ?? 0).toLocaleString("en-US")} {e.spark.n[last] === 1 ? "grant" : "grants"} in {e.spark.y[last]}</span></span>);
  }
  if (typical && e.side) parts.push(<span key="typical">{e.side}</span>);
  if (!parts.length) return null;
  return (
    <p class={`figs ${cls}`.trim()}>
      {parts.map((x, i) => <Fragment key={i}>{i ? <><span class="sep" aria-hidden="true"> · </span><span class="sr-only">, </span></> : null}{x}</Fragment>)}
    </p>
  );
}

/** How the mark button reads when it does something other than the shortlist (in ETO: send to the pipeline). */
export interface MarkAction {
  label: (e: Entry, marked: boolean) => string;
  busy?: Set<string>; // keys waiting for an answer
}

/** "More like this" and "Not for us" on each card (taste.ts). */
export interface TasteActions {
  liked: Set<string>;
  onLike: (e: Entry) => void;
  onHide: (e: Entry) => void;
}

export function EntryView(p: {
  e: Entry; marked: boolean; onMark: (e: Entry) => void; id?: string; stage?: preact.ComponentChildren; action?: MarkAction;
  taste?: TasteActions;
  /** Extra details for a card (a foundation's own county map), drawn inside its details. */
  place?: (e: Entry) => preact.ComponentChildren;
  /** The meter's own button on a closed card. Opening the details never uses a full grant. */
  unlock?: (e: Entry) => preact.ComponentChildren;
}) {
  const { e } = p;
  const funder = funderOf(e);
  // Lines the "Can we apply?" checks and the fit lines already say stay off the card (the filters still read them).
  const covered = new Set(e.covered ?? []);
  const view = fitView(e, e.dead ? [DEAD_LINK] : []);
  const fits = e.fits.filter((x) => !covered.has(x));
  const cautions = e.cautions.filter((x) => !covered.has(x));
  const statusAll = e.status.filter((x) => !covered.has(x));
  const alsoAll = e.also.filter((x) => !covered.has(x));
  // Fits and cautions always show. The other lines fill up to MAX_WHY rows, dated and history lines first; the rest wait in the details.
  const used = view ? view.why.length + view.check.length : fits.length + cautions.length + (e.dead ? 1 : 0);
  const room = Math.max(0, MAX_WHY - used - (e.ready?.length ? 1 : 0));
  const status = statusAll.slice(0, room);
  const also = alsoAll.slice(0, room - status.length);
  const rest = [...alsoAll.slice(also.length), ...statusAll.slice(status.length)];
  // A deadline takes the right-hand place; a foundation's typical grant then moves to the figures line.
  const dated = typeof e.sortClose === "number" && Number.isFinite(e.sortClose) && e.sortClose >= startOfToday();
  const slim = e.source === "fdn"; // the phone's shorter card
  return (
    <article class="entry ledgered" aria-labelledby={`t-${e.key}`}>
      <div class="entry-body">
      <div class="entry-top">
        {/* The title comes first in reading order so heading navigation lands on it; CSS shows the tier line above it. */}
        <h3 class="entry-title" id={`t-${e.key}`}>
          {e.url ? (
            <a id={p.id} href={e.url} target="_blank" rel="noopener">{e.title}<span class="sr-only"> (opens in a new tab)</span></a>
          ) : <span id={p.id} tabIndex={-1}>{e.title}</span>}
        </h3>
        <div class="entry-head">
          <span class="head-score">
            <ScoreRule score={e.score} tier={e.tier} />
            {e.isNew ? <span class="tag-new">New<span class="sr-only"> since your last visit</span></span> : null}
          </span>
          <SideFigure e={e} />
        </div>
      </div>
      {/* On a phone a foundation's card keeps its kind and city; the rest of the facts, the chart, the filing notice and the
          correction link wait in its details (Details, `phone-only`), so the reasons come first. */}
      <p class={`facts${slim ? " hide-phone" : ""}`}>
        <span class="catalog">{e.catalog}</span>
        {e.facts.map((f) => <span class="fact" key={f}><span class="sep" aria-hidden="true"> · </span><span class="sr-only">, </span>{f}</span>)}
        {e.checked ? <span class="fact"><span class="sep" aria-hidden="true"> · </span><span class="sr-only">, </span>{checkedLabel(e)} {e.checked}</span> : null}
        <AlsoListed listed={e.listed} />
      </p>
      {slim ? (
        <p class="facts show-phone">
          {e.facts.slice(0, 2).map((f, i) => <span class="fact" key={f}>{i ? <><span class="sep" aria-hidden="true"> · </span><span class="sr-only">, </span></> : null}{f}</span>)}
        </p>
      ) : null}
      <Figures e={e} typical={dated && e.source === "fdn"} cls={slim ? "hide-phone" : ""} />
      {e.notice ? <FilingNote e={e} cls={slim ? "hide-phone" : ""} /> : null}
      {view ? <FitBlock view={view} id={`f-${e.key}`} /> : null}
      {/* On a phone a foundation's "also" notes (past grants use related words...) wait in its details, copied there below. */}
      <ul class={`why${slim && view && also.length && !status.length ? " hide-phone" : ""}`}>
        {view ? null : fits.map((x) => <li class="good" key={x}><IconCheck /><span><span class="sr-only">Fits: </span>{x}</span></li>)}
        {view ? null : e.dead ? <li class="warn"><IconAlert /><span><span class="sr-only">Caution: </span>{DEAD_LINK}</span></li> : null}
        {view ? null : cautions.map((x) => <li class="warn" key={x}><IconAlert /><span><span class="sr-only">Caution: </span>{x}</span></li>)}
        {also.map((x) => <li class={`also${slim ? " hide-phone" : ""}`} key={x}><IconInfo /><span><span class="sr-only">Also: </span>{x}</span></li>)}
        {status.map((x) => <li class="also" key={x}><IconClock /><span><span class="sr-only">Status: </span>{x}</span></li>)}
      </ul>
      {e.ready?.length ? <ReadyLine checks={e.ready} id={`r-${e.key}`} /> : null}
      {p.stage}
      {p.unlock?.(e)}
      {p.taste ? (
        <div class="taste-row" role="group" aria-label={`Tune your results: ${e.title}`}>
          <button type="button" class={`taste-btn${p.taste.liked.has(e.key) ? " on" : ""}`} aria-pressed={p.taste.liked.has(e.key)}
                  onClick={() => p.taste!.onLike(e)}>
            <IconMore />More like this<span class="sr-only">: {e.title}</span>
          </button>
          <button type="button" class="taste-btn" onClick={() => p.taste!.onHide(e)}>
            <IconHide />Not for us<span class="sr-only">: {e.title}. Hides it from your results.</span>
          </button>
        </div>
      ) : null}
      <div class="entry-actions">
        {p.action ? (
          // Sending can't be undone from here, so this is a plain button that stops once the grant is in the pipeline.
          <button type="button" class={`mark-btn${p.marked ? " on" : ""}`} {...busyBtn(p.marked || p.action.busy?.has(e.key), () => p.onMark(e))}>
            <IconMark on={p.marked} />{p.action.busy?.has(e.key) ? "Sending" : p.action.label(e, p.marked)}
            <span class="sr-only">: {e.title}</span>
          </button>
        ) : (
          <button type="button" class={`mark-btn${p.marked ? " on" : ""}`} aria-pressed={p.marked} onClick={() => p.onMark(e)}>
            <IconMark on={p.marked} />{p.marked ? "On shortlist" : "Add to shortlist"}
            <span class="sr-only">: {e.title}</span>
          </button>
        )}
        <Details e={e} rest={rest} place={p.place} slim={slim} dated={dated} funder={funder} phoneAlso={slim ? also : []} />
      </div>
      {funder ? <CorrectLink {...funder} cls="hide-phone" /> : null}
      </div>
      <Ledger score={e.score} tier={e.tier} />
    </article>
  );
}

function startOfToday(): number {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

const MAX_WHY = 6;

/** "Why it fits" and "Check first": two short labelled groups, side by side where there is room. Each shows three
 *  lines; "and 2 more" opens the rest in place. */
export function FitBlock({ view, id }: { view: { why: string[]; check: string[] }; id: string }) {
  if (!view.why.length && !view.check.length) return null;
  return (
    <div class="fit">
      {view.why.length ? fitGroup(`${id}-why`, "Why it fits", view.why, true) : null}
      {view.check.length ? fitGroup(`${id}-check`, "Check first", view.check, false) : null}
    </div>
  );
}

const FIT_CAP = 3;

function fitGroup(id: string, head: string, lines: string[], good: boolean) {
  // A fourth line takes as much room as the button, so a group is only capped when it hides two or more.
  const cap = lines.length > FIT_CAP + 1 ? FIT_CAP : lines.length;
  const item = (x: string) => <li class={good ? "good" : "warn"} key={x}>{good ? <IconCheck /> : <IconAlert />}<span>{x}</span></li>;
  return (
    // A plain block, not a region: a landmark per card repeated the same name down the page. The h4 still names it.
    <div class={`fit-group ${good ? "is-why" : "is-check"}`}>
      <h4 class="fit-head" id={id}>{head}</h4>
      <ul class="why">{lines.slice(0, cap).map(item)}</ul>
      {cap < lines.length ? (
        <details class="fit-rest">
          <summary>and {lines.length - cap} more<span class="sr-only"> under {head}</span></summary>
          <ul class="why">{lines.slice(cap).map(item)}</ul>
        </details>
      ) : null}
    </div>
  );
}

const SR: Record<ReadyCheck["state"], string> = { ok: "Fine: ", check: "Check: ", no: "Stops you: " };

/** "Can we apply?" on the card: a few words per check on one wrapping line; the details give the sentences. */
export function ReadyLine({ checks, id }: { checks: Pick<ReadyCheck, "key" | "state" | "label">[]; id: string }) {
  return (
    <div class="can-apply">
      <span class="can-apply-head" id={id}>Can we apply?<span class="sr-only"> {readySummary(checks)}.</span></span>
      <ul aria-labelledby={id}>
        {checks.map((c) => (
          <li class={`ca-${c.state}`} key={c.key}>{c.state === "ok" ? <IconCheck /> : <IconAlert />}
            <span><span class="sr-only">{SR[c.state]}</span>{c.label}</span></li>
        ))}
      </ul>
    </div>
  );
}

/** The accepting-applications cards' filing notice and the links it carries. */
function FilingNote({ e, cls = "" }: { e: Entry; cls?: string }) {
  return (
    <p class={`filing-note ${cls}`.trim()}>{e.notice}
      {e.links?.map((l) => <> <a href={l.href} target="_blank" rel="noopener" key={l.label}>{l.linkText}<span class="sr-only"> ({l.label}, opens in a new tab)</span></a></>)}
    </p>
  );
}

export function Details({ e, rest, place, slim, dated, funder, phoneAlso = [] }: {
  e: Entry; rest: string[]; place?: (e: Entry) => preact.ComponentChildren; slim: boolean; dated: boolean; funder: ReturnType<typeof funderOf>;
  /** The card's "also" notes, which a phone's card leaves out (CSS). */
  phoneAlso?: string[];
}) {
  // A closed card holds neither how to apply nor a summary yet, so its details don't promise them.
  const label = e.closed ? "Details" : e.source === "fdn" ? "How to apply and past grants" : e.source === "fed" ? "Summary" : "Details";
  return (
    <details class="more" onToggle={(ev) => { if ((ev.currentTarget as HTMLDetailsElement).open) track("card_opened", `card:${e.key}`); }}>
      <summary>{label}<span class="sr-only"> for {e.title}</span></summary>
      <div class="more-body">
        {slim ? (
          // What a phone's card leaves out (CSS shows this block at 560px and below only); the correction link is the last thing in the details.
          <div class="phone-only moved">
            <p class="facts">
              <span class="catalog">{e.catalog}</span>
              {e.facts.slice(2).map((f) => <span class="fact" key={f}><span class="sep" aria-hidden="true"> · </span><span class="sr-only">, </span>{f}</span>)}
              {e.checked ? <span class="fact"><span class="sep" aria-hidden="true"> · </span><span class="sr-only">, </span>{checkedLabel(e)} {e.checked}</span> : null}
              <AlsoListed listed={e.listed} />
            </p>
            <Figures e={e} typical={dated} />
            {e.notice ? <FilingNote e={e} /> : null}
            {phoneAlso.length ? (
              <ul class="why">
                {phoneAlso.map((x) => <li class="also" key={x}><IconInfo /><span><span class="sr-only">Also: </span>{x}</span></li>)}
              </ul>
            ) : null}
          </div>
        ) : null}
        {e.ready?.length ? (
          <>
            <p class="sub">Can we apply? {readySummary(e.ready)}</p>
            <ul class="why">
              {e.ready.map((c) => (
                <li class={c.state === "ok" ? "good" : "warn"} key={c.key}>{c.state === "ok" ? <IconCheck /> : <IconAlert />}
                  <span><span class="sr-only">{SR[c.state]}</span>{c.note}</span></li>
              ))}
            </ul>
          </>
        ) : null}
        {rest.length ? (
          <ul class="why">
            {rest.map((x) => <li class="also" key={x}><IconInfo /><span><span class="sr-only">Also: </span>{x}</span></li>)}
          </ul>
        ) : null}
        {e.summary ? <p class="summary">{e.summary}</p> : null}
        {e.eligibility ? <p class="summary"><strong>Eligibility notes:</strong> {e.eligibility}</p> : null}
        {e.noApplyInfo ? <p class="quiet">No application details listed on the return.</p> : null}
        {e.rows?.length ? (
          <dl class="rows">
            {e.rows.map((r) => [
              <dt key={r.label + "t"}>{r.label}</dt>,
              <dd key={r.label + "d"}>{r.href
                ? <a href={r.href} target={r.href.startsWith("http") ? "_blank" : undefined} rel="noopener">{r.linkText}</a>
                : r.text}</dd>,
            ])}
          </dl>
        ) : null}
        {e.grants?.length ? (
          <>
            <p class="sub">Largest grants ({e.grantsWhere})</p>
            {e.namesWithheld ? <p class="quiet">{NAMES_WITHHELD}</p> : null}
            <ul class="grants">
              {e.grants.map((g, i) => (
                <li key={i}>{g.to ? <><strong>{g.to}</strong><span class="sep" aria-hidden="true"> · </span><span class="sr-only">, </span></> : null}
                  <span class="nowrap">{g.place}</span><span class="sep" aria-hidden="true"> · </span><span class="sr-only">, </span>
                  <span class="num">{g.amount}</span>
                  {g.purpose ? <><span class="sep" aria-hidden="true"> · </span><span class="sr-only">, </span>{g.purpose}</> : null}
                </li>
              ))}
            </ul>
          </>
        ) : null}
        {place?.(e)}
        {e.source === "fed" && e.url ? (
          <p><a href={e.url} target="_blank" rel="noopener">Read the full notice on Grants.gov<span class="sr-only"> (opens in a new tab)</span></a></p>
        ) : null}
        <SummaryActions e={e} />
        {funder ? <CorrectLink {...funder} cls="phone-only" /> : null}
      </div>
    </details>
  );
}

/** A one-page summary for a grant writer: copy it to paste anywhere, or download it as a text file. */
function SummaryActions({ e }: { e: Entry }) {
  const [said, setSaid] = useState("");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(grantSummary(e));
      setSaid("Copied. Paste it into your document.");
    } catch {
      setSaid("Your browser blocked copying; download it instead.");
    }
  };
  return (
    <div class="summary-actions">
      <button type="button" class="btn" onClick={copy}>Copy one-page summary<span class="sr-only"> of {e.title}</span></button>
      <button type="button" class="btn quiet-btn" onClick={() => download(summaryFileName(e), grantSummary(e), "text/plain")}>
        <IconDownload />Download as text<span class="sr-only">: {e.title}</span>
      </button>
      <span class="quiet" role="status">{said}</span>
    </div>
  );
}

const PAGE = 40;
const FIRST_POSSIBLE = 10;

/** The words a source requires wherever its listings are shown, for the states among these keys. */
export function RequiredNotice(p: { keys: string[] }) {
  return <>{noticesFor(p.keys).map((n) => <p class="note" key={n.name}><strong>Notice for {n.name} listings:</strong> {n.text}</p>)}</>;
}

/** Strong matches (up to 40) and the first 10 possible ones, then 40 more at a time; long shots behind a switch. */
export function ResultList(p: {
  name: string; noun: string; entries: Entry[]; marked: Set<string>; onMark: (e: Entry) => void; action?: MarkAction;
  taste?: TasteActions;
  /** What the order of the list is built around when words are typed or entries are liked, said above the list. */
  orderNote?: string;
  sorts?: [string, ((a: Entry, b: Entry) => number) | null][]; exports?: preact.ComponentChildren; narrowed?: boolean;
  /** A preview's few results: the lock below says what else there is, so the list doesn't count itself. */
  preview?: boolean;
  /** With no strong matches: key word suggestions that would widen the list (app.tsx). */
  widen?: preact.ComponentChildren;
  /** Each card's extra details (see EntryView). */
  place?: (e: Entry) => preact.ComponentChildren;
  unlock?: (e: Entry) => preact.ComponentChildren;
}) {
  const [sortIdx, setSortIdx] = useState(0);
  const good0 = p.entries.filter((e) => e.tier !== "Long shot");
  const longs = p.entries.filter((e) => e.tier === "Long shot").slice(0, 20);
  const cmp = p.sorts?.[sortIdx]?.[1];
  const good = cmp ? [...good0].sort(cmp) : good0;
  const nStrong = good.filter((e) => e.tier === "Strong").length;
  const first = Math.min(nStrong, PAGE) + FIRST_POSSIBLE;
  const [shown, setShown] = useState(first);
  const [jump, setJump] = useState(0);
  const [announce, setAnnounce] = useState(false);
  const [showLongs, setShowLongs] = useState(false);
  const listKey = good.map((e) => e.key).join("|");
  const prevKey = useRef(listKey);
  useEffect(() => {
    if (prevKey.current !== listKey) { setShown(first); setJump(0); setAnnounce(false); prevKey.current = listKey; }
  }, [listKey, first]);
  useEffect(() => {
    if (jump) document.getElementById(`${p.name}-r${jump}`)?.focus();
  }, [jump, p.name]);
  const n = Math.min(shown, good.length);
  const more = Math.min(PAGE, good.length - n);
  const listRef = useRef<HTMLOListElement>(null);
  useFlip(listRef, good.slice(0, n).map((e) => e.key).join("|"));
  // No strong matches: the closest possibles first, each with the one thing that held it back.
  const closest = !nStrong && !p.narrowed && !p.preview ? good.slice(0, 3) : [];

  return (
    <div class="results">
      <RequiredNotice keys={p.entries.map((e) => e.key)} />
      {good.length === 0 ? (
        <p class="empty">{p.narrowed
          ? `No strong or possible ${p.noun} match your search and filters. Clear filters to see more.`
          : `No strong or possible ${p.noun} for this profile yet. Try more specific key words, or look through the long shots below.`}</p>
      ) : (
        <>
          {closest.length ? (
            <section class="closest" aria-labelledby={`${p.name}-closest`}>
              <h3 id={`${p.name}-closest`}>No strong matches yet. {closest.length === 1 ? "This one came closest" : `These ${closest.length} came closest`}, and here's what held each back.</h3>
              <ul>
                {closest.map((e) => (
                  <li key={e.key}>
                    <a href={`#${p.name}-r${good.indexOf(e) + 1}`} onClick={(ev) => { ev.preventDefault(); document.getElementById(`${p.name}-r${good.indexOf(e) + 1}`)?.focus(); }}>{e.title}</a>
                    <span class="fig">{e.score}</span>
                    <span class="held"><IconAlert />{heldBack(e)}</span>
                  </li>
                ))}
              </ul>
              {p.widen}
            </section>
          ) : null}
          <div class="list-tools">
            {/* A preview has no end line to land on, and its few cards need no skip. */}
            {p.preview ? null : <a class="skip" href={`#${p.name}-end`}>Skip past these {p.noun}</a>}
            {p.sorts ? (
              <label class="sort">Sort by
                <select value={sortIdx} onChange={(ev) => setSortIdx(+(ev.target as HTMLSelectElement).value)}>
                  {p.sorts.map(([label], i) => <option value={i} key={label}>{label}</option>)}
                </select>
              </label>
            ) : null}
          </div>
          {p.orderNote && sortIdx === 0 ? <p class="quiet order-note">{p.orderNote}</p> : null}
          <ol class="entries" ref={listRef}>
            {good.slice(0, n).map((e, i) => (
              <li key={e.key} data-k={e.key}><EntryView e={e} marked={p.marked.has(e.key)} onMark={p.onMark} action={p.action} taste={p.taste} place={p.place} unlock={p.unlock} id={`${p.name}-r${i + 1}`} /></li>
            ))}
          </ol>
          {p.preview ? null : <div class="list-end">
            <p id={`${p.name}-end`} tabIndex={-1} class="count" role={announce ? "status" : undefined}>
              {n < good.length
                ? `Showing the top ${n.toLocaleString("en-US")} of ${good.length.toLocaleString("en-US")} strong and possible ${p.noun}.`
                : `Showing all ${good.length.toLocaleString("en-US")} strong and possible ${p.noun}.`}
            </p>
            {n < good.length ? (
              <button type="button" class="btn" onClick={() => { setShown(n + more); setJump(n + 1); setAnnounce(true); }}>
                Show {more} more
              </button>
            ) : good.length > first ? (
              <button type="button" class="btn" onClick={() => { setShown(first); setJump(0); setAnnounce(true); }}>
                Show the first {first} again
              </button>
            ) : null}
          </div>}
          {p.exports}
        </>
      )}
      {longs.length ? (
        <section class="longs" aria-labelledby={`${p.name}-longs`}>
          <h3 id={`${p.name}-longs`} class="section-head">Long shots <span class="quiet">({p.entries.filter((e) => e.tier === "Long shot").length.toLocaleString("en-US")})</span></h3>
          <p class="quiet">These fit on a few points and miss on others. Read the cautions before spending time on one.</p>
          <button type="button" class="btn" aria-expanded={showLongs} onClick={() => setShowLongs(!showLongs)}>
            {showLongs ? "Hide the long shots" : `Show the top ${longs.length} long shots`}
          </button>
          {showLongs ? (
            <ol class="entries">
              {longs.map((e) => <li key={e.key} data-k={e.key}><EntryView e={e} marked={p.marked.has(e.key)} onMark={p.onMark} action={p.action} taste={p.taste} place={p.place} /></li>)}
            </ol>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}

/** The one line that most held a possible match back from strong: its first "Check first" line, else its first caution. */
export function heldBack(e: Entry): string {
  return e.fit?.check[0]?.text ?? e.cautions[0] ?? "Its words match your mission only in part";
}

/** The plain search box above a tab's results: instant, with a clear button. It reads and clears the typed words
 *  only; the saved profile is never touched. */
export function SearchBox(p: { id: string; value: string; onInput: (v: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const clear = () => { p.onInput(""); input.current?.focus(); };
  return (
    <div class="field grow search-box">
      <label for={p.id}>Search these matches</label>
      <div class="search-wrap">
        <span class="search-icon"><IconSearch /></span>
        <input id={p.id} ref={input} type="search" value={p.value} autocomplete="off" spellcheck={false}
               placeholder="Title, funder, topic" aria-describedby={`${p.id}-count`}
               onInput={(e) => p.onInput((e.target as HTMLInputElement).value)}
               onKeyDown={(e) => { if (e.key === "Escape" && p.value) { e.preventDefault(); p.onInput(""); } }} />
        {p.value ? (
          <button type="button" class="search-clear" onClick={clear}>
            <IconClear /><span class="sr-only">Clear the search</span>
          </button>
        ) : null}
      </div>
    </div>
  );
}

/** How many matches the typed words found, said politely so a screen reader reads it once typing pauses. */
export function SearchCount(p: { id: string; text: string }) {
  return <p class="search-count quiet" id={`${p.id}-count`} role="status" aria-live="polite">{p.text}</p>;
}

/** "2 liked, 3 hidden", a way back for the last card hidden, and Reset. */
export function TasteNote(p: {
  note: string | null; undo: { text: string; run: () => void } | null; onReset: () => void; focusRef: preact.RefObject<HTMLParagraphElement | null>;
}) {
  if (!p.note && !p.undo) return null;
  return (
    <div class="taste-note">
      <p class="quiet" ref={p.focusRef} tabIndex={-1} role="status">
        {p.undo ? <span class="taste-undo">{p.undo.text}<button type="button" class="link-btn" onClick={p.undo.run}>Undo</button></span> : null}
        {p.note ? <span class="taste-count">Your picks: {p.note}.</span> : null}
      </p>
      {p.note ? <button type="button" class="btn taste-reset" onClick={p.onReset}>Reset<span class="sr-only"> your picks and show everything again</span></button> : null}
    </div>
  );
}

/** In place of the loading rows when a search failed (after its one retry): the reason again, where people look, and
 *  another go. Not a live region: the answer line above already says the reason once. The button keeps focus while
 *  it is busy. */
export const SearchFailed = ({ message, busy, onRetry }: { message: string; busy: boolean; onRetry: () => void }) => (
  <div class="note warn-note search-failed">
    <p>{`${SEARCH_FAILED_NOTE} ${message}`}</p>
    <button type="button" class="btn" {...busyBtn(busy, onRetry)}>{busy ? TRYING_AGAIN : TRY_AGAIN}</button>
  </div>
);

/** Props for a button that is busy or unavailable. It stays in the tab order and keeps keyboard focus (aria-disabled,
 *  never `disabled`, which drops focus to the page), says it is busy, and ignores presses until it is free. */
export const busyBtn = (busy: unknown, onClick?: () => void) => ({
  "aria-disabled": busy ? ("true" as const) : undefined,
  "aria-busy": busy ? ("true" as const) : undefined,
  onClick: (e: Event) => { if (busy) { e.preventDefault(); return; } onClick?.(); },
});
