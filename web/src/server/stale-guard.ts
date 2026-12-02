// The stale-data guard (M2). Before any email is built, each item is looked up again in the current export and dropped
// when its record is gone, its link is dead, it has closed, or the data behind it is older than its source's limit.
// A shortlisted federal or program date that moved is corrected, with the move said in the email. Pure: the clock and the
// export are passed in, so nothing here reads a network. Used by supabase/functions/weekly-email and deadline-reminders.
import { closeDate } from "../score";
import type { Entry } from "../entries";
import type { ProfileForm } from "../profile";
import type { RankSources } from "../rank";
import { ymd } from "../shortlist";
import { newStrong } from "./digest";
import type { ReminderAccount } from "./reminder-email";

/** What the current export says about one record. `close` is a date its source states: never an estimate (a federal
 *  forecast) and never one read from a 990 filing (foundations have none). */
export interface Current { close: string | null; dead: boolean; checked: string; oldAfter: number; source: string }

/** null: the record is no longer listed. undefined: its source wasn't loaded, so it could not be re-checked. */
export type Lookup = (key: string) => Current | null | undefined;

/** A date that moved: what the email says. All dates are yyyy-mm-dd. */
export interface Moved { from: string; to: string; source: string; checked: string }

export type Reason = "unlisted" | "dead" | "expired" | "old";
export interface GuardCounts { checked: number; kept: number; corrected: number; unchecked: number; dropped: Record<Reason, number> }
export interface GuardItem { key: string; due?: string; own?: boolean }

export const emptyCounts = (): GuardCounts => ({ checked: 0, kept: 0, corrected: 0, unchecked: 0, dropped: { unlisted: 0, dead: 0, expired: 0, old: 0 } });
export function addCounts(t: GuardCounts, c: GuardCounts): GuardCounts {
  const out = emptyCounts();
  for (const k of ["checked", "kept", "corrected", "unchecked"] as const) out[k] = t[k] + c[k];
  for (const r of Object.keys(out.dropped) as Reason[]) out.dropped[r] = t.dropped[r] + c.dropped[r];
  return out;
}
/** One line per run, counts only: nothing that names a grant or a person. `error` says the run stopped early, `skipped`
 *  that the export looked partial and the run was skipped whole. */
export const logCounts = (fn: string, c: GuardCounts, note: { error?: string; skipped?: string } = {}) =>
  console.log(`stale-guard ${fn} ${JSON.stringify({ ...c, ...note })}`);

// ---------- what the export says ----------

// Days a source's data may be old (docs/freshness.md). Every record the export writes carries its own `_old_after`
// (export_web.py), which is used; this table, read off the key, is the fallback for a record without one. A state call's limit is its state's refresh rhythm:
// daily 3 (CA, IL, IA, OH), weekly 10 (WV, NJ), the rest 14. Its key is "fl:<state code>-<id>" (the state modules' ids).
const OLD_AFTER = { fed: 3, fdn: 45, handKept: 90, call: 14, catalog: 10 };
const CALL_OLD_AFTER: Record<string, number> = { ca: 3, il: 3, ia: 3, oh: 3, wv: 10, nj: 10 };
const SOURCE = { fed: "Grants.gov", handKept: "the program's own page", call: "the state's grant list" };
const YMD = /^\d{4}-\d{2}-\d{2}/;

type Rec = Record<string, unknown>;

/** The guard's view of one export record (federal, foundation or program), by its key. */
export function currentOf(key: string, r: Rec, now: Date): Current {
  const kind = key.slice(0, key.indexOf(":"));
  const stamp = typeof r._checked === "string" && YMD.test(r._checked) ? r._checked.slice(0, 10) : "";
  const own = Number(r._old_after);
  let close: string | null = null, oldAfter: number, source: string;
  if (kind === "fed") {
    const d = r.status === "posted" ? closeDate(typeof r.close_date === "string" ? r.close_date : null, now) : null;
    close = d ? ymd(d) : null; oldAfter = OLD_AFTER.fed; source = SOURCE.fed;
  } else if (kind === "fl") {
    close = typeof r.closes === "string" && YMD.test(r.closes) ? r.closes.slice(0, 10) : null;
    const hand = Boolean(r.level), call = Boolean(r.status);
    oldAfter = hand ? OLD_AFTER.handKept : call ? CALL_OLD_AFTER[/^fl:([a-z]{2})-/.exec(key)?.[1] ?? ""] ?? OLD_AFTER.call : OLD_AFTER.catalog;
    source = hand ? SOURCE.handKept : SOURCE.call;
  } else {
    oldAfter = OLD_AFTER.fdn; source = "its IRS filing";
  }
  // _link "dead" is the only dead signal the export carries: grantmatch/freshness.py remember() sets it after one 404 or
  // 410, or after two unreachable checks on separate days, so it is not always "two checks". Federal, foundation and
  // Florida catalog links are not link-checked (docs/freshness.md), so those records are never dead here.
  return { close, dead: r._link === "dead", checked: stamp, oldAfter: own > 0 ? own : oldAfter, source };
}

