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
/** One line per run, counts only: nothing that names a grant or a person. `error` says the run stopped early. */
export const logCounts = (fn: string, c: GuardCounts, error?: string) =>
  console.log(`stale-guard ${fn} ${JSON.stringify(error ? { ...c, error } : c)}`);

// ---------- what the export says ----------

// Days a source's data may be old (docs/freshness.md). The export doesn't carry a record's own limit yet, so it is read
// off the key, and a record that does carry `_old_after` uses that. A state call's limit is its state's refresh rhythm:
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

/** A lookup over the records of the sources that were loaded; a key whose source wasn't loaded can't be re-checked. */
export function lookupFrom(src: Records, now: Date): Lookup {
  const idx = new Map<string, Rec>();
  for (const kind of ["fed", "fdn", "fl"] as const) for (const r of src[kind] ?? []) idx.set(`${kind}:${r[ID[kind]]}`, r);
  return (key) => {
    const r = idx.get(key);
    if (r) return currentOf(key, r, now);
    return src[key.slice(0, key.indexOf(":")) as "fed"] ? null : undefined;
  };
}

/** The same, from the sources a search ranks. */
export const lookupFromSources = (s: RankSources, now: Date): Lookup =>
  lookupFrom({ fed: s.fed?.records as Rec[] | undefined, fdn: s.fdn?.records as unknown as Rec[] | undefined, fl: s.fl?.records as unknown as Rec[] | undefined }, now);

/** Where the export's files are read from, injected so the reminder job's loading can be tested. `records` is null for a
 *  file that isn't there; it throws when a file can't be read, which stops the run (nothing is sent unchecked).
 *  `foundationStates` is the export's index of each foundation's state ({ein: "FL"}), null while the export has none. */
export interface Files {
  programs(): Promise<Record<string, { file: string }>>;
  records(name: string): Promise<Rec[] | null>;
  foundationStates?(): Promise<Record<string, string> | null>;
}

/** A lookup for the keys one run of the reminder job will send. A program key whose state has no file is not in the
 *  export. A foundation key carries no state, and a foundation file is 3 to 13 MB gzipped of 60, too much to read in
 *  one run, so foundations are checked only through the export's ein-to-state index and read one state at a time; without
 *  the index they stay unchecked (undefined). */
export async function lookupForKeys(files: Files, keys: string[], now: Date): Promise<Lookup> {
  const of = (kind: string) => keys.filter((k) => k.startsWith(`${kind}:`));
  const out: Records = {};
  if (of("fed").length) {
    out.fed = await files.records("federal");
    if (!out.fed) throw new Error("the federal export is missing"); // the one source every account's reminders can lean on
  }
  if (of("fl").length) {
    const programs = await files.programs();
    const names = new Set<string>();
    for (const k of of("fl")) {
      const code = /^fl:(?:local-)?([a-z]{2})-/.exec(k)?.[1].toUpperCase();
      const file = !code || code === "FL" ? "florida" : programs[code]?.file;
      if (file) names.add(file);
    }
    const got = await Promise.all([...names].map((n) => files.records(n)));
    out.fl = got.flatMap((g) => g ?? []);
  }
  const index = of("fdn").length ? await files.foundationStates?.() : null;
  if (index) {
    const states = new Set(of("fdn").map((k) => index[k.slice(4)]).filter(Boolean));
    const got = await Promise.all([...states].map((st) => files.records(`foundations-${st}`)));
    out.fdn = got.flatMap((g) => g ?? []);
  }
  return lookupFrom(out, now);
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
