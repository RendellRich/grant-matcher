// M6: the correction link on every funder card (rendered), the correction route, and "Funders to approach" as Pro's
// anchor: what the search function really sends a visitor and a free account. Made-up funders and grantees only.
import { readdirSync, readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { h, render, type ComponentChild } from "preact";
import { act } from "preact/test-utils";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { CORRECT_LINK, CorrectPage, NOT_TAKEN, REVIEW_TIME, correctHref, funderOf } from "../src/correct";
import { meterView } from "../src/lanes";
import { preview, PREVIEW_SIZE } from "../src/server/preview";
import { grantSummary } from "../src/summary";
import { narrow, NO_NARROW, type Entry } from "../src/entries";
import { NcList } from "../src/ncstubs";
import * as copy from "../src/plancopy";
import { PRIVACY_BLOCKS } from "../src/policypages";
import { textOf } from "../src/policy";
import { validateListing } from "../src/posting";
import { BLANK, type ProfileForm } from "../src/profile";
import { FreeProspectSection, ProspectSection } from "../src/prospectlist";
import { prospectFor } from "../src/prospects";
import { KINDS, rankAll } from "../src/rank";
import { cannotApply } from "../src/ready";
import type { FloridaRec, FoundationRec, SampleGrant } from "../src/score";
import { freeProspects, pickSample, rankForFree, type FreeProspects } from "../src/server/prospects-preview";
import { toggle } from "../src/shortlist";
import { EntryView, ResultList } from "../src/ui";

// ---------------------------------------------------------------- made-up data

const GRANTEES = ["Tampa Bay Reading Center", "Children's Literacy Center", "Community Youth Library", "Family Education Services",
  "Youth Reading Alliance", "Public Library Association", "Community Learning Project", "Children's Education Network",
  "United Children's Services", "Bay Area Tutoring Program"];

const grants = (n: number, named = true): SampleGrant[] => Array.from({ length: n }, (_, i) => ({
  to: named ? GRANTEES[i % GRANTEES.length] : "", ...(named ? { o: 1 as const } : {}), city: "tampa", state: "FL",
  amount: 2000 + 100 * i, purpose: "children's reading tutoring",
}));

function foundation(ein: string, name: string, over: Partial<FoundationRec> = {}, listed = 6, named = true): FoundationRec {
  return {
    ein, name, city: "Tampa", state: "FL", tax_year: "2024", grants_total: 90_000, grant_count: listed, grant_median: 4000, grant_min: 1000,
    grant_max: 9000, recipient_states: { FL: listed }, top_purposes: ["children's reading tutoring"], sample_grants: grants(listed, named),
    website: "", preselected_only: false, apply: {}, url: `https://projects.propublica.org/nonprofits/organizations/${ein}`, cluster: `fdn:${ein}`, ...over,
  } as FoundationRec;
}

const OPEN = { materials: "A letter about your program and its budget.", deadlines: "March 1" };
const FOUNDATIONS: FoundationRec[] = [
  foundation("591000001", "Bayside Reading Foundation", {}, 10),
  foundation("591000002", "Harbor Learning Fund"),
  foundation("591000003", "Gulfview Children Trust", { preselected_only: true }),
  foundation("591000004", "Quiet Names Foundation", {}, 6, false), // a funder in data/suppressed.json ships like this
  foundation("591000005", "Gulf Example Community Foundation", { kind: "Community foundation", apply: OPEN }),
  foundation("591000006", "Example Public Foundation", { kind: "Public foundation" }),
  foundation("591000007", "Example United Way", { kind: "United Way or federated fund" }),
  foundation("591000008", "Pelican Open Door Foundation", { apply: OPEN }),
];

const program = (id: string, agency: string, level: string, entry_kind: string, over: Partial<FloridaRec> = {}): FloridaRec => ({
  id, csfa: "", title: `Children and youth reading grants ${id}`, agency, objectives: "Reading tutoring programs for children and families.",
  assistance: "Grant", applicant_types: "Nonprofit organizations", nonprofit_eligible: true, earmark: false, restrictions: "",
  application: "Apply on the page.", award: "Up to $10,000.", deadlines: "Rolling.", contact: "", web: "https://example.org/apply",
  subjects: "Children; Reading", url: `https://example.org/${id}`, level, entry_kind, counties: ["Hillsborough"], rolling: true, requires_501c3: true, ...over,
} as FloridaRec);
const PROGRAMS = [
  program("local-cf", "Tampa Example Community Foundation", "Community foundation", "cf_cycle"),
  program("local-rf", "Example Regional Fund", "Regional funder", "local"),
  program("local-uw", "Example County United Way", "United Way", "local"),
  program("local-county", "Hillsborough Example County", "County", "local"),
  program("local-state", "Example State Agency", "State", "local", { counties: [] }),
];

const form: ProfileForm = { ...BLANK, mission: "Reading tutoring for children and families", keywords: "children, reading, tutoring", state: "FL", cities: "Tampa" };
const COUNTIES = { Hillsborough: ["Tampa"] };
const noVecs = { ids: [] as string[], dim: 384, data: new Float32Array(0) };
const SRC = { fed: null, flState: "FL", counties: COUNTIES, fdn: { records: FOUNDATIONS, vecs: noVecs }, fl: { records: PROGRAMS, vecs: noVecs } };

// ---------------------------------------------------------------- the search function against a fake Supabase

const BASE = "https://gm.test";
const USER = "aaa.bbb.ccc";
let paid = false;
let held: string | null = null; // accounts.sample_prospect
let claimBroken = false;
let claims: { p_owner: string; p_pick: string | null }[] = [];
let opens: unknown[] = [];
const env: Record<string, string> = {};
let fdnRecords = FOUNDATIONS;
let slimCopy: { proof?: number } | null = null;
let opened: string[] = [];
let tag = 0;

const files = (): Record<string, Uint8Array> => ({
  "meta.json": new TextEncoder().encode(JSON.stringify({ states: ["FL"] })),
  "foundations-FL.json.gz": new Uint8Array(gzipSync(JSON.stringify({ records: fdnRecords, vec_ids: [], dim: 384 }))),
  "foundations-FL.f16": new Uint8Array(0),
  ...(slimCopy ? { "foundations-FL.slim.json.gz": new Uint8Array(gzipSync(JSON.stringify({ records: fdnRecords, vec_ids: [], dim: 384, ...slimCopy }))) } : {}),
  "florida.json.gz": new Uint8Array(gzipSync(JSON.stringify({ records: PROGRAMS, vec_ids: [], dim: 384 }))),
  "florida.f16": new Uint8Array(0),
  "counties-FL.json": new TextEncoder().encode(JSON.stringify(COUNTIES)),
});

function fakeFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const path = String(input instanceof Request ? input.url : input).replace(BASE, "");
  const ok = (body: unknown) => Promise.resolve(new Response(body instanceof Uint8Array ? (body as Uint8Array<ArrayBuffer>) : JSON.stringify(body)));
  const sent = () => JSON.parse(String(init?.body));
  if (path === "/storage/v1/object/list/data") return ok(Object.keys(files()).map((name) => ({ name, metadata: { eTag: `${name}${tag}` } })));
  if (path.startsWith("/storage/v1/object/authenticated/data/")) return ok(files()[path.split("/").pop()!]);
  if (path === "/storage/v1/object/sign/data") return ok([]);
  if (path === "/auth/v1/user") {
    const good = new Headers(init?.headers).get("authorization") === `Bearer ${USER}`;
    return Promise.resolve(new Response(JSON.stringify({ id: "u1" }), { status: good ? 200 : 401 }));
  }
  if (path === "/rest/v1/rpc/record_search") return ok(paid ? { full: true, plan: "pro" } : { full: false, plan: "free" });
  if (path === "/rest/v1/rpc/claim_sample_prospect") {
    claims.push(sent());
    if (claimBroken) return Promise.resolve(new Response("no such function", { status: 404 }));
    held ??= sent().p_pick; // coalesce(sample_prospect, p_pick)
    return ok(held);
  }
  if (path === "/rest/v1/rpc/free_opens_month") {
    const { p_key } = sent();
    if (p_key !== null) { opens.push(sent()); if (!opened.includes(p_key)) opened.push(p_key); }
    return ok({ keys: opened, spent: p_key !== null, resets: "2027-02-01" });
  }
  return ok(null);
}