type Records = Partial<Record<"fed" | "fdn" | "fl", Rec[] | null | undefined>>;
const ID: Record<string, string> = { fed: "id", fdn: "ein", fl: "id" };

/** A lookup over the records of the sources that were loaded; a key whose source wasn't loaded can't be re-checked. A key no
 *  record carries is looked for in the other records' `_also` (grantmatch/dedup.py: a forecast merged into its posting, or a
 *  program into the one it duplicates, keeps the removed record's key as `_also[].k`) before it counts as not listed. Such a
 *  key is answered with the record it was merged into, which is a posting with its own firm date, never the forecast's. */
export function lookupFrom(src: Records, now: Date): Lookup {
  const idx = new Map<string, Rec>();
  for (const kind of ["fed", "fdn", "fl"] as const) for (const r of src[kind] ?? []) idx.set(`${kind}:${r[ID[kind]]}`, r);
  // Built once, on the first key that no record carries. _also names a program file's removed records "st:" or "fl:"; the
  // page's key for any program is "fl:".
  let merged: Map<string, string> | undefined;
  const mergedInto = (key: string) => {
    if (!merged) {
      merged = new Map();
      for (const kind of ["fed", "fdn", "fl"] as const) {
        for (const r of src[kind] ?? []) {
          const also = r._also;
          for (const a of Array.isArray(also) ? (also as { k?: unknown }[]) : []) if (typeof a?.k === "string") merged.set(a.k.replace(/^st:/, "fl:"), `${kind}:${r[ID[kind]]}`);
        }
      }
    }
    return merged.get(key);
  };
  return (key) => {
    const r = idx.get(key);
    if (r) return currentOf(key, r, now);
    const kept = mergedInto(key);
    if (kept && idx.has(kept)) return currentOf(kept, idx.get(kept)!, now);
    return src[key.slice(0, key.indexOf(":")) as "fed"] ? null : undefined;
  };
}

/** The same, from the sources a search ranks. */
export const lookupFromSources = (s: RankSources, now: Date): Lookup =>
  lookupFrom({ fed: s.fed?.records as Rec[] | undefined, fdn: s.fdn?.records as unknown as Rec[] | undefined, fl: s.fl?.records as unknown as Rec[] | undefined }, now);

/** What the export's meta.json says about the files it wrote (grantmatch/export_web.py). `files` has one entry for every data
 *  file written, with its exact record count after the dedup pass; it leaves out the `.slim.json.gz` copies and the `.f16`
 *  vectors (docs/freshness.md, "For the email guard"). */
export interface Meta {
  states?: string[]; programs?: Record<string, { file: string }>; federal?: string; florida?: unknown;
  files?: Record<string, { records: number }>;
}

/** Why a record file that was just loaded can't be right, or null: meta.json's `files` has no entry for it, or the entry's
 *  count is not what loaded. An empty file would drop (or forget) every record in it, and a short one some of them. `file`
 *  is the name without `.json.gz`. */
export function emptyProblem(file: string, loaded: number, meta: Meta): string | null {
  const want = meta.files?.[`${file}.json.gz`]?.records;
  if (want === undefined) return `${file}.json.gz is not in meta.json files`;
  if (!loaded && want) return `${file} has no records`;
  return loaded === want ? null : `${file} has ${loaded} records, meta.json says ${want}`;
}

/** Thrown by a job that finds the export partly written after it has started; the run is skipped, not failed. */
export class PartialExport extends Error {}

/** Where the export's files are read from, injected so the loading can be tested. `records` is null for a file that isn't
 *  there; everything throws when it can't be read, which stops the run (nothing is sent unchecked). */
export interface Files {
  names(): Promise<Set<string>>;
  meta(): Promise<Meta>;
  records(name: string): Promise<Rec[] | null>;
  /** foundation-states.json: { "<nine-digit EIN>": ["<state>", ...] }, the foundations-<state> files that hold the EIN; null if absent. */
  foundationStates(): Promise<Record<string, string[]> | null>;
}

const LISTED = 1000; // the most files the bucket listing returns (supabase storage list, limit 1000)

