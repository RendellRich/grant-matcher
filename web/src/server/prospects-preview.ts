// "Funders to approach" for a free account (M6), built in the search function so nothing else can leak: for every
// funder its name, label, "Can we apply?" checks and filings link, and one full card (proof and peers) for the one
// funder the account has claimed. Paid accounts get the data files and rank the full list in the browser.
import { withoutCareOf } from "../accepting";
import { siteHref } from "../entries";
import { expandCities, type ProfileForm } from "../profile";
import { placeName } from "../prospectproof";
import { rankProspects, type Prospect } from "../prospects";
import type { ReadyCheck } from "../ready";
import { KINDS, toProfile, type RankSources } from "../rank";

/** "shown": the card is here. "own": none claimed, and this search can't claim one (an example profile). "elsewhere":
 *  claimed on a search in another state. "gone": claimed, but not on this list now. "none": nothing here can be a sample.
 *  "unavailable": the claim couldn't be read, so none is shown. */
export type SampleState = "shown" | "own" | "elsewhere" | "gone" | "none" | "unavailable";
export interface FreeRow { ein: string; name: string; kind: string; place: string; label: Prospect["label"]; url: string; ready: Pick<ReadyCheck, "key" | "state" | "label">[] }
export interface FreeProspects { total: number; rows: FreeRow[]; sample?: Prospect; sampleState: SampleState; sampleIn?: string }

export function rankForFree(f: ProfileForm, src: RankSources, now: Date = new Date()): Prospect[] {
  return rankProspects(src.fdn!.records, toProfile(f, now), f.state, expandCities(f.cities, src.counties), (r) => siteHref(r._site ?? ""), KINDS);
}

/** The search function reads a slim copy of each state's foundations (grantmatch/server_data.py): beyond the first 8
 *  listed grants a record has names only when it is marked `_proof`. An unmarked longer record can't be drawn truthfully. */
const whole = (x: Prospect, slim: boolean) => !slim || (x.rec.sample_grants?.length ?? 0) <= 8 || Boolean((x.rec as { _proof?: number })._proof);

/** The sample to claim: the best fit that shows what Pro adds (a proof sentence and peers), else the best fit with
 *  anything from its listed grants. A funder whose names are hidden has neither, so it is never the sample. */
export function pickSample(list: Prospect[], slim: boolean): Prospect | undefined {
  const can = list.filter((x) => whole(x, slim));
  return can.find((x) => x.proof.sentence && x.peers.length) ?? can.find((x) => x.proof.themes.length);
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

/** `claimed` is the account's one sample as "ST:EIN": null when it has none yet, undefined when it couldn't be read. */
export function freeProspects(list: Prospect[], state: string, claimed: string | null | undefined, own: boolean, slim: boolean): FreeProspects {
  const [st, ein] = (claimed ?? "").split(":");
  const found = st === state ? list.find((x) => x.rec.ein === ein && whole(x, slim)) : undefined;
  const sampleState: SampleState = claimed === undefined ? "unavailable" : claimed === null ? (own ? "none" : "own")
    : found ? "shown" : st === state ? "gone" : "elsewhere";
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