let handle: (req: Request) => Promise<Response>;
/** A new copy of the search function, with nothing cached. */
async function freshFunction() {
  vi.resetModules();
  handle = (await import("../../supabase/functions/search/index")).handle;
}
beforeAll(async () => {
  (globalThis as Record<string, unknown>).Deno = { env: { get: (k: string) => env[k] } };
  vi.stubGlobal("fetch", fakeFetch);
  Object.assign(env, { SUPABASE_URL: BASE, SUPABASE_SERVICE_ROLE_KEY: "service", SUPABASE_ANON_KEY: "anon" });
  handle = (await import("../../supabase/functions/search/index")).handle;
});
afterAll(() => vi.unstubAllGlobals());
beforeEach(() => { paid = false; held = null; claimBroken = false; claims = []; opens = []; opened = []; slimCopy = null; tag += 1; fdnRecords = FOUNDATIONS; delete env.METER; });

async function call(extra: Record<string, unknown> = { own: true }, token = USER, f: ProfileForm = form) {
  const res = await handle(new Request(`${BASE}/functions/v1/search`, {
    method: "POST", headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify({ form: f, vector: null, ...extra }),
  }));
  expect(res.status).toBe(200);
  return res.json();
}

/** Every object key anywhere in a value. */
const keysIn = (v: unknown, out: string[] = []): string[] => {
  if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) { if (!Array.isArray(v)) out.push(k); keysIn(x, out); }
  return out;
};
const count = (xs: string[], k: string) => xs.filter((x) => x === k).length;

