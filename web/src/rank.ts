// The ranking that turns a saved profile and the data into each source's list of entries. The page and the
// background scorer (scripts/score-eto.ts) both use it, so ETO's strong-match count is the same wherever it is made.
import { acceptingEntry, acceptingFor, type Accepting } from "./accepting";
import { federalEntry, floridaEntry, foundationEntry, type Entry, type SourceKey } from "./entries";
import { myCounties } from "./lanes";
import { expandCities, profileKeywords, profileMinorKeywords, type ProfileForm } from "./profile";
import { queryText as cleanQuery, scoreFederal, scoreFlorida, scoreFoundations, type FederalRec, type FloridaRec, type FoundationRec, type Profile } from "./score";
import { strongKeys } from "./seen";
import { similarities, type VectorSet } from "./vectors";

/** The kinds of foundation shown until someone narrows them. */
export const KINDS = ["Private foundation", "Community foundation", "Public foundation", "United Way or federated fund"];

/** The text the meaning model reads for a profile. */
export const queryText = (f: ProfileForm) => cleanQuery(f.mission, f.keywords, f.cities);

/** The results tab to show when a new result arrives. The tab on screen stays when the person picked it since the
 *  search began, when it has cards in this result, or when it isn't a source tab (Shortlist, Local and Posted are only
 *  opened by the person). Otherwise the first tab in order that has cards: a visitor's preview fills only its leading
 *  source, so a first visit doesn't land on an empty tab. */
export function resultTab(order: readonly SourceKey[], withCards: readonly SourceKey[], current: string, picked: boolean): string {
  const source = ["fed", "fdn", "acc", "fl"].includes(current);
  if (current && (picked || !source || (withCards as readonly string[]).includes(current))) return current;
  return order.find((k) => withCards.includes(k)) ?? order[0] ?? current;
}

/** True when there's nothing to match on. */
export const isBlank = (f: ProfileForm) => !f.mission.trim() && !f.keywords.trim() && !f.focus_areas.length;

/** The scorer's view of a saved profile, as of today. `counties`: the state's counties and their places, so the
 *  profile's own county programs earn their points. */
export function toProfile(f: ProfileForm, now: Date = new Date(), counties: Record<string, string[]> | null = null): Profile {
  return {
    counties: [...myCounties(f.cities, counties)],
    mission: f.mission, keywords: profileKeywords(f), has501c3: f.has_501c3,
    budgetBand: f.budget_band, canCostShare: f.can_cost_share, categories: f.categories,
    includeForecasted: f.include_forecasted, minDaysLeft: f.min_days_left,
    today: new Date(now.getFullYear(), now.getMonth(), now.getDate()),
    fiscalSponsor: f.fiscal_sponsor, delivery: f.delivery, minorKeywords: profileMinorKeywords(f),
    yearFounded: f.year_founded ? +f.year_founded : null, state: f.state, registrations: f.registrations,
  };
}

type Sim = Map<string, number> | null;
export const simFor = (vecs: VectorSet, vector: number[] | null) => (vector ? similarities(vecs, vector) : null);

/** Federal entries from scored rows; the page keeps the scored rows too, for its exports. */
export const federalEntries = (scored: ReturnType<typeof scoreFederal>, p: Profile): Entry[] =>
  scored.map((s) => federalEntry(s, p.keywords.length > 0, p));

export const rankFederal = (records: FederalRec[], p: Profile, sim: Sim): Entry[] => federalEntries(scoreFederal(records, p, sim), p);

export const rankFoundations = (records: FoundationRec[], p: Profile, state: string, cities: string[], sim: Sim,
  kinds: string[] = KINDS, preselected = false): Entry[] =>
  scoreFoundations(records.filter((r) => kinds.includes(r.kind || "Private foundation")), p, state, cities, sim, preselected)
    .map((s) => foundationEntry(s, state, p.keywords.length > 0, cities, p));

const acceptingCache = new WeakMap<object, { day: string; by: Map<string, Accepting> }>();

