// The free plan's meter (M4): the search function against a fake Supabase and made-up programs, the closed card,
// the copy, and what the migration says. The SQL is read, never run: it can't prove what Postgres does.
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { openGrant } from "../src/access";
import type { Entry } from "../src/entries";
import { canOpen, meterView, noCharge } from "../src/lanes";
import * as copy from "../src/plancopy";
import { BLANK, type ProfileForm } from "../src/profile";
import { floridaReadiness } from "../src/ready";
import type { FloridaRec } from "../src/score";
import { FREE_SIZE, preview } from "../src/server/preview";
import { toggle } from "../src/shortlist";

const BASE = "https://gm.test";
const USER = "aaa.bbb.ccc";
const UID = "11111111-2222-3333-4444-555555555555";
const form: ProfileForm = { ...BLANK, mission: "Reading tutoring for children and families", keywords: "children, families, youth, reading", state: "FL", cities: "Bradenton" };

function rec(id: string, over: Partial<FloridaRec> = {}): FloridaRec {
  return {
    id, csfa: "", title: `Children and youth reading grants ${id}`, agency: `Funder ${id}`, objectives: "Reading programs for children, youth and families.",
    assistance: "Grant", applicant_types: "Nonprofit organizations", nonprofit_eligible: true, earmark: false, restrictions: "",
    application: "Apply on the funder's page.", award: "Up to $10,000.", deadlines: "See the page.", contact: "", web: "https://example.org/apply",
    subjects: "Children; Youth; Families", fiscal_year: "", url: `https://example.org/${id}`, cluster: `lnk:${id}`, ...over,
  } as FloridaRec;
}
const county = (id: string) => rec(id, { level: "County", entry_kind: "local", counties: ["Manatee"], rolling: true });
// Seven open calls with no deadline and a statewide program between rounds (both metered), and one of the person's own county (free).
const RECORDS = [...["a", "b", "c", "d", "e", "f", "g"].map((id) => rec(id, { status: "active", deadlines: "Ongoing" })), county("mine"),
  rec("rounds", { level: "State", entry_kind: "local", counties: [] })];

const files: Record<string, Uint8Array> = {
  "meta.json": new TextEncoder().encode(JSON.stringify({ states: [] })),
  "florida.json.gz": new Uint8Array(gzipSync(JSON.stringify({ records: RECORDS, vec_ids: [], dim: 384 }))),
  "florida.f16": new Uint8Array(0),
  "counties-FL.json": new TextEncoder().encode(JSON.stringify({ Manatee: ["Bradenton"] })),
};

// The fake database: one account's opened keys this month, with free_opens_month()'s rule.
let plan: Record<string, unknown> = { full: false, plan: "free" };
let keys: string[] = [];
let rpc: Record<string, unknown>[] = [];
let events: string[] = [];
// How free_opens_month fails, and on which call: the search's read (no key) or the open (a key).
let broken: { on: "read" | "open"; answer: (init?: RequestInit) => Promise<Response> } | null = null;
const env: Record<string, string> = { SUPABASE_URL: BASE, SUPABASE_SERVICE_ROLE_KEY: "service", SUPABASE_ANON_KEY: "anon" };

function fakeFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const path = String(input instanceof Request ? input.url : input).replace(BASE, "");
  const ok = (body: unknown) => Promise.resolve(new Response(body instanceof Uint8Array ? (body as Uint8Array<ArrayBuffer>) : JSON.stringify(body)));
  const sent = () => JSON.parse(String(init?.body));
  if (path === "/storage/v1/object/list/data") return ok(Object.keys(files).map((name) => ({ name, metadata: { eTag: name } })));
  if (path.startsWith("/storage/v1/object/authenticated/data/")) return ok(files[path.split("/").pop()!]);
  if (path === "/storage/v1/object/sign/data") return ok([]);
  if (path === "/auth/v1/user") {
    const good = new Headers(init?.headers).get("authorization") === `Bearer ${USER}`;
    return Promise.resolve(new Response(JSON.stringify({ id: UID }), { status: good ? 200 : 401 }));
  }
  if (path === "/rest/v1/rpc/record_search") return ok(plan);
  if (path === "/rest/v1/rpc/bump_funnel") { events.push(sent().p_event); return ok(null); }
  if (path === "/rest/v1/rpc/free_opens_month") {
    const args = sent();
    rpc.push({ ...args, auth: new Headers(init?.headers).get("authorization") });
    if (broken && (broken.on === "read") === (args.p_key === null)) return broken.answer(init);
    const spent = args.p_key !== null && !keys.includes(args.p_key) && keys.length < args.p_limit;
    if (spent) keys = [...keys, args.p_key];
    return ok({ keys, spent, resets: "2027-01-01" });
  }
  return Promise.resolve(new Response("not faked", { status: 500 }));
}