describe("what the search function sends about funders to approach", () => {
  it("sends a visitor none: no list, no proof, no peers", async () => {
    const body = await call({ own: true }, "anon");
    expect(body.reason).toBe("visitor");
    expect(body).not.toHaveProperty("prospects");
    for (const k of ["proof", "peers", "door"]) expect(keysIn(body)).not.toContain(k);
    expect(claims).toEqual([]);
  });

  it("sends a free account every funder's checks, and proof and peers for exactly one", async () => {
    const body = await call();
    const p = body.prospects as FreeProspects;
    const all = rankForFree(form, SRC);
    expect(p.total).toBe(all.length);
    expect(p.total).toBeGreaterThan(3);
    expect(p.sampleState).toBe("shown");
    expect(p.rows).toHaveLength(p.total - 1);
    for (const row of p.rows) {
      expect(Object.keys(row).sort()).toEqual(["ein", "kind", "label", "name", "place", "ready", "url"]);
      expect(row.ready.length).toBeGreaterThan(0);
      for (const c of row.ready) expect(Object.keys(c).sort()).toEqual(["key", "label", "state"]);
    }
    const keys = keysIn(body);
    for (const k of ["proof", "peers", "door"]) expect(count(keys, k), k).toBe(1);
    expect(p.sample!.proof.sentence).toContain("listed grants");
    expect(p.sample!.peers.length).toBeGreaterThan(0);
    // no grantee of anyone else's is in the prospect part of the reply
    expect(JSON.stringify(p.rows)).not.toMatch(new RegExp(GRANTEES.join("|")));
    expect(JSON.stringify(p.sample!.rec.sample_grants)).not.toMatch(new RegExp(GRANTEES.join("|")));
  });

  it("keeps the one sample: a new search, new key words, new cities or a made-up pick can't get another", async () => {
    const first = (await call()).prospects as FreeProspects;
    const ein = first.sample!.rec.ein;
    for (const f of [{ ...form, keywords: "arts, music" }, { ...form, cities: "Miami", mission: "Food pantry for families" }, { ...form, has_501c3: "No" as const }]) {
      for (const extra of [{ own: true }, {}, { own: true, p_pick: "FL:591000002", sample: "591000002" }]) {
        const p = (await call(extra, USER, f)).prospects as FreeProspects;
        expect(p.sample?.rec.ein ?? ein).toBe(ein);
        expect(count(keysIn(p), "peers")).toBeLessThanOrEqual(1);
      }
    }
    expect(held).toBe(`FL:${ein}`);
    expect(claims.every((c) => c.p_owner === "u1" && (c.p_pick === null || /^FL:\d{9}$/.test(c.p_pick)))).toBe(true);
  });

  it("does not use the sample up on an example profile", async () => {
    const p = (await call({})).prospects as FreeProspects;
    expect(claims).toEqual([{ p_owner: "u1", p_pick: null }]);
    expect(p.sampleState).toBe("own");
    expect(p).not.toHaveProperty("sample");
    for (const k of ["proof", "peers"]) expect(keysIn(p)).not.toContain(k);
  });

  it("shows no sample when it was claimed in another state, left the list, or can't be read", async () => {
    held = "GA:591000001";
    expect((await call()).prospects).toMatchObject({ sampleState: "elsewhere", sampleIn: "GA" });
    held = "FL:999999999";
    expect((await call()).prospects.sampleState).toBe("gone");
    held = null; claimBroken = true; // the migration isn't applied: the search still answers
    const body = await call();
    expect(body.prospects.sampleState).toBe("unavailable");
    expect(body.lists).toBeDefined();
    for (const k of ["proof", "peers"]) expect(keysIn(body)).not.toContain(k);
  });

  it("uses no full grant with the meter on, and never goes near the meter for it", async () => {
    env.METER = "on";
    const body = await call();
    expect(body.meter).toEqual({ left: 5, resets: "2027-02-01" });
    expect(body.prospects.sample).toBeDefined();
    expect(opens).toEqual([]);
  });

  it("gives a paid account the data files instead, and claims nothing", async () => {
    paid = true;
    const body = await call();
    expect(body.access).toBe("full");
    expect(body).not.toHaveProperty("prospects");
    expect(claims).toEqual([]);
  });

  it("leaves the section out when the profile doesn't ask for foundations", async () => {
    expect(await call({ own: true }, USER, { ...form, funder_types: ["federal", "florida"] })).not.toHaveProperty("prospects");
  });

  it("claims no sample from a slim file uploaded before it kept the names, and does from a marked one", async () => {
    const usual = handle;
    slimCopy = {}; // the deploy window: new function, old files
    await freshFunction(); // the function caches the bucket's listing
    for (const extra of [{ own: true }, {}]) {
      const p = (await call(extra)).prospects as FreeProspects;
      expect(p.sampleState).toBe("unavailable");
      expect(p).not.toHaveProperty("sample");
    }
    expect(claims.every((c) => c.p_pick === null)).toBe(true);
    expect(held).toBeNull(); // nothing was used up
    held = "FL:591000001"; // claimed earlier: not drawn from an old file either
    expect((await call()).prospects.sampleState).toBe("unavailable");
    held = null; slimCopy = { proof: 1 };
    await freshFunction();
    expect((await call()).prospects.sampleState).toBe("shown");
    expect(held).toMatch(/^FL:\d{9}$/);
    handle = usual;
  });

  it("reads a slim record whose later grants have no name at all", () => {
    const r = foundation("591000001", "Bayside Reading Foundation", {}, 10);
    r.sample_grants = r.sample_grants.map((g, i) => (i < 8 ? g : ({ city: g.city, state: g.state, purpose: g.purpose } as SampleGrant)));
    const x = prospectFor(r, { keywords: ["reading"], budgetBand: "$50k to $250k", has501c3: "Yes", fiscalSponsor: false, today: new Date(), state: "FL" }, "FL", [], "")!;
    expect(() => [x.door, x.proof, x.peers]).not.toThrow();
  });

  it("hides a suppressed funder's peer names and proof sentences, and never samples it", () => {
    // what grantmatch/export_web.py suppress_funder leaves: no names, no "o"
    const x = rankForFree(form, SRC).find((p) => p.rec.ein === "591000004")!;
    expect(x.proof.sentence).toBe("");
    expect(x.proof.themes).toEqual([]);
    expect(x.peers).toEqual([]);
    expect(pickSample([x])).toBeUndefined();
  });
});

// ---------------------------------------------------------------- "Hide ones we can't apply for"

describe("the Pro filter", () => {
  const lists = rankAll(form, { ...SRC, fdn: { records: FOUNDATIONS, vecs: noVecs } }, null);
  it("takes out only what a check says stops you", () => {
    const entries = [...rankAll({ ...form, has_501c3: "No" }, SRC, null).fl!];
    expect(entries.some((e) => cannotApply(e.ready))).toBe(true);
    const left = narrow(entries, { ...NO_NARROW, canApply: true });
    expect(left.length).toBeLessThan(entries.length);
    expect(left.some((e) => cannotApply(e.ready))).toBe(false);
    expect(narrow(lists.fl!, NO_NARROW)).toBe(lists.fl);
    expect(cannotApply([{ state: "check" }, { state: "ok" }])).toBe(false);
  });
  it("is drawn only with the full results: the filter bar and the Pro prospect list", () => {
    const app = readFileSync(new URL("../src/app.tsx", import.meta.url), "utf8");
    const preview = app.slice(app.indexOf("function previewPanel"), app.indexOf("function meterFullCard"));
    expect(preview).not.toMatch(/narrowBar|HIDE_CANNOT|<ProspectSection/);
    expect(preview).toContain("<FreeProspectSection");
    expect(app).toContain('chips.push(["canApply", HIDE_CANNOT');
    const view = readFileSync(new URL("../src/prospectlist.tsx", import.meta.url), "utf8");
    expect(view.slice(view.indexOf("export function FreeProspectSection"))).not.toContain("HIDE_CANNOT");
  });
});