/** The foundation matches in two lists: the foundations whose filings give how to apply or a deadline (accepting.ts), as their
 *  own group, and every other foundation. Both come from one scoring of the state's file, so a foundation's score is the same
 *  wherever it is shown, and each foundation is on one list only. */
export function rankFoundationLists(records: FoundationRec[], p: Profile, state: string, cities: string[], sim: Sim,
  kinds: string[] = KINDS, preselected = false, strongOrPossible = false): { fdn: Entry[]; acc: Entry[] } {
  const day = p.today.toDateString();
  let hit = acceptingCache.get(records);
  if (!hit || hit.day !== day) {
    const by = new Map<string, Accepting>();
    for (const r of records) { const a = acceptingFor(r, p.today); if (a) by.set(r.ein, a); }
    acceptingCache.set(records, (hit = { day, by }));
  }
  const fdn: Entry[] = [], acc: Entry[] = [];
  const scored = scoreFoundations(records.filter((r) => kinds.includes(r.kind || "Private foundation")), p, state, cities, sim, preselected);
  for (const s of scored) {
    if (strongOrPossible && s.tier === "Long shot") continue; // a preview never builds entries for long shots
    const e = foundationEntry(s, state, p.keywords.length > 0, cities, p);
    const a = hit.by.get(s.rec.ein);
    if (a) acc.push(acceptingEntry(e, a, s.rec)); else fdn.push(e);
  }
  return { fdn, acc };
}

export const rankFlorida = (records: FloridaRec[], p: Profile, sim: Sim, earmarks = false, cities: string[] = []): Entry[] =>
  scoreFlorida(records, p, sim, earmarks, cities).map((s) => floridaEntry(s, p.keywords.length > 0, p, cities));

interface Loaded<T> { records: T[]; vecs: VectorSet }
export interface RankSources {
  fed: Loaded<FederalRec> | null;
  fdn: Loaded<FoundationRec> | null;
  /** The state's programs, and the state they are for (Florida unless said). */
  fl: Loaded<FloridaRec> | null;
  flState?: string;
  counties: Record<string, string[]> | null;
}

/** Every source's entries for a saved profile, with the page's starting settings. */
export function rankAll(f: ProfileForm, src: RankSources, vector: number[] | null, now: Date = new Date()) {
  if (isBlank(f)) return { fed: null, fdn: null, fl: null, acc: null };
  const p = toProfile(f, now, src.counties);
  const cities = expandCities(f.cities, src.counties);
  const lists = src.fdn ? rankFoundationLists(src.fdn.records, p, f.state, cities, simFor(src.fdn.vecs, vector)) : null;
  return {
    fed: src.fed ? rankFederal(src.fed.records, p, simFor(src.fed.vecs, vector)) : null,
    fdn: lists ? lists.fdn : null,
    acc: lists ? lists.acc : null,
    fl: src.fl && f.state === (src.flState ?? "FL") ? rankFlorida(src.fl.records, p, simFor(src.fl.vecs, vector), false, cities) : null,
  };
}

const day = (ms: number | null | undefined) => {
  if (ms == null || !Number.isFinite(ms)) return null;
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** The strong entries, once each, in key order: what ETO counts, with a name, funder and deadline for each. */
export function strongItems(lists: (Entry[] | null)[], max = 2000): { k: string; title: string; funder: string | null; deadline: string | null }[] {
  const keys = new Set(strongKeys(lists, max));
  const byKey = new Map<string, Entry>();
  for (const list of lists) for (const e of list ?? []) if (keys.has(e.key) && !byKey.has(e.key)) byKey.set(e.key, e);
  return [...keys].map((k) => {
    const e = byKey.get(k)!;
    const funder = e.source === "fed" ? e.agency ?? null : e.source === "fdn" ? e.title : null;
    return { k, title: e.title.slice(0, 200), funder: funder ? funder.slice(0, 200) : null, deadline: day(e.sortClose) };
  });
}
