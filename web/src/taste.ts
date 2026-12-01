// "More like this" and "Not for us": the person's own taste, kept in this browser only (no account, no server).
// Liked entries pull similar ones up the list; hidden entries leave it. Neither changes a score or a tier, so the
// counts, the exports and what is sent to ETO still say how well each grant fits the profile.
import { SEMANTIC_SPREAD } from "./score";
import { rowOf, similarities, type VectorSet } from "./vectors";

export const TASTE_KEY = "gm-taste";
/** Most entries remembered of each kind; the oldest drop off first. */
export const TASTE_MAX = 200;
/** Points a liked entry's closest neighbours gain when the list is ordered around the likes. */
export const LIKE_BOOST = 20;

export interface Taste { liked: string[]; hidden: string[] }
export const NO_TASTE: Taste = { liked: [], hidden: [] };

const keys = (v: unknown): string[] =>
  Array.isArray(v) ? [...new Set(v.filter((k): k is string => typeof k === "string" && k.length > 0 && k.length < 200))].slice(-TASTE_MAX) : [];

/** Reads what was stored; anything unreadable is no taste at all. */
export function parseTaste(raw: string | null): Taste {
  try {
    const v = raw ? JSON.parse(raw) : null;
    if (!v || typeof v !== "object") return NO_TASTE;
    const liked = keys(v.liked);
    return { liked, hidden: keys(v.hidden).filter((k) => !liked.includes(k)) };
  } catch {
    return NO_TASTE;
  }
}

export const isTasteEmpty = (t: Taste) => !t.liked.length && !t.hidden.length;

/** Likes an entry, or takes the like back. Liking one that was hidden brings it back. */
export function toggleLike(t: Taste, key: string): Taste {
  if (t.liked.includes(key)) return { ...t, liked: t.liked.filter((k) => k !== key) };
  return { liked: [...t.liked, key].slice(-TASTE_MAX), hidden: t.hidden.filter((k) => k !== key) };
}

/** Hides an entry, or brings it back. Hiding one that was liked takes the like away. */
export function toggleHide(t: Taste, key: string): Taste {
  if (t.hidden.includes(key)) return { ...t, hidden: t.hidden.filter((k) => k !== key) };
  return { liked: t.liked.filter((k) => k !== key), hidden: [...t.hidden, key].slice(-TASTE_MAX) };
}

/** "2 liked, 3 hidden"; null when there is nothing to say. */
export function tasteNote(t: Taste): string | null {
  if (isTasteEmpty(t)) return null;
  return `${t.liked.length.toLocaleString("en-US")} liked, ${t.hidden.length.toLocaleString("en-US")} hidden`;
}

/** The entries without the ones the person hid, and how many that took out. */
export function withoutHidden<T extends { key: string }>(entries: T[] | null, hidden: Set<string>): { entries: T[] | null; hidden: number } {
  if (!entries || !hidden.size) return { entries, hidden: 0 };
  const kept = entries.filter((e) => !hidden.has(e.key));
  return { entries: kept, hidden: entries.length - kept.length };
}

/** The average of some embedding rows, scaled to unit length; null when there are none (or they cancel out). */
export function meanVector(rows: ArrayLike<number>[]): number[] | null {
  if (!rows.length) return null;
  const out = new Array<number>(rows[0].length).fill(0);
  for (const r of rows) for (let i = 0; i < out.length; i++) out[i] += r[i];
  const norm = Math.sqrt(out.reduce((s, x) => s + x * x, 0));
  return norm > 1e-9 ? out.map((x) => x / norm) : null;
}

/** An entry key's record id: "fed:355824" is 355824. */
export const recordId = (key: string) => key.slice(key.indexOf(":") + 1);

/** The embedding rows of the liked entries, found in whichever loaded sets hold them. The key's prefix says the source. */
export function likedRows(liked: string[], sets: Record<string, VectorSet[]>): Float32Array[] {
  const rows: Float32Array[] = [];
  for (const key of liked) {
    const source = key.slice(0, key.indexOf(":"));
    for (const set of sets[source] ?? []) {
      const row = rowOf(set, recordId(key));
      if (row) { rows.push(row); break; }
    }
  }
  return rows;
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : 0;
};

/** How close each record in a set is to the liked ones, 0 to 1: its similarity to their average above the set's
 *  median, over the same spread the scorer uses (score.ts scaler). Keyed by record id. */
export function likeness(set: VectorSet, mean: ArrayLike<number>): Map<string, number> {
  const sims = similarities(set, mean);
  const base = median([...sims.values()]);
  const out = new Map<string, number>();
  for (const [id, s] of sims) out.set(id, Math.min(1, Math.max(0, (s - base) / SEMANTIC_SPREAD)));
  return out;
}

/** The entries ordered by score plus LIKE_BOOST times how like the liked ones they are, ties in their old order.
 *  With no likes, or no likeness yet, the list comes back as it was. */
export function arrangeByLikes<T extends { key: string; score: number }>(entries: T[], like: Map<string, number> | null): T[] {
  if (!like || !like.size) return entries;
  const rank = (e: T) => e.score + LIKE_BOOST * (like.get(recordId(e.key)) ?? 0);
  return entries.map((e, i) => [e, i] as const).sort((a, b) => rank(b[0]) - rank(a[0]) || a[1] - b[1]).map(([e]) => e);
}