// ---------------------------------------------------------------- the link on every card

// No DOM library is installed: the least of one that Preact needs to draw these cards and take a click.
class Node_ {
  childNodes: Node_[] = [];
  parentNode: Node_ | null = null;
  attrs: Record<string, string> = {};
  on: Record<string, (e: unknown) => void> = {};
  onclick = null; onsubmit = null; oninput = null; onchange = null;
  dataset: Record<string, string> = {};
  style = { setProperty() { /* */ } };
  value = ""; checked = false;
  namespaceURI = "http://www.w3.org/1999/xhtml";
  constructor(public localName: string, public data = "") {}
  get nodeType() { return this.localName === "#text" ? 3 : 1; }
  get firstChild() { return this.childNodes[0] ?? null; }
  get children() { return this.childNodes.filter((c) => c.nodeType === 1); }
  get nextSibling(): Node_ | null { return this.parentNode?.childNodes[this.parentNode.childNodes.indexOf(this) + 1] ?? null; }
  get textContent(): string { return this.data + this.childNodes.map((c) => c.textContent).join(""); }
  insertBefore(c: Node_, before: Node_ | null) {
    c.remove();
    c.parentNode = this;
    this.childNodes.splice(before ? this.childNodes.indexOf(before) : this.childNodes.length, 0, c);
    return c;
  }
  appendChild(c: Node_) { return this.insertBefore(c, null); }
  removeChild(c: Node_) { c.remove(); return c; }
  remove() { this.parentNode?.childNodes.splice(this.parentNode.childNodes.indexOf(this), 1); this.parentNode = null; }
  setAttribute(k: string, v: unknown) { this.attrs[k] = String(v); }
  removeAttribute(k: string) { delete this.attrs[k]; }
  hasAttribute(k: string) { return k in this.attrs; }
  addEventListener(type: string, fn: (e: unknown) => void) { this.on[type.toLowerCase()] = fn; }
  removeEventListener() { /* */ }
  focus() { /* */ }
  all(test: (n: Node_) => boolean, out: Node_[] = []): Node_[] { if (test(this)) out.push(this); for (const c of this.childNodes) c.all(test, out); return out; }
}
const cls = (n: Node_) => (n.attrs.class ?? "").split(" ");
const linksIn = (n: Node_) => n.all((x) => x.localName === "a" && (x.attrs.href ?? "").startsWith("#/correct?"));
const cardsIn = (n: Node_) => n.all((x) => x.localName === "article" || cls(x).includes("funder"));
const fire = (n: Node_, type: string, event: Record<string, unknown> = {}) => act(() => { n.on[type].call(n, { type, preventDefault() { /* */ }, ...event }); });

async function draw(el: ComponentChild, then?: (page: Node_) => Promise<void> | void): Promise<Node_> {
  vi.stubGlobal("document", { createElement: (t: string) => new Node_(t), createElementNS: (_ns: string, t: string) => new Node_(t), createTextNode: (d: string) => new Node_("#text", d), getElementById: () => null, querySelector: () => null, activeElement: null });
  vi.stubGlobal("window", { innerHeight: 800, setTimeout: () => 0, requestAnimationFrame: () => 0 });
  const page = new Node_("div");
  await act(() => { render(el, page as unknown as Element); });
  await then?.(page);
  return page;
}
const done = async (page: Node_) => { await act(() => { render(null, page as unknown as Element); }); };

const noop = () => undefined;
const resultList = (entries: Entry[], preview = false) => h(ResultList, { name: "x", noun: "matches", entries, marked: new Set<string>(), onMark: noop, preview });
// A foundation card carries its link twice: on the card, and in its details for phones (`phone-only`, CSS shows one of them).
const linkedAll = (a: Node_) => linksIn(a).filter((l) => l.textContent.startsWith(CORRECT_LINK));
const linked = (a: Node_) => linkedAll(a).filter((l) => !cls(l.parentNode!).includes("phone-only"));
const linkedOnPhone = (a: Node_) => linkedAll(a).filter((l) => cls(l.parentNode!).includes("phone-only"));

/** Each drawn card against its entry: a funder card has its own link, pre-filled; any other card has none. */
function checkCards(page: Node_, entries: Entry[]): number {
  const cards = cardsIn(page);
  expect(cards.length).toBeGreaterThan(0);
  let funders = 0;
  for (const card of cards) {
    const e = entries.find((x) => `t-${x.key}` === card.attrs["aria-labelledby"])!;
    expect(e, card.textContent.slice(0, 80)).toBeDefined();
    const who = funderOf(e);
    if (!who) { expect(linksIn(card), e.title).toHaveLength(0); continue; }
    funders += 1;
    expect(linked(card), e.title).toHaveLength(1);
    expect(linked(card)[0].attrs.href).toBe(correctHref(who.name, who.ein));
    if (e.source === "fdn") expect(linked(card)[0].attrs.href).toContain(`ein=${e.key.slice(4)}`);
    // the phone's copy, last in the card's details (CSS shows it at 560px and below, and hides the card's own)
    expect(linkedOnPhone(card), e.title).toHaveLength(1);
    expect(linkedOnPhone(card)[0].attrs.href).toBe(linked(card)[0].attrs.href);
    expect(card.all((x) => cls(x).includes("more-body")).some((b) => linkedOnPhone(b).length === 1), e.title).toBe(true);
  }
  return funders;
}

