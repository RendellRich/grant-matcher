// "Funders to approach" for a free account (M6), built in the search function so nothing else can leak: for every
// funder its name, label, "Can we apply?" checks and filings link, and one full card (proof and peers) for the one
// funder the account has claimed. Paid accounts get the data files and rank the full list in the browser.
import { withoutCareOf } from "../accepting";
import { siteHref, type Entry } from "../entries";
import { expandCities, type ProfileForm } from "../profile";
import { placeName } from "../prospectproof";
import { isProspect, rankProspects, type Prospect } from "../prospects";
import type { ReadyCheck } from "../ready";
import { KINDS, toProfile, type RankSources } from "../rank";
import type { FoundationRec } from "../score";

/** "shown": the card is here. "own": none claimed, and this search can't claim one (an example profile). "elsewhere":
 *  claimed on a search in another state. "gone": claimed, but not on this list now. "none": nothing here can be a sample.
 *  "unavailable": the claim couldn't be read, so none is shown. */
export type SampleState = "shown" | "own" | "elsewhere" | "gone" | "none" | "unavailable";
export interface FreeRow { ein: string; name: string; kind: string; place: string; label: Prospect["label"]; url: string; ready: Pick<ReadyCheck, "key" | "state" | "label">[] }
export interface FreeProspects { total: number; rows: FreeRow[]; sample?: Prospect; sampleState: SampleState; sampleIn?: string }

export function rankForFree(f: ProfileForm, src: RankSources, now: Date = new Date()): Prospect[] {
  return rankProspects(src.fdn!.records, toProfile(f, now), f.state, expandCities(f.cities, src.counties), (r) => siteHref(r._site ?? ""), KINDS);
}

/** The sample to claim: the best fit that shows what Pro adds (a proof sentence and peers), else the best fit with
 *  anything from its listed grants. A funder whose names are hidden has neither, so it is never the sample. */
export function pickSample(list: Prospect[]): Prospect | undefined {
  return list.find((x) => x.proof.sentence && x.peers.length) ?? list.find((x) => x.proof.themes.length);
}

/** Who a funder to approach has funded is Pro's, so a free account's or a visitor's match card for one keeps its grants
 *  without the grantee names. `sample` is the EIN of the account's one full card, which keeps them. Judged without the
 *  profile's cities, and in every state the funder gives in, so changing a search can't bring the names back. A card whose
 *  record can't be found loses them too. */
export function withholdNames(entries: Entry[], f: ProfileForm, records: FoundationRec[], sample = "", now: Date = new Date()): Entry[] {
  const { today } = toProfile(f, now);
  return entries.map((e) => {
    if (e.source !== "fdn" || !e.grants?.length) return e;
    const ein = e.key.slice(4);
    if (ein === sample) return e;
    const r = records.find((x) => x.ein === ein);
    if (r && ![f.state, r.state, ...Object.keys(r.recipient_states ?? {})].some((s) => isProspect(r, today, s))) return e;
    return { ...e, grants: e.grants.map((g) => ({ ...g, to: "" })), namesWithheld: true };
  });
}

const filing = (u: unknown) => (typeof u === "string" && /^https:\/\//i.test(u) ? u : "");

/** Only what the card draws: no grant list beyond each grant's city and state (the county map). */
function card(x: Prospect): Prospect {
  const r = x.rec;
  const rec = {
    ein: r.ein, name: r.name, _name: r._name, city: r.city, _city: r._city, state: r.state, kind: r.kind, url: r.url, _site: r._site,
    hist: r.hist, recipient_states: r.recipient_states, sample_grants: (r.sample_grants ?? []).map((g) => ({ city: g.city, state: g.state })),
  } as unknown as Prospect["rec"];
  return {
    rec, score: x.score, label: x.label, why: x.why, check: x.check, facts: x.facts, history: x.history, approach: x.approach,
    ready: x.ready, proof: x.proof, door: x.door, peers: x.peers,
  };
}

/** `claimed` is the account's one sample as "ST:EIN": null when it has none yet, undefined when it couldn't be read.
 *  `stale`: the state's file is a slim copy from before the later grants kept their names (grantmatch/server_data.py),
 *  so no card can be drawn truthfully from it and none is claimed. */
export function freeProspects(list: Prospect[], state: string, claimed: string | null | undefined, own: boolean, stale = false): FreeProspects {
  const [st, ein] = (claimed ?? "").split(":");
  const found = st === state && !stale ? list.find((x) => x.rec.ein === ein) : undefined;
  const sampleState: SampleState = claimed === undefined || (stale && (claimed === null || st === state)) ? "unavailable"
    : claimed === null ? (own ? "none" : "own") : found ? "shown" : st === state ? "gone" : "elsewhere";
  const rows = list.filter((x) => x !== found).map((x): FreeRow => {
    const r = x.rec;
    return {
      ein: r.ein, name: withoutCareOf(r._name || r.name, r.ein), kind: r.kind ?? "Private foundation",
      place: [placeName({ city: r._city || r.city }), r.state].filter(Boolean).join(", "), label: x.label, url: filing(r.url),
      ready: x.ready.map(({ key, state: s, label }) => ({ key, state: s, label })),
    };
  });
  return { total: list.length, rows, ...(found ? { sample: card(found) } : {}), sampleState, ...(sampleState === "elsewhere" ? { sampleIn: st } : {}) };
}