/** Why the export looks partly written, or null. A run on a partial export checks against records that are missing, so it
 *  is skipped whole: nothing is sent, dropped or marked. meta.json is written last and lists every data file with its record
 *  count; the `.slim.json.gz` copies and `.f16` vectors are not in that list, so they are checked here. Without `files` in
 *  meta the export is an old one and can't be told from a partial one. */
export function exportProblem(names: Set<string>, meta: Meta): string | null {
  if (!names.has("meta.json")) return "meta.json missing";
  if (names.size >= LISTED) return `the file list may be cut off at ${LISTED}`;
  const files = meta.files;
  if (!files || !Object.keys(files).length) return "meta.json has no files list";
  if (!meta.federal) return "meta.json has no federal date";
  if (!files["federal.json.gz"]?.records) return "federal.json.gz has no records";
  if (!names.has("foundation-states.json")) return "foundation-states.json missing";
  for (const name of Object.keys(files).sort()) {
    if (!names.has(name)) return `${name} missing`;
    if (!name.endsWith(".json.gz")) continue;
    const base = name.slice(0, -".json.gz".length);
    if (!names.has(`${base}.f16`)) return `${base}.f16 missing`;
    if (base.startsWith("foundations-") && !names.has(`${base}.slim.json.gz`)) return `${base}.slim.json.gz missing`;
  }
  // What meta names must be in its own list.
  if (meta.florida !== undefined && !files["florida.json.gz"]) return "florida.json.gz is not in meta.json files";
  for (const p of Object.values(meta.programs ?? {})) if (!files[`${p.file}.json.gz`]) return `${p.file}.json.gz is not in meta.json files`;
  for (const st of meta.states ?? []) if (!files[`foundations-${st}.json.gz`]) return `foundations-${st}.json.gz is not in meta.json files`;
  return null;
}

/** Why the foundation index can't be trusted, or null: it is empty or not the { EIN: [states] } shape, it names a state with
 *  no foundation file, or a foundation file has no funder pointing to it (the index is cut short). */
export function indexProblem(index: Record<string, string[]>, meta: Meta): string | null {
  const pointed = new Set<string>();
  for (const states of Object.values(index)) {
    if (!Array.isArray(states)) return "foundation-states.json is not { EIN: [states] }";
    for (const st of states) pointed.add(st);
  }
  if (!pointed.size) return "foundation-states.json is empty";
  const files = meta.files ?? {};
  for (const st of pointed) if (!files[`foundations-${st}.json.gz`]) return `foundation-states.json names ${st}, which has no foundation file`;
  for (const name of Object.keys(files)) {
    const st = /^foundations-([A-Z]{2})\.json\.gz$/.exec(name)?.[1];
    if (st && files[name].records && !pointed.has(st)) return `no funder in foundation-states.json points to foundations-${st}`;
  }
  return null;
}

const digits = (s: string) => s.replace(/\D/g, "");

/** A lookup for the keys one run of the reminder job will send, or the reason the export can't be trusted for this run.
 *  A program key whose state has no file is not in the export. A foundation is found through the index: its EIN lists the
 *  foundations-<state> files that hold it, which are read one at a time (a funder shipped in several is looked for in each
 *  until found), and an EIN the index lacks, or found in none of its files, is gone. Every record file loaded must hold exactly
 *  the records meta.json says. Throws when a file can't be read. */