describe("the correction link", () => {
  it("is for foundations of every kind, community foundation cycles, regional funders and United Ways, not government or federal cards", () => {
    const lists = rankAll(form, SRC, null);
    for (const e of [...lists.fdn!, ...lists.acc!]) expect(funderOf(e)).toMatchObject({ ein: e.key.slice(4) });
    const kinds = new Set([...lists.fdn!, ...lists.acc!].map((e) => e.kind));
    for (const k of KINDS) expect(kinds, k).toContain(k);
    const named = Object.fromEntries(lists.fl!.map((e) => [e.key, funderOf(e)?.name ?? null]));
    expect(named).toEqual({ "fl:local-cf": "Tampa Example Community Foundation", "fl:local-rf": "Example Regional Fund", "fl:local-uw": "Example County United Way", "fl:local-county": null, "fl:local-state": null });
    expect(funderOf({ key: "fed:1", source: "fed", title: "x", catalog: "x" })).toBeNull();
  });

  // Card paths: match list, long shots, foundations accepting applications, program list (full results); the visitor and
  // free previews; the meter's closed and opened cards; facts-only cards; the shortlist.
  it("is on every funder card of the full results, long shots included", async () => {
    const lists = rankAll(form, SRC, null);
    const entries = [...lists.fdn!, ...lists.acc!, ...lists.fl!].map((e, i) => (i % 3 === 0 ? { ...e, tier: "Long shot" as const } : e));
    const page = await draw(resultList(entries), async (p) => {
      for (const b of p.all((x) => x.localName === "button" && x.textContent.startsWith("Show the top"))) await fire(b, "click");
    });
    expect(cardsIn(page)).toHaveLength(entries.length);
    expect(checkCards(page, entries)).toBe(entries.filter((e) => funderOf(e)).length);
    await done(page);
  });

  it("is on every funder card the server sends: visitor, free, and the meter's closed cards", async () => {
    for (const [token, meter] of [["anon", false], [USER, false], [USER, true]] as const) {
      if (meter) env.METER = "on";
      else delete env.METER;
      const body = await call({}, token, { ...form, cities: "Tampa" });
      const entries = Object.values(body.lists as Record<string, Entry[]>).flat();
      expect(entries.some((e) => funderOf(e))).toBe(true);
      if (meter) expect(entries.some((e) => e.closed && funderOf(e))).toBe(true);
      for (const list of Object.values(body.lists as Record<string, Entry[]>)) {
        const page = await draw(resultList(list, true));
        if (cardsIn(page).length) checkCards(page, list);
        expect(cardsIn(page)).toHaveLength(list.filter((e) => e.tier !== "Long shot").length);
        await done(page);
      }
    }
  });

  it("is on facts-only cards and shortlisted cards, ones saved before this change included", async () => {
    const lists = rankAll(form, SRC, null);
    const saved = [...lists.fdn!, ...lists.fl!].reduce((items, e) => toggle(items, e), [] as ReturnType<typeof toggle>);
    const old = JSON.parse(JSON.stringify(saved)) as typeof saved; // exactly what the browser stored
    for (const e of [...old, { ...lists.fdn![0], factsOnly: true, fits: [] }]) {
      const page = await draw(h(EntryView, { e, marked: true, onMark: noop }));
      checkCards(page, [e]);
      await done(page);
    }
    // the shortlist draws its entries with that same card
    const app = readFileSync(new URL("../src/app.tsx", import.meta.url), "utf8");
    expect(app.slice(app.indexOf("function ShortlistPanel"))).toContain("<EntryView e={e} marked onMark={list.toggle}");
  });

  it("is on every Pro prospect card and every peer row, with the listing's EIN", async () => {
    const prospects = rankForFree(form, SRC);
    const page = await draw(h(ProspectSection, { prospects, on: true, onToggle: noop, stateName: "Florida", state: "FL", cities: ["Tampa"] }));
    const cards = cardsIn(page);
    expect(cards).toHaveLength(prospects.length);
    let peers = 0;
    cards.forEach((card, i) => {
      const x = prospects[i];
      const rows = card.all((n) => cls(n).includes("peers")).flatMap((ul) => ul.children);
      peers += rows.length;
      expect(rows).toHaveLength(x.peers.length);
      rows.forEach((li, j) => {
        expect(linked(li)).toHaveLength(1);
        expect(linked(li)[0].attrs.href).toBe(correctHref(`${x.peers[j].name}, listed under ${x.rec.name}`, x.rec.ein));
      });
      expect(linked(card).map((l) => l.attrs.href)).toContain(correctHref(x.rec.name, x.rec.ein));
      expect(linked(card)).toHaveLength(rows.length + 1);
    });
    expect(peers).toBeGreaterThan(0);
    await done(page);
  });

  it("is on every free prospect card: the sample, its peers and every other row", async () => {
    const data = (await call()).prospects as FreeProspects;
    const page = await draw(h(FreeProspectSection, { data, stateName: "Florida", state: "FL", cities: ["Tampa"], busy: false, onUpgrade: noop }));
    const cards = cardsIn(page);
    expect(cards).toHaveLength(data.total);
    for (const card of cards) expect(linked(card).length, card.textContent.slice(0, 60)).toBeGreaterThan(0);
    for (const li of page.all((n) => cls(n).includes("peers")).flatMap((ul) => ul.children)) expect(linked(li)).toHaveLength(1);
    for (const row of data.rows) expect(linksIn(page).map((l) => l.attrs.href)).toContain(correctHref(row.name, row.ein));
    expect(page.textContent).toContain(copy.SAMPLE_TAG);
    expect(page.textContent).toContain(copy.PROSPECTS_ANCHOR);
    await done(page);
  });

  it("is on every facts-only stub card", async () => {
    const stub = (id: string) => ({ id, title: `Example listing ${id}`, area: "Hillsborough County", opens: "", closes: "", summary: "s", url: "https://example.org", note: "n", credit: "c" });
    const page = await draw(h(NcList, { list: [stub("a"), stub("b")], stateName: "Florida" }));
    expect(cardsIn(page)).toHaveLength(2);
    for (const card of cardsIn(page)) expect(linked(card)).toHaveLength(1);
    await done(page);
  });

  it("has no other card component that could be missed, and is a 44px target", () => {
    const dir = new URL("../src/", import.meta.url);
    const drawers = readdirSync(dir).filter((f) => f.endsWith(".tsx") && /<article|class="funder[" ]/.test(readFileSync(new URL(f, dir), "utf8"))).sort();
    // funderlist.tsx and localprogramlist.tsx list local governments; post.tsx lists funders' own postings (their own removal route)
    expect(drawers).toEqual(["funderlist.tsx", "localprogramlist.tsx", "ncstubs.tsx", "post.tsx", "prospectlist.tsx", "ui.tsx"]);
    expect(readFileSync(new URL("styles.css", dir), "utf8")).toContain(".correct a { display: inline-flex; align-items: center; min-height: 44px;");
  });
});

