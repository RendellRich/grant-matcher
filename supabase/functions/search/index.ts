// The search gate. The page calls this with a profile and its mission vector.
//
//  - A visitor gets a preview: how many strong and possible matches each source has, and the top three
//    (src/server/preview.ts, the page's own scoring).
//  - A free account gets the counts and the top ten in every source, the same way.
//  - An active Pro or Consultant account gets short-lived links to the data files for its state, and the page
//    ranks them itself, the way it always has.
// public.record_search() says which plan the account has and logs each search once a month, as a hash.
//
// "Funders to approach" (web/src/server/prospects-preview.ts): a free account also gets every prospect's name and
// "Can we apply?" checks, and one full card, the one public.claim_sample_prospect() holds for it. A visitor gets none.
// It is not behind METER, and uses no full grant. If it fails, the search is answered without it.
// So that this holds, a visitor's and a free account's foundation match cards (opened ones too) don't name the grantees
// of a funder that is also one to approach, except the claimed sample (withholdNames).
//
// The meter (off unless the secret METER is "on", docs/billing.md): a free account's matches come as closed cards, and
// { ...the same search, "open": cluster key } opens one, counted by public.free_opens_month(). The account comes from
// the verified token, and the plan, month, limit and key are all checked here. Paid, trial and ETO accounts get the
// full results above and never reach it. If the meter can't be reached, the search is answered as with the meter off.
//
// The notice (off unless METER_NOTICE is "on"): before the meter starts, a signed-in free account's reply also carries
// METER_START, the day it starts (the page's notice, and one line on its Plans view). Not sent once the meter is on or
// from that day (US Eastern). An account that hid the notice for that day also gets noticeHidden.
//
// It also counts funnel events (public.funnel_daily, _shared/funnel.ts), with nothing about who sent them: its
// own searches and previews, and { "event": name } from the page.
//
// The data lives in the private "data" bucket, which only the service role reads. Built into one file by
// `npm run build:fn` in web/, which bundles the scoring code, and deployed with that file as index.ts.
import { FREE_SIZE, PREVIEW_SIZE, preview, searchSignature, shownSources } from "../../../web/src/server/preview";
import type { Entry } from "../../../web/src/entries";
import { freeProspects, pickSample, rankForFree, withholdNames } from "../../../web/src/server/prospects-preview";
import { noCharge, NOTICE_HIDDEN } from "../../../web/src/lanes";
import { METER_SIZE } from "../../../web/src/plancopy";
import { parseProfile, type ProfileForm } from "../../../web/src/profile";
import { isBlank, type RankSources } from "../../../web/src/rank";
import { decodeF16 } from "../../../web/src/vectors";
import { bump, PAGE_EVENTS } from "../_shared/funnel";

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (req: Request) => Response | Promise<Response>): void;
};

/** Lets funnel counts finish after the reply is sent, so a search never waits on them. On Supabase, EdgeRuntime.waitUntil
 *  keeps the worker alive until they do; elsewhere (tests, local runs) they simply run. A count lost to a worker that
 *  stops early is acceptable. */
function afterReply(work: Promise<unknown>): void {
  const quiet = work.catch(() => undefined); // counting is never worth an error
  const runtime = (globalThis as { EdgeRuntime?: { waitUntil?: (p: Promise<unknown>) => void } }).EdgeRuntime;
  if (typeof runtime?.waitUntil === "function") runtime.waitUntil(quiet);
}

const BASE = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/$/, "");
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const PUBLIC_KEY = (() => {
  try { return JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}").default ?? Deno.env.get("SUPABASE_ANON_KEY") ?? ""; } catch { return Deno.env.get("SUPABASE_ANON_KEY") ?? ""; }
})();
const BUCKET = "data";
const LINK_SECONDS = 15 * 60;
const LIST_SECONDS = 5 * 60;
const DIM = 384;
const MAX_BODY = 64_000;
const ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") ?? "https://grantmatcher.solutionsbyrich.com,https://rendellrich.github.io,http://localhost:5173,http://localhost:4173").split(",").map((s) => s.trim());

// ---------- storage ----------
const service = { Authorization: `Bearer ${SERVICE}`, apikey: SERVICE };
let listing: { at: number; tags: Map<string, string> } | null = null;

/** Each file's eTag, so a cached copy is used until the data is replaced. */
async function tags(): Promise<Map<string, string>> {
  if (listing && Date.now() - listing.at < LIST_SECONDS * 1000) return listing.tags;
  const res = await fetch(`${BASE}/storage/v1/object/list/${BUCKET}`, {
    method: "POST", headers: { ...service, "Content-Type": "application/json" },
    body: JSON.stringify({ prefix: "", limit: 1000, offset: 0, sortBy: { column: "name", order: "asc" } }),
  });
  if (!res.ok) throw new Error(`list ${res.status}`);
  const rows = (await res.json()) as { name: string; updated_at?: string; metadata?: { eTag?: string } }[];
  listing = { at: Date.now(), tags: new Map(rows.filter((r) => r.metadata).map((r) => [r.name, String(r.metadata?.eTag ?? r.updated_at ?? "")])) };
  return listing.tags;
}