export async function lookupForKeys(files: Files, keys: string[], now: Date): Promise<{ lookup: Lookup } | { skip: string }> {
  const of = (kind: string) => keys.filter((k) => k.startsWith(`${kind}:`));
  const names = await files.names();
  if (!names.has("meta.json")) return { skip: "meta.json missing" };
  const meta = await files.meta();
  const problem = exportProblem(names, meta);
  if (problem) return { skip: problem };
  const out: Records = {};
  if (of("fed").length) {
    out.fed = await files.records("federal");
    if (!out.fed) throw new Error("the federal export is missing");
    const bad = emptyProblem("federal", out.fed.length, meta);
    if (bad) return { skip: bad };
  }
  if (of("fl").length) {
    const wanted = new Set<string>();
    for (const k of of("fl")) {
      const code = /^fl:(?:local-)?([a-z]{2})-/.exec(k)?.[1].toUpperCase();
      const file = !code || code === "FL" ? (meta.florida !== undefined ? "florida" : undefined) : meta.programs?.[code]?.file;
      if (file) wanted.add(file);
    }
    out.fl = [];
    for (const name of wanted) {
      const got = (await files.records(name)) ?? [];
      const bad = emptyProblem(name, got.length, meta);
      if (bad) return { skip: bad };
      out.fl.push(...got);
    }
  }
  const base = lookupFrom(out, now);
  const fdnKeys = of("fdn");
  if (!fdnKeys.length) return { lookup: base };
  const index = await files.foundationStates();
  if (!index) return { skip: "foundation-states.json unreadable" };
  const bad = indexProblem(index, meta);
  if (bad) return { skip: bad };
  // The files to read are the index's states for each EIN: the states of the files the record ships in, which need not be the
  // record's own `state`. Each file is read once, in turn, answers are kept and its records let go, so memory stays one file.
  const listed = (key: string) => index[digits(key.slice(4))] ?? [];
  const found = new Map<string, Current | null>();
  const pending = new Set(fdnKeys);
  for (const st of [...new Set(fdnKeys.flatMap(listed))].sort()) {
    const here = [...pending].filter((k) => listed(k).includes(st));
    if (!here.length) continue;
    const got = (await files.records(`foundations-${st}`)) ?? [];
    const wrong = emptyProblem(`foundations-${st}`, got.length, meta);
    if (wrong) return { skip: wrong };
    const look = lookupFrom({ fdn: got }, now);
    for (const k of here) {
      const cur = look(k);
      if (cur) { found.set(k, cur); pending.delete(k); }
    }
  }
  return { lookup: (key) => (key.startsWith("fdn:") ? found.get(key) ?? null : base(key)) };
}

// ---------- the guard ----------

/** The day in US Eastern time (the job's clock is UTC), as yyyy-mm-dd. */
export const easternDay = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "America/New_York" });
const dayNumber = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 86_400_000;
export const daysBetween = (from: string, to: string) => Math.round(dayNumber(to) - dayNumber(from));

/** Keeps the items still worth sending. A kept item whose own `due` differs from the source's stated date is returned with
 *  that date and a `moved` note, unless the person set the date (`own`) or the source's date is an estimate (then there is
 *  no `close` and the item is left as it was). */
export function guard<T extends GuardItem>(items: T[], lookup: Lookup, now: Date):
  { kept: (T & { moved?: Moved })[]; dropped: { item: T; reason: Reason }[]; counts: GuardCounts } {
  const today = easternDay(now);
  const counts = emptyCounts();
  const kept: (T & { moved?: Moved })[] = [];
  const dropped: { item: T; reason: Reason }[] = [];
  const drop = (item: T, reason: Reason) => { dropped.push({ item, reason }); counts.dropped[reason]++; };
  for (const item of items) {
    counts.checked++;
    const cur = lookup(item.key);
    if (cur === undefined) { counts.unchecked++; counts.kept++; kept.push(item); continue; }
    const end = cur?.close ?? item.due ?? "";
    if (cur === null) drop(item, "unlisted");
    else if (cur.dead) drop(item, "dead");
    else if (end && end < today) drop(item, "expired");
    else if (!cur.checked || daysBetween(cur.checked, today) > cur.oldAfter) drop(item, "old");
    else if (item.due && cur.close && cur.close !== item.due && item.own !== true) {
      counts.corrected++; counts.kept++;
      kept.push({ ...item, due: cur.close, moved: { from: item.due, to: cur.close, source: cur.source, checked: cur.checked } });
    } else { counts.kept++; kept.push(item); }
  }
  return { kept, dropped, counts };
}

/** One reminder account's items after the guard, with the days recounted for a date that moved. */
export function guardReminders(a: ReminderAccount, lookup: Lookup, now: Date):
  { account: ReminderAccount; dropped: { item: ReminderAccount["items"][number]; reason: Reason }[]; counts: GuardCounts } {
  const g = guard(a.items, lookup, now);
  const today = easternDay(now);
  const items = g.kept.map((x) => (x.moved ? { ...x, days: daysBetween(today, x.due) } : x));
  return { account: { ...a, items }, dropped: g.dropped, counts: g.counts };
}

/** newStrong, then the guard: the matches worth emailing, and every strong match to remember. A dropped match isn't
 *  remembered, so it can still come up as new once its record is good again. */
export function freshChecked(f: ProfileForm, src: RankSources, vector: number[] | null, seen: string[] | null, now: Date):
  { fresh: Entry[]; all: string[]; counts: GuardCounts } {
  const s = newStrong(f, src, vector, seen, now);
  const g = guard(s.fresh, lookupFromSources(src, now), now);
  const gone = new Set(g.dropped.map((d) => d.item.key));
  return { fresh: g.kept, all: s.all.filter((k) => !gone.has(k)), counts: g.counts };
}