// ---------------------------------------------------------------- the correction route

const ask = (over: Record<string, unknown> = {}) => ({ request_type: "hide_peers", org_name: "Example Fund", ein: "59-1000001", contact_email: "Team@Fund.Example.org", reason: "", agree: true, url_confirm: "", ...over });

describe("a correction or removal request", () => {
  it("is checked field by field", () => {
    expect(validateListing(ask())).toEqual({ ok: true, clean: { request_type: "hide_peers", org_name: "Example Fund", ein: "591000001", contact_email: "team@fund.example.org", reason: "" } });
    expect(validateListing(ask({ ein: "" }))).toMatchObject({ ok: true, clean: { ein: null } }); // a CF cycle has none
    for (const [k, v] of [["request_type", "delete_everything"], ["request_type", "toString"], ["org_name", ""], ["ein", "1234"], ["contact_email", "nope"], ["reason", "x".repeat(301)], ["agree", false]] as const) {
      const r = validateListing(ask({ [k]: v }));
      expect(!r.ok && !r.honeypot && Object.keys(r.errors), `${k}=${String(v).slice(0, 20)}`).toContain(k);
    }
    expect(validateListing(ask({ request_type: "correction" })).ok).toBe(false); // a correction says what is wrong
    expect(validateListing(ask({ url_confirm: "x" }))).toEqual({ ok: false, honeypot: true });
  });

  async function post(body: Record<string, unknown>, counted = 0) {
    const seen: { url: string; method?: string; body?: string }[] = [];
    const real = globalThis.fetch;
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      seen.push({ url: String(url), method: init?.method, body: init?.body as string | undefined });
      return init?.method === "POST" ? new Response('"ok"') : new Response("[]", { status: 206, headers: { "content-range": `0-0/${counted}` } });
    });
    try {
      const { handle: take } = await import("../../supabase/functions/post-grant/index");
      const res = await take(new Request("https://x.example/functions/v1/post-grant", { method: "POST", headers: { "x-forwarded-for": "203.0.113.9" }, body: JSON.stringify(body) }));
      return { status: res.status, reply: await res.json(), seen };
    } finally { vi.stubGlobal("fetch", real); }
  }

  it("is stored with its type under the removal limits, and says it was taken", async () => {
    const r = await post({ ...ask(), kind: "listing", verified_by: "me", status: "done" });
    expect(r.reply).toEqual({ ok: true, received: "listing" });
    const insert = r.seen.find((s) => s.method === "POST")!;
    expect(insert.url).toContain("/rpc/insert_removal_request");
    expect(JSON.parse(insert.body!).p).toEqual({ request_type: "hide_peers", org_name: "Example Fund", ein: "591000001", contact_email: "team@fund.example.org", reason: "" });
    expect(r.seen.filter((s) => !s.method).every((s) => s.url.includes("/rest/v1/removal_requests?"))).toBe(true);
    expect(r.seen.filter((s) => s.method === "POST")).toHaveLength(1); // nothing else is written anywhere
    expect((await post({ ...ask(), kind: "listing" }, 2)).status).toBe(429);
    expect((await post({ ...ask({ request_type: "x" }), kind: "listing" })).status).toBe(400);
    const bot = await post({ ...ask({ url_confirm: "x" }), kind: "listing" });
    expect(bot.reply).toEqual({ ok: true, received: "listing" });
    expect(bot.seen).toEqual([]);
  });

  async function send(answer: () => Response) {
    vi.stubGlobal("location", { hash: correctHref("Example Fund", "591000001") });
    const real = globalThis.fetch;
    const sent: Record<string, unknown>[] = [];
    vi.stubGlobal("fetch", async (_u: string, init?: RequestInit) => { sent.push(JSON.parse(String(init?.body))); return answer(); });
    const page = await draw(h(CorrectPage, {}));
    const field = (id: string) => page.all((n) => n.attrs.id === id)[0];
    const prefilled = [field("org_name").value, field("ein").value];
    const radios = page.all((n) => n.localName === "input" && n.attrs.name === "request_type");
    await fire(radios[1], "change", { target: { value: "hide_peers" } });
    await fire(field("contact_email"), "input", { target: { value: "team@fund.example.org" } });
    await fire(field("agree"), "change", { target: { checked: true } });
    await fire(page.all((n) => n.localName === "form")[0], "submit");
    await act(() => new Promise<void>((r) => setTimeout(r, 0)));
    const text = page.textContent;
    await done(page);
    vi.stubGlobal("fetch", real);
    return { prefilled, sent, text };
  }

  it("opens pre-filled with the card's name and EIN, states the review time and sends one listing request", async () => {
    const r = await send(() => new Response('{"ok":true,"received":"listing"}'));
    expect(r.prefilled).toEqual(["Example Fund", "59-1000001"]);
    expect(r.sent).toEqual([expect.objectContaining({ kind: "listing", request_type: "hide_peers", org_name: "Example Fund", ein: "59-1000001" })]);
    expect(r.text).toContain("Request received");
    expect(r.text).toContain(REVIEW_TIME);
    expect(REVIEW_TIME).toBe("within 10 business days");
  });

  it("never claims success when an older or broken server answers, and gives the email route", async () => {
    for (const answer of [
      () => new Response('{"errors":{"funds":"This is required.","org_website":"x"}}', { status: 400 }), // today's live function
      () => new Response('{"ok":true}'),
      () => new Response('{"error":"Posting is unavailable right now."}', { status: 500 }), // no migration yet
    ]) {
      const r = await send(answer);
      expect(r.text).not.toContain("Request received");
      expect(r.text).toContain(NOT_TAKEN);
    }
  });

  it("is named on the Privacy page as the correction and removal route", () => {
    const privacy = textOf(PRIVACY_BLOCKS);
    expect(privacy).toContain(`"${CORRECT_LINK}"`);
    expect(privacy).toContain(REVIEW_TIME);
  });

  it("is never written to data/suppressed.json by any code", () => {
    const root = new URL("../../", import.meta.url);
    const code = ["web/src", "web/src/server", "web/scripts", "supabase/functions/post-grant", "supabase/functions/search"]
      .flatMap((d) => readdirSync(new URL(`${d}/`, root), { withFileTypes: true }).filter((e) => e.isFile()).map((e) => new URL(`${d}/${e.name}`, root)));
    for (const f of code) expect(readFileSync(f, "utf8"), f.pathname).not.toMatch(/write\w*\([^)]*suppressed/i);
    expect(readFileSync(new URL("web/scripts/review-submissions.ts", root), "utf8").match(/writeFileSync\(/g)).toHaveLength(1); // posted.json
  });
});

