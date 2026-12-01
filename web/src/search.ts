// The plain search box above the results: type words, and the matches that have them come first. It only reads
// the entries on screen, so it never changes a score, the saved profile or what any other tab shows.
import type { Entry } from "./entries";

/** The words typed, lower case, without repeats. */
export function searchWords(q: string): string[] {
  return [...new Set(q.toLowerCase().replace(/["“”]/g, " ").split(/\s+/).filter(Boolean))];
}

const startsWord = (text: string, w: string) => new RegExp(`(^|[^\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "u").test(text);

/** How well an entry answers the words: more for its title, then its funder and number, then its description and
 *  reasons, then anything else on the card. A word at the start of a word counts a little more. 0 when a word is missing
 *  from the whole entry (the filter in entries.ts takes those out first). */
export function relevance(e: Entry, words: string[]): number {
  if (!words.length) return 0;
  const title = e.title.toLowerCase();
  const funder = [e.agency ?? "", e.catalog].join(" ").toLowerCase();
  const about = [e.summary ?? "", e.eligibility ?? "", ...e.fits, ...e.also].join(" ").toLowerCase();
  const rest = [...e.facts, ...e.cautions, ...e.status, ...(e.rows ?? []).map((r) => r.text ?? ""),
    ...(e.grants ?? []).map((g) => `${g.to} ${g.purpose}`)].join(" ").toLowerCase();
  let total = 0;
  for (const w of words) {
    let best = 0;
    if (title.includes(w)) best = startsWord(title, w) ? 10 : 8;
    else if (funder.includes(w)) best = startsWord(funder, w) ? 6 : 5;
    else if (about.includes(w)) best = startsWord(about, w) ? 3 : 2;
    else if (rest.includes(w)) best = 1;
    total += best;
  }
  // every word together in the title is a better answer than the words scattered about
  if (words.length > 1 && title.includes(words.join(" "))) total += 6;
  return total;
}

/** The entries with the best answers to the typed words first; ties keep their order. With nothing typed, as given. */
export function searchOrder<T extends Entry>(entries: T[], q: string): T[] {
  const words = searchWords(q);
  if (!words.length) return entries;
  return entries.map((e, i) => [e, relevance(e, words), i] as const)
    .sort((a, b) => b[1] - a[1] || a[2] - b[2]).map(([e]) => e);
}

/** The line under the box: how many strong and possible matches the words found. Said politely, so a screen reader
 *  hears it once typing pauses. */
export function searchCount(q: string, shown: number): string {
  const words = q.trim();
  if (!words) return "";
  if (!shown) return `No matches for "${words}". Try fewer or different words.`;
  return `${shown.toLocaleString("en-US")} ${shown === 1 ? "match" : "matches"} for "${words}".`;
}