let handle: (req: Request) => Promise<Response>;
beforeAll(async () => {
  (globalThis as Record<string, unknown>).Deno = { env: { get: (k: string) => env[k] } };
  vi.stubGlobal("fetch", fakeFetch);
  handle = (await import("../../supabase/functions/search/index")).handle;
});
beforeEach(() => { env.METER = "on"; plan = { full: false, plan: "free" }; keys = []; rpc = []; events = []; broken = null; });

async function call(extra: Record<string, unknown> = {}, token = USER, f: ProfileForm = form) {
  const res = await handle(new Request(`${BASE}/functions/v1/search`, {
    method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ form: f, vector: null, ...extra }),
  }));
  expect(res.status).toBe(200);
  return res.json();
}
const list = (body: { lists: { fl: Entry[] } }) => body.lists.fl;
const closed = (body: { lists: { fl: Entry[] } }) => list(body).filter((e) => e.closed);
const writes = () => rpc.filter((r) => r.p_key !== null);

describe("with the switch off", () => {
  it("answers exactly as before, even when asked to open, and never reads or writes the meter", async () => {
    for (const value of [undefined, "off", "ON", "1"]) {
      if (value === undefined) delete env.METER;
      else env.METER = value;
      const src = { fed: null, fdn: null, flState: "FL", counties: { Manatee: ["Bradenton"] }, fl: { records: RECORDS, vecs: { ids: [], dim: 384, data: new Float32Array(0) } } };
      const today = JSON.parse(JSON.stringify({ access: "preview", reason: "free", ...preview(form, src, null, new Date(), FREE_SIZE, true), plan: "free" }));
      expect(await call()).toEqual(today);
      expect(await call({ open: "lnk:a" })).toEqual(today);
    }
    expect(rpc).toEqual([]);
    expect(events).not.toContain("meter_full");
  });

  it("draws no meter line or open button, and the lock card as before", async () => {
    delete env.METER;
    const body = await call();
    expect(body.meter).toBeUndefined();
    expect(meterView(body.meter, 3)).toEqual({ line: null, after: "lock", lockText: copy.FREE_LOCK });
    expect(meterView(body.meter, 0).after).toBeNull();
    expect(list(body).length).toBeGreaterThan(0);
    for (const e of list(body)) expect(canOpen(e, body.meter)).toBe(false);
    // the page draws both only through those two checks
    const app = readFileSync(new URL("../src/app.tsx", import.meta.url), "utf8");
    expect(app).toContain('{view.line ? <p class="meter-line">{view.line}</p> : null}');
    expect(app).toContain("if (!canOpen(e, meter)) return null;");
    expect(app.match(/class="meter-(open|line)"/g)).toHaveLength(2);
  });
});