// ---------------------------------------------------------------- the migration (read, never run)

describe("the M6 migration", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20261206120000_corrections_and_sample.sql", import.meta.url), "utf8")
    .replace(/--.*$/gm, "").replace(/\s+/g, " ").toLowerCase();
  it("adds the type and the record of the check, and keeps the table locked", () => {
    for (const c of ["request_type", "org_name", "ein", "verified_by", "verified_note"]) expect(sql).toContain(`add column ${c} text`);
    expect(sql).toContain("request_type = 'posting' or status <> 'done' or (verified_by is not null and verified_note is not null)");
    expect(sql).toContain("alter table public.removal_requests enable row level security");
    expect(sql).toContain("revoke all on public.removal_requests from public, anon, authenticated");
    expect(sql).not.toMatch(/create policy|to anon|to authenticated/);
  });
  it("lets only the server insert a request or claim a sample", () => {
    for (const f of ["insert_removal_request(jsonb, text)", "claim_sample_prospect(uuid, text)"]) {
      expect(sql).toContain(`revoke execute on function public.${f} from public, anon, authenticated`);
      expect(sql).toContain(`grant execute on function public.${f} to service_role`);
    }
    expect(sql).toContain("coalesce(sample_prospect, p_pick)");
    expect(sql).not.toMatch(/grant update/);
  });
  it("keeps every step of the nightly job and adds clearing a card request's typed reason 90 days after the answer", () => {
    const steps = (s: string) => s.replace(/--.*$/gm, "").replace(/\s+/g, " ").toLowerCase()
      .match(/function private\.apply_retention\(\).*?begin (.*?) end;/)![1].split(";").map((x) => x.trim()).filter(Boolean);
    const old = steps(readFileSync(new URL("../../supabase/migrations/20261202120000_funnel_retention.sql", import.meta.url), "utf8"));
    expect(old.length).toBeGreaterThan(0);
    expect(steps(sql)).toEqual([...old,
      "update public.removal_requests set reason = '' where request_type <> 'posting' and reason <> '' and reviewed_at < now() - interval '90 days'"]);
    expect(sql).toContain("revoke execute on function private.apply_retention() from public, anon, authenticated");
    const privacy = textOf(PRIVACY_BLOCKS);
    expect(privacy).toContain("what you typed is cleared 90 days after we answer");
  });
});

// ---------------------------------------------------------------- one story everywhere

describe("the anchor's words", () => {
  it("say the same thing on the lock card, the meter, the notice and the Plans view", () => {
    for (const s of [copy.FREE_LOCK, copy.METER_LOCK, copy.PROSPECTS_ANCHOR, copy.NOTICE_FREE.join(" "), copy.planRows().find((r) => r.id === "free")!.shows]) {
      expect(s).toContain(copy.FREE_PROSPECTS);
    }
    for (const s of [copy.FREE_LOCK, copy.METER_LOCK, copy.PROSPECTS_ANCHOR, ...copy.planRows().filter((r) => r.plan).map((r) => r.shows)]) expect(s).toContain(copy.PRO_PROSPECTS);
    for (const s of [copy.METER_LOCK, copy.meterFullText("January 1")]) expect(s).toContain(copy.PROSPECTS_NO_SLOT);
    expect([copy.FREE_PROSPECTS, copy.PRO_PROSPECTS, copy.SAMPLE_TAG, copy.PROSPECTS_ANCHOR].join(" ")).not.toMatch(/9,181|\u2014/);
  });
});

// ---------------------------------------------------------------- grantee names on match cards

// The same funders, plus one that is not a funder to approach (its website says applications are open).
const MATCHED = [...FOUNDATIONS, foundation("591000009", "Open Call Reading Fund", { _cycle: { s: "open", at: "2026-11-20" } } as Partial<FoundationRec>)];
const NOT_ONE = "fdn:591000009";

