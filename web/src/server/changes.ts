// "Changed on your shortlist" in the weekly email (M3). There is no per-account diff in the data (changes.json is about the
// whole export), so this is the smallest thing that reads one: each saved shortlist item is looked up in the current export
// (the M2 guard) and compared with what the account saved: the close date in its snapshot. A date that moved, a record that
// is gone, a link that is dead and a close that has passed are changes. Stale data is not a change (the guard says "old"), so a
// refresh outage never reads as news. What was already told is remembered as signatures (accounts.digest_changed), so a change
// is said once.
import { dayWords } from "./mailer";
import { guard, type GuardCounts, type Lookup } from "./stale-guard";

/** One shortlisted grant as take_digest sends it: its key, title, link, and the close date it had when it was saved. */
export interface SavedItem { key: string; title: string; url: string; saved_close: string | null }

export interface Change { title: string; url: string; line: string }

/** Most changes one email lists; the rest are counted. */
export const CHANGE_LIMIT = 10;

const GONE = { unlisted: "No longer listed by its source", dead: "Its link no longer works" } as const;

/** What changed since the shortlist was saved. `reported` is what earlier emails said; null (never recorded) means this is the
 *  first look, so nothing is said and everything found is remembered. `all` is every signature found now, to remember. */
export function shortlistChanges(items: SavedItem[], lookup: Lookup, now: Date, reported: string[] | null):
  { changes: Change[]; all: string[]; counts: GuardCounts } {
  const g = guard(items.map((x) => ({ ...x, due: x.saved_close ?? undefined })), lookup, now);
  const found: (Change & { sig: string })[] = [];
  for (const x of g.kept) {
    if (!x.moved) continue;
    found.push({ title: x.title, url: x.url, sig: `${x.key}|moved|${x.moved.to}`,
      line: `Deadline moved from ${dayWords(x.moved.from)} to ${dayWords(x.moved.to)} (${x.moved.source}, checked ${dayWords(x.moved.checked)})` });
  }
  for (const { item, reason } of g.dropped) {
    if (reason === "old") continue; // out-of-date data says nothing about the grant
    const when = lookup(item.key)?.close ?? item.saved_close;
    found.push({ title: item.title, url: item.url, sig: `${item.key}|${reason}`,
      line: reason === "expired" ? `Closed${when ? ` on ${dayWords(when)}` : ""}` : GONE[reason] });
  }
  const told = new Set(reported ?? []);
  const changes = reported === null ? [] : found.filter((c) => !told.has(c.sig)).map(({ title, url, line }) => ({ title, url, line }));
  return { changes, all: found.map((c) => c.sig), counts: g.counts };
}