describe("with the switch on", () => {
  it("sends closed cards with nothing of why it fits or how to apply, and leaves the free lane open", async () => {
    const body = await call();
    expect(body.meter).toEqual({ left: 5, resets: "2027-01-01" });
    expect(body.withheld).toBeUndefined();
    expect(closed(body)).toHaveLength(8);
    for (const e of closed(body)) {
      expect(e.title).toBeTruthy();
      expect(e.facts[0]).toMatch(/^Funder /);
      expect(e.ready?.length).toBeGreaterThan(0);
      expect([e.fits, e.also, e.status]).toEqual([[], [], []]);
      expect(e.fit?.why ?? []).toEqual([]);
      expect([e.grants, e.grantsWhere, e.spark]).toEqual([undefined, undefined, undefined]);
      expect(e.covered?.filter((x) => !e.cautions.includes(x)) ?? []).toEqual([]);
      expect(e.rows?.every((r) => r.label === "Deadlines" || r.label === "Source")).toBe(true);
    }
    expect(JSON.stringify(closed(body))).not.toContain("Apply on the funder's page.");
    const mine = list(body).find((e) => e.cluster === "lnk:mine")!;
    expect(mine.closed).toBeUndefined();
    expect(mine.rows?.some((r) => r.label === "How to apply")).toBe(true);
  });

  it("counts an open on the server, with the account, limit and key it decided itself", async () => {
    const r = await call({ open: "lnk:a", account_id: "someone-else", month: "2020-01-01", limit: 999, plan: "pro", p_owner: "x" });
    expect(r.opened).toBe("ok");
    expect(r.meter).toEqual({ left: 4, resets: "2027-01-01" });
    expect(r.entry.cluster).toBe("lnk:a");
    expect(r.entry.rows.some((x: { label: string }) => x.label === "How to apply")).toBe(true);
    expect(writes()).toEqual([{ p_owner: UID, p_limit: copy.METER_SIZE, p_key: "lnk:a", auth: "Bearer service" }]);
    expect(events).toEqual([]); // an open is not another search
  });

  it("keeps an opened grant open, and searching again or another device never changes the count", async () => {
    await call({ open: "lnk:a" });
    for (const f of [form, { ...form, mission: `${form.mission} again` }]) {
      const again = await call({}, USER, f);
      expect(again.meter.left).toBe(4);
      expect(list(again).find((e) => e.cluster === "lnk:a")!.closed).toBeUndefined();
    }
    const twice = await call({ open: "lnk:a" });
    expect(twice.opened).toBe("ok");
    expect(twice.meter.left).toBe(4);
    expect(writes()).toHaveLength(1);
  });

  it("stops at five, counts meter_full once, and gives nothing on the sixth", async () => {
    for (const id of ["a", "b", "c", "d", "e"]) expect((await call({ open: `lnk:${id}` })).opened).toBe("ok");
    expect(events.filter((e) => e === "meter_full")).toHaveLength(1);
    const sixth = await call({ open: "lnk:f" });
    expect(sixth.opened).toBe("full");
    expect(sixth.entry).toBeUndefined();
    expect(sixth.meter.left).toBe(0);
    await call({ open: "lnk:e" });
    expect(keys).toHaveLength(5);
    expect(events.filter((e) => e === "meter_full")).toHaveLength(1);
  });

  it("opens only a key it is offering this account", async () => {
    for (const bad of ["lnk:nope", "", "fed:1' or '1'='1", "x".repeat(5000)]) {
      const r = await call({ open: bad });
      expect(r.opened).toBe("gone");
      expect(r.entry).toBeUndefined();
    }
    expect(writes()).toEqual([]);
  });

  it("uses no full grant on a listing with no open round, and says why on the card", async () => {
    const card = list(await call()).find((e) => e.cluster === "lnk:rounds")!;
    expect(card.closed).toEqual({ free: "round" });
    const r = await call({ open: "lnk:rounds" });
    expect(r.opened).toBe("ok");
    expect(r.meter.left).toBe(5);
    expect(r.entry.rows.some((x: { label: string }) => x.label === "How to apply")).toBe(true);
    expect(writes()).toEqual([]);
  });

  it("never meters a paid or trial account, or a visitor", async () => {
    for (const p of [{ full: true, plan: "pro", status: "active" }, { full: true, plan: "pro", status: "trialing" }, { full: true, plan: "consultant", status: "past_due" }]) {
      plan = p;
      const r = await call({ open: "lnk:a" });
      expect(r.access).toBe("full");
      expect(r.meter).toBeUndefined();
    }
    for (const token of ["anon", "xxx.yyy.zzz"]) {
      const r = await call({ open: "lnk:a" }, token);
      expect(r.reason).toBe("visitor");
      expect(r.meter).toBeUndefined();
      expect(closed(r)).toEqual([]);
    }
    expect(rpc).toEqual([]);
  });
});