async function download(name: string): Promise<Uint8Array<ArrayBuffer>> {
  const res = await fetch(`${BASE}/storage/v1/object/authenticated/${BUCKET}/${name}`, { headers: service });
  if (!res.ok) throw new Error(`${name} ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

async function parseJson<T>(bytes: Uint8Array<ArrayBuffer>): Promise<T> {
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
    return JSON.parse(await new Response(stream).text()) as T;
  }
  return JSON.parse(new TextDecoder().decode(bytes)) as T;
}

// One worker keeps the small files and one state's foundations: California's alone is about 100 MB once read.
const memo = new Map<string, { tag: string; value: unknown }>();
async function cached<T>(name: string, make: () => Promise<T>): Promise<T | null> {
  const tag = (await tags()).get(name.split("|")[0]);
  if (tag === undefined) return null;
  const hit = memo.get(name);
  if (hit && hit.tag === tag) return hit.value as T;
  if (name.startsWith("foundations-")) for (const k of [...memo.keys()]) if (k.startsWith("foundations-")) memo.delete(k);
  const value = await make();
  memo.set(name, { tag, value });
  return value;
}

const json = <T>(name: string) => cached<T>(name, async () => parseJson<T>(await download(name)));

/** A source for the preview. Foundations come from their slim copy (grantmatch/server_data.py) when there is one. */
async function source<T>(name: string) {
  const have = await tags();
  if (!have.has(`${name}.f16`)) return null;
  const file = have.has(`${name}.slim.json.gz`) ? `${name}.slim.json.gz` : `${name}.json.gz`;
  return cached(`${file}|source`, async () => {
    const [payload, raw] = await Promise.all([
      parseJson<{ records: T[]; vec_ids: string[]; dim: number; proof?: number }>(await download(file)),
      download(`${name}.f16`),
    ]);
    const buf = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer;
    // A slim copy uploaded before grantmatch/server_data.py marked them has lost the names a sample card reads.
    const stale = file !== `${name}.json.gz` && payload.proof !== 1;
    return { records: payload.records, vecs: decodeF16(buf, payload.vec_ids, payload.dim), stale };
  });
}

interface Meta { states: string[]; programs?: Record<string, { file: string }> }

/** The data files a profile in this state uses, by source. */
function filesFor(meta: Meta, state: string): Record<"fed" | "fdn" | "fl", string | null> {
  return {
    fed: "federal",
    fdn: meta.states.includes(state) ? `foundations-${state}` : null,
    fl: state === "FL" ? "florida" : meta.programs?.[state]?.file ?? null,
  };
}

async function sign(names: string[]): Promise<Map<string, string>> {
  const res = await fetch(`${BASE}/storage/v1/object/sign/${BUCKET}`, {
    method: "POST", headers: { ...service, "Content-Type": "application/json" },
    body: JSON.stringify({ expiresIn: LINK_SECONDS, paths: names }),
  });
  if (!res.ok) throw new Error(`sign ${res.status}`);
  const rows = (await res.json()) as { path: string; signedURL?: string; error?: string | null }[];
  return new Map(rows.filter((r) => r.signedURL).map((r) => [r.path, `${BASE}/storage/v1${r.signedURL}`]));
}

// ---------- accounts ----------
/** The verified token's user id and the start day whose meter notice this person hid, or null when the token isn't a
 *  signed-in person's. */
async function userOf(token: string | null): Promise<{ id: string; hid: unknown } | null> {
  if (!token || token.split(".").length !== 3) return null;
  const res = await fetch(`${BASE}/auth/v1/user`, { headers: { apikey: PUBLIC_KEY, Authorization: `Bearer ${token}` } });
  if (!res.ok) return null;
  const body = (await res.json().catch(() => ({}))) as { id?: unknown; user_metadata?: Record<string, unknown> | null };
  return { id: String(body.id ?? ""), hid: body.user_metadata?.[NOTICE_HIDDEN] };
}

/** The meter's start day to tell a free account about (docs/billing.md), or null. A missing or impossible METER_START
 *  sends nothing. */
function noticeStart(): string | null {
  const start = Deno.env.get("METER_START") ?? "";
  if (Deno.env.get("METER_NOTICE") !== "on" || Deno.env.get("METER") === "on") return null;
  const day = new Date(`${start}T00:00:00Z`);
  if (Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== start) return null;
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" }) < start ? start : null;
}

interface Opens { keys: string[]; spent: boolean; resets: string }
/** This month's opened keys, after opening `key` when one is given and the account has room. null when the meter can't
 *  be reached, and the search goes through unmetered. The log gets a status or an error's kind, never its text, which
 *  could carry the account or the key. */
async function freeOpens(owner: string, key: string | null = null): Promise<Opens | null> {
  const failed = (why: string | number) => { console.error("meter unavailable, served unmetered:", why); return null; };
  try {
    const res = await fetch(`${BASE}/rest/v1/rpc/free_opens_month`, {
      method: "POST", headers: { ...service, "Content-Type": "application/json" },
      body: JSON.stringify({ p_owner: owner, p_limit: METER_SIZE, p_key: key }),
      signal: AbortSignal.timeout(3000), // a hung call must not hold the search
    });
    if (!res.ok) return failed(res.status);
    const body = (await res.json()) as Opens | null;
    return Array.isArray(body?.keys) ? body : failed("unexpected answer");
  } catch (e) {
    return failed(e instanceof Error ? e.name : "error");
  }
}
const meterOf = (o: Opens) => ({ left: Math.max(0, METER_SIZE - o.keys.length), resets: o.resets });

/** The account's one free sample as "ST:EIN", claiming `pick` first when it has none. undefined when the database
 *  can't say, and then no sample is shown. */
async function claimSample(owner: string, pick: string | null): Promise<string | null | undefined> {
  try {
    const res = await fetch(`${BASE}/rest/v1/rpc/claim_sample_prospect`, {
      method: "POST", headers: { ...service, "Content-Type": "application/json" },
      body: JSON.stringify({ p_owner: owner, p_pick: pick }),
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) { console.error("sample unavailable:", res.status); return undefined; }
    const held = (await res.json()) as unknown;
    return typeof held === "string" ? held : held === null ? null : undefined;
  } catch (e) {
    console.error("sample unavailable:", e instanceof Error ? e.name : "error");
    return undefined;
  }
}

/** A free account's "Funders to approach", or nothing when the profile doesn't ask for foundations. */
async function prospectsFor(owner: string, form: ProfileForm, src: RankSources & { fdn: { stale?: boolean } | null }, own: boolean) {
  if (!src.fdn || isBlank(form) || !shownSources(form, false).includes("fdn")) return undefined;
  try {
    const list = rankForFree(form, src);
    const stale = src.fdn.stale === true;
    // Only the person's own work claims the sample, so looking at an example profile doesn't use it up. The pick is
    // the server's: the page can say "this is mine", never which funder. A claim is for good, so none is made from an
    // old file that could only offer a funder with few listed grants.
    const pick = own && !stale ? pickSample(list) : undefined;
    return freeProspects(list, form.state, await claimSample(owner, pick ? `${form.state}:${pick.rec.ein}` : null), own, stale);
  } catch (e) {
    console.error("prospects failed:", e instanceof Error ? e.message : String(e));
    return undefined;
  }
}

interface Count { full: boolean; plan?: string; repeat?: boolean }
async function recordSearch(token: string, sig: string): Promise<Count> {
  const res = await fetch(`${BASE}/rest/v1/rpc/record_search`, {
    method: "POST",
    headers: { apikey: PUBLIC_KEY, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ p_sig: sig }),
  });
  if (!res.ok) throw new Error(`record_search ${res.status}`);
  return (await res.json()) as Count;
}

async function sha256(text: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// ---------- the request ----------
function cors(origin: string | null): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": origin && ORIGINS.includes(origin) ? origin : ORIGINS[0],
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
}

function reply(origin: string | null, status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors(origin), "Content-Type": "application/json" } });
}

function readVector(v: unknown): number[] | null {
  return Array.isArray(v) && v.length === DIM && v.every((x) => typeof x === "number" && Number.isFinite(x)) ? v : null;
}

export async function handle(req: Request): Promise<Response> {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(origin) });
  if (req.method !== "POST") return reply(origin, 405, { error: "POST only" });
  const text = await req.text();
  if (text.length > MAX_BODY) return reply(origin, 413, { error: "Request too large" });
  let form: ProfileForm, vector: number[] | null, wanted: string | null, own = false;
  try {
    const body = JSON.parse(text);
    if (typeof body?.event === "string") {
      if (!PAGE_EVENTS.includes(body.event)) return reply(origin, 400, { error: "Unknown event" });
      await bump(BASE, SERVICE, body.event);
      return reply(origin, 200, { ok: true });
    }
    form = parseProfile(JSON.stringify(body.form));
    vector = readVector(body.vector);
    wanted = typeof body.open === "string" ? body.open : null;
    own = body.own === true;
  } catch {
    return reply(origin, 400, { error: "Send a profile" });
  }
  try {
    const meta = await json<Meta>("meta.json");
    if (!meta) return reply(origin, 503, { error: "The data isn't loaded yet" });
    const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? null;
    const who = token !== PUBLIC_KEY ? await userOf(token) : null;
    const uid = who?.id ?? null;
    const user = uid !== null;
    let count: Count | null = null;
    // An account's repeat of the same search this month isn't counted again; a visitor's can't be told apart.
    const counted = (event: string) => (count?.repeat ? undefined : bump(BASE, SERVICE, event));
    const ran = `search_run:${vector ? "model" : "keywords"}`;
    if (user) {
      count = await recordSearch(token!, await sha256(searchSignature(form)));
      if (count.full) {
        const files = filesFor(meta, form.state);
        const names = Object.values(files).filter(Boolean).flatMap((n) => [`${n}.json.gz`, `${n}.f16`]);
        const have = await tags();
        const links = await sign(names.filter((n) => have.has(n)));
        const out: Record<string, { name: string; json: string; f16: string; version: string } | null> = {};
        for (const [k, n] of Object.entries(files)) {
          const j = n && links.get(`${n}.json.gz`), v = n && links.get(`${n}.f16`);
          out[k] = n && j && v ? { name: n, json: j, f16: v, version: `${have.get(`${n}.json.gz`)}|${have.get(`${n}.f16`)}` } : null;
        }
        afterReply(Promise.resolve(counted(ran)));
        return reply(origin, 200, { access: "full", files: out, plan: count.plan ?? null });
      }
    }
    const files = filesFor(meta, form.state);
    const [fed, fdn, fl, counties] = await Promise.all([
      source<never>("federal"),
      files.fdn ? source<never>(files.fdn) : null,
      files.fl ? source<never>(files.fl) : null,
      json<Record<string, string[]>>(`counties-${form.state}.json`),
    ]);
    const src: RankSources = { fed, fdn, fl, flState: form.state, counties };
    // Only a free account gets here signed in, so only a free account is ever metered.
    let meter = uid !== null && Deno.env.get("METER") === "on" ? await freeOpens(uid) : null;
    const hide = (entries: Entry[], sample?: string) => (src.fdn ? withholdNames(entries, form, src.fdn.records, sample) : entries);
    const view = (opened?: ReadonlySet<string>) => user
      ? preview(form, src, vector, new Date(), FREE_SIZE, true, opened)
      : preview(form, src, vector, new Date(), PREVIEW_SIZE);
    const { withheld, ...first } = view(meter ? new Set(meter.keys) : undefined);
    let pv = first;
    if (meter && wanted !== null) {
      const full = withheld!.get(wanted);
      const answer = async (opened: "ok" | "full" | "gone", now: Opens, entry?: Entry) => {
        let sent = entry;
        if (entry?.source === "fdn") {
          const [state, ein] = ((await claimSample(uid!, null)) ?? "").split(":"); // read only
          sent = hide([entry], state === form.state ? ein : undefined)[0];
        }
        return reply(origin, 200, { access: "preview", opened, entry: sent, meter: meterOf(now) });
      };
      // Only a card this search offers can be opened. One already open (a second tab) is sent again; nothing is used.
      if (!full) {
        const open = Object.values(pv.lists).flat().find((e) => e.cluster === wanted && !e.factsOnly);
        return answer(open ? "ok" : "gone", meter, open);
      }
      if (noCharge(full, new Date())) return answer("ok", meter, full); // checked at open time; nothing is written
      const after = await freeOpens(uid!, wanted);
      if (after) {
        if (!after.keys.includes(wanted)) return answer("full", after);
        // Once per account per month: the open that used the last place.
        if (after.spent && after.keys.length === METER_SIZE) await bump(BASE, SERVICE, "meter_full");
        return answer("ok", after, full);
      }
      meter = null; // it failed at the open: answer this search as with the meter off
      pv = view();
    }
    afterReply(Promise.all([counted(ran), counted("preview_shown")]));
    const notice = who ? noticeStart() : null; // as above, a signed-in account here is a free one
    const prospects = uid !== null ? await prospectsFor(uid, form, src, own) : undefined; // free accounts only
    const lists = Object.fromEntries(Object.entries(pv.lists).map(([k, list]) => [k, hide(list, prospects?.sample?.rec.ein)]));
    return reply(origin, 200, {
      access: "preview", reason: user ? "free" : "visitor", ...pv, lists, plan: count?.plan ?? null, ...(meter ? { meter: meterOf(meter) } : {}),
      ...(prospects ? { prospects } : {}),
      ...(notice ? { notice, ...(who!.hid === notice ? { noticeHidden: true } : {}) } : {}),
    });
  } catch (e) {
    console.error("search failed:", e instanceof Error ? e.message : String(e));
    return reply(origin, 500, { error: "Search is unavailable right now. Try again in a minute." });
  }
}

if (typeof Deno !== "undefined" && typeof Deno.serve === "function") Deno.serve(handle);
