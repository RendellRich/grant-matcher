// What a search shows without the full data: how many strong and possible matches each source has, and the top
// few. A visitor gets the top three from the source with the most; a free account gets the ten best in every
// source. Runs in the search function (supabase/functions/search), on the same scoring code as the page, so the
// counts and the matches shown are exactly what a Pro search shows first.
import { federalEntry, floridaEntry, profileNarrow, type Entry, type SourceKey } from "../entries";
import { closedCard, factsOnly, laneOf, myCounties } from "../lanes";
import { expandCities, type ProfileForm } from "../profile";
import { isBlank, KINDS, rankFoundationLists, simFor, toProfile, type RankSources } from "../rank";
import { scoreFederal, scoreFlorida } from "../score";

export const PREVIEW_SIZE = 3;
/** What a free account sees in each source. */
export const FREE_SIZE = 10;

export interface Counts { strong: number; possible: number }
export interface Preview {
  /** Per source shown for this profile; a source without data for the state is left out. */
  counts: Partial<Record<SourceKey, Counts>>;
  /** The source with the most strong matches (then the most possible), or null when none match. */
  source: SourceKey | null;
  /** The matches shown, by source, best first. A free account's lists also carry every free-lane match past the limit,
   *  so what a list doesn't show (counts minus shown) never includes one. */
  lists: Partial<Record<SourceKey, Entry[]>>;
  /** With the meter on: the full entry behind each closed card, by cluster key. The server never sends it. */
  withheld?: Map<string, Entry>;
}

const good = <T extends { tier: string }>(xs: T[]) => xs.filter((x) => x.tier !== "Long shot");

/** Which sources the profile's funder choices show, the same rule as the page's tabs. */
export function shownSources(f: ProfileForm, hasPrograms: boolean): SourceKey[] {
  const out: SourceKey[] = [];
  if (f.funder_types.includes("federal")) out.push("fed");
  if (f.funder_types.some((t) => !["federal", "florida"].includes(t))) out.push("fdn", "acc");
  if (hasPrograms && f.funder_types.includes("florida")) out.push("fl");
  return out;
}

/** `every` shows `take` from each source plus the free lanes (a free account); otherwise only from the leading source
 *  (a visitor). `opened` is given only when the meter is on, for a free account: the cluster keys it opened this month.
 *  Those show in full, and so do the free lanes; the other matches inside `take` are closed cards. */
export function preview(f: ProfileForm, src: RankSources, vector: number[] | null, now: Date = new Date(), take = PREVIEW_SIZE,
  every = false, opened?: ReadonlySet<string>): Preview {
  if (isBlank(f)) return { counts: {}, source: null, lists: {} };
  const p = toProfile(f, now, src.counties);
  const hasKw = p.keywords.length > 0;
  const cities = expandCities(f.cities, src.counties);
  const hasPrograms = Boolean(src.fl) && f.state === (src.flState ?? "FL");
  const lists: Partial<Record<SourceKey, Entry[]>> = {};
  const mine = every ? myCounties(f.cities, src.counties) : new Set<string>();
  let split: ReturnType<typeof rankFoundationLists> | undefined;
  for (const k of shownSources(f, hasPrograms)) {
    // Entries are built for strong and possible matches only, with one exception: a free account's programs for its own
    // county stay in its list as long shots, shown as their lane says (lanes.ts). Long shots are never counted as matches.
    if (k === "fed" && src.fed) {
      lists.fed = good(scoreFederal(src.fed.records, p, simFor(src.fed.vecs, vector))).map((s) => federalEntry(s, hasKw, p));
    } else if ((k === "fdn" || k === "acc") && src.fdn) {
      // One scoring splits into the foundations accepting applications and the rest (rank.ts).
      split ??= rankFoundationLists(src.fdn.records, p, f.state, cities, simFor(src.fdn.vecs, vector), KINDS, false, true);
      lists[k] = split[k];
    } else if (k === "fl" && src.fl) {
      lists.fl = scoreFlorida(src.fl.records, p, simFor(src.fl.vecs, vector), false, cities)
        .filter((s) => s.tier !== "Long shot" || (s.rec.counties ?? []).some((c) => mine.has(c)))
        .map((s) => floridaEntry(s, hasKw, p, cities));
    }
  }
  const counts: Partial<Record<SourceKey, Counts>> = {};
  for (const [k, list] of Object.entries(lists) as [SourceKey, Entry[]][]) {
    const narrowed = profileNarrow(list, f, now).entries ?? [];
    // Matches first, whatever order the narrowing left, so an own-county long shot never takes a match's slot.
    const kept = [...narrowed.filter((e) => e.tier !== "Long shot"), ...narrowed.filter((e) => e.tier === "Long shot")];
    lists[k] = kept;
    counts[k] = { strong: kept.filter((e) => e.tier === "Strong").length, possible: kept.filter((e) => e.tier === "Possible").length };
  }
  const ranked = (Object.keys(counts) as SourceKey[])
    .filter((k) => counts[k]!.strong + counts[k]!.possible > 0)
    .sort((a, b) => counts[b]!.strong - counts[a]!.strong || counts[b]!.possible - counts[a]!.possible);
  const source = ranked[0] ?? null;
  const shown: Partial<Record<SourceKey, Entry[]>> = {};
  const withheld = new Map<string, Entry>();
  // A free account also gets a source whose only listings are its own-county long shots.
  const order = every ? [...ranked, ...(Object.keys(lists) as SourceKey[]).filter((k) => !ranked.includes(k) && lists[k]!.length)]
    : source ? [source] : [];
  for (const k of order) {
    shown[k] = !every ? lists[k]!.slice(0, take) : lists[k]!.flatMap((e, i) => {
      const lane = laneOf(e, mine);
      // An opened grant stays open, wherever it ranks now.
      if (e.cluster && opened?.has(e.cluster)) return [e];
      // An own-county long shot (kept above) is a plain free listing: never a closed card, so it never costs an open.
      if (i < take && e.tier !== "Long shot") {
        // The cluster key is the only key (docs/freshness.md); an entry from a file without one is not metered.
        if (!opened || !e.cluster || lane === "everyone" || lane === "account") return [e];
        withheld.set(e.cluster, e);
        return [closedCard(e, now)];
      }
      return !lane ? [] : [lane === "facts" ? factsOnly(e) : e];
    });
  }
  return { counts, source, lists: shown, ...(opened ? { withheld } : {}) };
}

/** The fields that make a search new. Changing anything else (deadlines, sizes, the hide list) refines the
 *  same search and is never counted again. */
export function searchSignature(f: ProfileForm): string {
  const sorted = (xs: string[]) => [...xs].sort();
  return JSON.stringify([
    f.mission.trim(), f.keywords.trim(), f.state, f.cities.trim().toLowerCase(),
    sorted(f.categories), sorted(f.focus_areas), sorted(f.ages), sorted(f.populations),
  ]);
}