describe("a meter that can't be reached", () => {
  const secret = `${UID} lnk:a`;
  const failures: [string, () => Promise<Response>][] = [
    ["an error status", () => Promise.resolve(new Response(secret, { status: 500 }))],
    ["an answer that isn't JSON", () => Promise.resolve(new Response(secret))],
    ["an empty answer", () => Promise.resolve(new Response("null"))],
    ["no connection", () => Promise.reject(new TypeError(`error sending request ${secret}`))],
  ];
  it.each(failures)("lets the search through as with the meter off, on %s", async (_name, answer) => {
    delete env.METER;
    const off = await call();
    env.METER = "on";
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      broken = { on: "read", answer };
      expect(await call()).toEqual(off);
      expect(await call({ open: "lnk:a" })).toEqual(off);
      broken = { on: "open", answer };
      expect(await call({ open: "lnk:a" })).toEqual(off);
      expect(logged).toHaveBeenCalledTimes(3);
      const text = logged.mock.calls.flat().map(String).join(" ");
      expect(text).toContain("meter unavailable");
      expect(text).not.toContain(UID);
      expect(text).not.toContain("lnk:");
      expect(keys).toEqual([]);
      expect(events).not.toContain("meter_full");
    } finally { logged.mockRestore(); }
  });
  it("gives up on a call that never answers after about 3 s, on a read and on an open", async () => {
    delete env.METER;
    const off = await call();
    env.METER = "on";
    // Answers nothing; only the caller's own signal ends it.
    const hang = (init?: RequestInit) => new Promise<Response>((_, reject) => {
      init?.signal?.addEventListener("abort", () => reject(init.signal!.reason));
    });
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      for (const [on, extra] of [["read", {}], ["open", { open: "lnk:a" }]] as const) {
        broken = { on, answer: hang };
        const started = Date.now();
        expect(await call(extra)).toEqual(off);
        expect(Date.now() - started).toBeGreaterThanOrEqual(2900);
        expect(Date.now() - started).toBeLessThan(4500);
      }
      expect(logged.mock.calls.map((c) => c[1])).toEqual(["TimeoutError", "TimeoutError"]);
      expect(keys).toEqual([]);
    } finally { logged.mockRestore(); }
  }, 12_000);
  it("gives the page that plain search to show when it happens on an open", async () => {
    delete env.METER;
    const off = await call();
    vi.stubGlobal("fetch", () => Promise.resolve(new Response(JSON.stringify(off))));
    try {
      const r = await openGrant(form, null, "lnk:a");
      expect(r).toMatchObject({ state: "preview", reason: "free" });
      expect((r as { meter?: unknown }).meter).toBeUndefined();
    } finally { vi.stubGlobal("fetch", fakeFetch); }
  });
});

describe("what costs nothing to open", () => {
  const now = new Date(2026, 11, 3, 12);
  const open = (label: string) => ({ ready: [{ key: "open" as const, state: "check" as const, label, note: "" }] });
  it("is a dead link, a passed date, an invitation, a closed funder or no open round", () => {
    expect(noCharge({ dead: true }, now)).toBe("link");
    expect(noCharge({ closes: "2026-12-02" }, now)).toBe("passed");
    expect(noCharge({ sortClose: new Date(2026, 11, 2).getTime() }, now)).toBe("passed");
    expect(noCharge(open("Invitation only"), now)).toBe("invite");
    expect(noCharge({ ready: [{ key: "invite", state: "check", label: "By invitation", note: "" }] }, now)).toBe("invite");
    for (const l of ["No unsolicited requests", "Not taking requests"]) expect(noCharge(open(l), now)).toBe("closed");
    for (const l of ["Between rounds", "Not open yet", "Opens Mar 1"]) expect(noCharge(open(l), now)).toBe("round");
  });
  it("is a forecast or a call with no open window, but not a foundation cycle that names its dates", () => {
    const why = (over: Partial<FloridaRec>) =>
      noCharge({ ready: floridaReadiness(rec("x", over), { has501c3: "Yes", canCostShare: true, today: now }).checks }, now);
    expect(why({ status: "forecasted", closes: "2027-03-01" })).toBe("round");
    expect(why({ status: "forecasted" })).toBe("round");
    expect(why({ status: "active", deadlines: "See the notice." })).toBe("round");
    expect(why({ status: "active", closes: "2027-03-01" })).toBeNull();
    expect(why({ status: "active", deadlines: "Ongoing" })).toBeNull();
    // the same "Check the dates" label, with named dates: charged
    expect(why({ level: "Community foundation", entry_kind: "cf_cycle", deadlines: "Due April 1 each year." })).toBeNull();
  });
  it("is a listing with no dates or no way to apply listed", () => {
    for (const l of ["Dates not posted", "Ask when it funds"]) expect(noCharge(open(l), now)).toBe("undated");
    expect(noCharge(open("No process listed"), now)).toBe("noapply");
    expect(copy.showNotCounted("undated")).toBe("Show full grant (not counted: no dates listed)");
    expect(copy.showNotCounted("noapply")).toBe("Show full grant (not counted: no way to apply listed)");
  });
  it("is not a grant that is open, closes today or only asks for a look at its dates", () => {
    expect(noCharge({ closes: "2026-12-03", sortClose: new Date(2026, 11, 3).getTime() }, now)).toBeNull();
    for (const l of ["Open now", "Open, no deadline", "Check the dates", "Says how to apply"]) expect(noCharge(open(l), now)).toBeNull();
    expect(noCharge({}, now)).toBeNull();
  });
});