describe("grantee names on a free account's and a visitor's match cards", () => {
  const usual = { fdn: { records: MATCHED, vecs: noVecs } };
  const fdnCards = (body: { lists: Record<string, Entry[]> }) => (body.lists.fdn ?? []).filter((e) => e.grants?.length);
  const named = (e: Entry) => e.grants!.some((g) => g.to);
  const withheld = (e: Entry) => !named(e) && e.namesWithheld === true;
  /** `except` is the one card that keeps its names beside the funder that is not one to approach. */
  function checkNames(cards: Entry[], except?: string) {
    for (const e of cards) {
      if (e.key === NOT_ONE || e.key === except) { expect(named(e), e.title).toBe(true); expect(e.namesWithheld).toBeUndefined(); }
      else { expect(withheld(e), e.title).toBe(true); expect(JSON.stringify(e)).not.toMatch(new RegExp(GRANTEES.join("|"))); }
    }
  }
  beforeAll(freshFunction);
  beforeEach(() => { fdnRecords = MATCHED; });

  it("leaves a visitor no grantee of a funder to approach, and everything else on the card", async () => {
    await freshFunction();
    const body = await call({ own: true }, "anon");
    const cards = fdnCards(body);
    expect(cards.length).toBeGreaterThan(0);
    checkNames(cards);
    const full = preview(form, { ...SRC, ...usual }, null, new Date(), PREVIEW_SIZE).lists.fdn!;
    for (const e of cards) {
      const was = JSON.parse(JSON.stringify(full.find((x) => x.key === e.key))) as Entry;
      const strip = ({ grants: _g, namesWithheld: _n, ...rest }: Entry) => rest;
      expect(strip(e)).toEqual(strip(was));
      expect(e.grants!.map(({ to: _t, ...g }) => g)).toEqual(was.grants!.map(({ to: _t, ...g }) => g));
    }
  });

  it("keeps a free account's names only on its sample and on funders that aren't ones to approach", async () => {
    const body = await call({ own: true });
    const sample = `fdn:${body.prospects.sample.rec.ein}`;
    const cards = fdnCards(body);
    expect(cards.map((e) => e.key)).toEqual(expect.arrayContaining([sample, NOT_ONE]));
    expect(cards.filter(withheld).length).toBeGreaterThan(2);
    checkNames(cards, sample);
    // other key words and cities, or an example profile, bring none back
    for (const f of [{ ...form, cities: "Miami" }, { ...form, keywords: "arts" }]) checkNames(fdnCards(await call({}, USER, f)), sample);
    // nothing claimed: no exception at all
    held = null;
    checkNames(fdnCards(await call({})));
  });

  it("does the same with the meter on, on opened cards too", async () => {
    env.METER = "on";
    const first = await call({ own: true });
    const sample = `fdn:${first.prospects.sample.rec.ein}`;
    const closed = (first.lists.fdn as Entry[]).filter((e) => e.closed);
    expect(closed.length).toBeGreaterThan(2);
    const other = closed.find((e) => e.key !== sample && e.key !== NOT_ONE)!;
    const reply = await call({ open: other.cluster });
    expect(reply.opened).toBe("ok");
    expect(reply.entry.key).toBe(other.key);
    expect(withheld(reply.entry)).toBe(true);
    expect(JSON.stringify(reply)).not.toMatch(new RegExp(GRANTEES.join("|")));
    const mine = closed.find((e) => e.key === sample)!;
    expect(named((await call({ open: mine.cluster })).entry)).toBe(true);
    // cards the account has used full grants on stay open on the next search, still without the names
    opened = [other.cluster!, mine.cluster!];
    const again = fdnCards(await call({ own: true }));
    expect(again.map((e) => e.key)).toEqual(expect.arrayContaining([other.key, mine.key]));
    checkNames(again, sample);
  });

  it("saves none of it to the shortlist, so an upgrade isn't left with blank names", async () => {
    const e = fdnCards(await call({}, "anon"))[0];
    expect(e.namesWithheld).toBe(true);
    const [saved] = toggle([], e);
    expect(saved).not.toHaveProperty("grants");
    expect(saved).not.toHaveProperty("namesWithheld");
    expect(grantSummary(saved)).not.toContain(copy.NAMES_WITHHELD);
    expect(saved.title).toBe(e.title);
    const named = rankAll(form, SRC, null).fdn![0]; // a card with its names is saved whole
    expect(toggle([], named)[0].grants).toEqual(named.grants);
    expect(e.grants!.length).toBeGreaterThan(0); // the card on screen is untouched
  });

  it("says so on the card and in its summary, without an empty name", async () => {
    const e = fdnCards(await call({}, "anon"))[0];
    const page = await draw(h(EntryView, { e, marked: false, onMark: noop }));
    expect(page.textContent).toContain(copy.NAMES_WITHHELD);
    expect(page.all((n) => cls(n).includes("grants"))[0].all((n) => n.localName === "strong")).toHaveLength(0);
    await done(page);
    expect(grantSummary(e)).toContain(copy.NAMES_WITHHELD);
    expect(grantSummary(e)).not.toContain("- , ");
    expect(copy.NAMES_WITHHELD).not.toMatch(/asked|hidden/i);
  });
});

// ---------------------------------------------------------------- "1 of them in full" only while it is there

describe("the promise of a sample", () => {
  const section = async (data: FreeProspects) => {
    const page = await draw(h(FreeProspectSection, { data, stateName: "Florida", state: "FL", cities: [], busy: false, onUpgrade: noop }));
    const text = page.textContent;
    await done(page);
    return text;
  };
  it("is made above the list only when the sample is shown", async () => {
    const data = (await call()).prospects as FreeProspects;
    expect(await section(data)).toContain(copy.PROSPECTS_ANCHOR);
    const { sample: _s, ...rest } = data;
    for (const sampleState of ["own", "elsewhere", "gone", "none", "unavailable"] as const) {
      const text = await section({ ...rest, sampleState, sampleIn: "GA" });
      expect(text, sampleState).toContain(copy.PROSPECTS_ANCHOR_CHECKS);
      expect(text, sampleState).not.toContain("1 of them in full");
    }
  });
  it("and the same on the lock card, meter on or off", () => {
    const meter = { left: 3, resets: "2027-02-01" };
    expect([meterView(null, 1, true).lockText, meterView(meter, 1, true).lockText]).toEqual([copy.FREE_LOCK, copy.METER_LOCK]);
    expect([meterView(null, 1, false).lockText, meterView(meter, 1, false).lockText]).toEqual([copy.FREE_LOCK_CHECKS, copy.METER_LOCK_CHECKS]);
    for (const s of [copy.FREE_LOCK_CHECKS, copy.METER_LOCK_CHECKS, copy.PROSPECTS_ANCHOR_CHECKS]) {
      expect(s).toContain(copy.FREE_CHECKS);
      expect(s).not.toContain("1 of them");
      expect(s).toContain(copy.PRO_PROSPECTS);
    }
    expect(readFileSync(new URL("../src/app.tsx", import.meta.url), "utf8")).toContain('meterView(meter, more, pv!.prospects?.sampleState === "shown").lockText');
  });
});