describe("the copy and the page", () => {
  const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
  it("is plain and kind", () => {
    const said = [copy.METER_FULL_HEADING, copy.meterFullText("January 1"), copy.OPEN_FAILED, copy.OPEN_GONE, copy.METER_LOCK, copy.showNotCounted("round")].join(" ");
    expect(said).not.toMatch(/missed|hurry|only today|\u2014/i);
    expect(copy.resetDay("2027-01-01")).toBe("January 1");
  });
  it("opens only from its own button, never from showing the details", () => {
    const app = read("../src/app.tsx");
    expect(app.match(/openGrant\(/g)).toHaveLength(1);
    expect(app.match(/openFull\(/g)).toHaveLength(2); // the function and the button's press
    expect(read("../src/ui.tsx")).not.toMatch(/openGrant|openFull/);
  });
  it("keeps no meter marks on a shortlisted card", () => {
    const e = { key: "fl:a", factsOnly: true, closed: {}, status: [] } as unknown as Entry;
    expect(toggle([], e)[0]).not.toHaveProperty("closed");
  });
});

describe("the free_opens migration", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20261205120000_free_opens.sql", import.meta.url), "utf8");
  const flat = sql.replace(/--.*$/gm, "").replace(/\s+/g, " ").toLowerCase();
  it("holds the account, the month and the key, nothing else", () => {
    const table = flat.slice(flat.indexOf("create table public.free_opens ("), flat.indexOf("alter table public.free_opens"));
    expect([...table.matchAll(/(\w+) (uuid|date|text|timestamptz|jsonb|int)\b/g)].map((m) => m[1])).toEqual(["account_id", "month", "grant_key"]);
    expect(table).toContain("references public.accounts (id) on delete cascade");
    expect(table).toContain("primary key (account_id, month, grant_key)");
  });
  it("has row level security, lets the owner only read, and lets no browser role write", () => {
    expect(flat).toContain("alter table public.free_opens enable row level security;");
    expect(flat).toContain("revoke all on public.free_opens from public, anon, authenticated;");
    expect(flat.match(/grant [^;]*on public\.free_opens to [^;]*;/g)).toEqual(["grant select on public.free_opens to authenticated;"]);
    expect(flat.match(/create policy [^;]*;/g)).toHaveLength(1);
    expect(flat).toContain("for select to authenticated using (account_id = (select private.my_account_id()));");
    expect(flat).not.toContain("disable row level security");
  });
  it("counts through a function only the server can call, one open at a time", () => {
    expect(flat).toContain("security definer set search_path = ''");
    expect(flat).toContain("for update;");
    expect(flat).toContain("cardinality(keys) < p_limit");
    expect(flat).toContain("revoke execute on function public.free_opens_month(uuid, int, text) from public, anon, authenticated;");
    expect(flat.match(/grant execute [^;]*;/g)).toEqual(["grant execute on function public.free_opens_month(uuid, int, text) to service_role;"]);
  });
  it("keeps this month and the one before, in the same migration", () => {
    expect(flat).toContain("cron.schedule('free-opens-retention'");
    expect(flat).toContain("delete from public.free_opens where month < date_trunc('month', now() at time zone 'america/new_york') - interval '1 month';");
  });
});
