// The search gate (supabase/functions/search), run here against a fake Supabase: storage serves the test data,
// one token is a signed-in account, and record_search() answers as the test says.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { BLANK } from "../src/profile";

const DIR = new URL("../test-data/", import.meta.url);
const have = ["federal.json.gz", "foundations-FL.json.gz", "florida.json.gz", "meta.json", "examples.json"].every((f) => existsSync(new URL(f, DIR)));
const BASE = "https://gm.test";
const USER = "aaa.bbb.ccc";
let searches: { sig: string }[] = [];
let answer: (sig: string) => Record<string, unknown> = () => ({ full: false, plan: "free" });
let bumps: string[] = [];
let hangCounts = false; // bump_funnel never answers, as a stuck connection would

function fakeFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const url = String(input instanceof Request ? input.url : input);
  const path = url.replace(BASE, "");
  const ok = (body: unknown) => Promise.resolve(new Response(typeof body === "string" || body instanceof Uint8Array ? body as BodyInit : JSON.stringify(body)));
  if (path === "/storage/v1/object/list/data") {
    return ok(readdirSync(DIR).map((name) => ({ name, metadata: { eTag: `"${name}-1"` } })));
  }
  if (path.startsWith("/storage/v1/object/authenticated/data/")) {
    const name = path.split("/").pop()!;
    return existsSync(new URL(name, DIR)) ? ok(new Uint8Array(readFileSync(new URL(name, DIR)))) : Promise.resolve(new Response("", { status: 404 }));
  }
  if (path === "/storage/v1/object/sign/data") {
    const { paths } = JSON.parse(String(init?.body));
    return ok(paths.map((p: string) => ({ path: p, signedURL: `/object/sign/data/${p}?token=t` })));
  }
  if (path === "/auth/v1/user") {
    const auth = new Headers(init?.headers).get("authorization");
    return Promise.resolve(new Response("{}", { status: auth === `Bearer ${USER}` ? 200 : 401 }));
  }
  if (path === "/rest/v1/rpc/record_search") {
    const { p_sig } = JSON.parse(String(init?.body));
    searches.push({ sig: p_sig });
    return ok(answer(p_sig));
  }
  if (path === "/rest/v1/rpc/bump_funnel") {
    bumps.push(JSON.parse(String(init?.body)).p_event);
    return hangCounts ? new Promise<Response>(() => undefined) : ok("");
  }
  return Promise.resolve(new Response("not faked", { status: 500 }));
}

let handle: (req: Request) => Promise<Response>;
beforeAll(async () => {
  const env: Record<string, string> = { SUPABASE_URL: BASE, SUPABASE_SERVICE_ROLE_KEY: "service", SUPABASE_ANON_KEY: "anon" };
  (globalThis as Record<string, unknown>).Deno = { env: { get: (k: string) => env[k] } };
  vi.stubGlobal("fetch", fakeFetch);
  handle = (await import("../../supabase/functions/search/index")).handle;
});

const examples = have ? JSON.parse(readFileSync(new URL("examples.json", DIR), "utf8")) : {};
const [exKey, ex] = (Object.entries(examples)[0] ?? ["", null]) as [string, { mission: string; keywords: string; categories: string[]; state: string; cities: string; vector: number[] } | null];
const form = ex ? { ...BLANK, mission: ex.mission, keywords: ex.keywords, categories: ex.categories, state: ex.state, cities: ex.cities } : BLANK;

async function call(body: unknown, token = "anon", origin = "https://rendellrich.github.io") {
  const res = await handle(new Request(`${BASE}/functions/v1/search`, {
    method: "POST", headers: { Authorization: `Bearer ${token}`, Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify(body),
  }));
  return { status: res.status, cors: res.headers.get("access-control-allow-origin"), body: await res.json() };
}

describe("the search gate", () => {
  it("refuses what isn't a profile", async () => {
    expect((await call({ form: { nope: 1 } })).status).toBe(400);
  });
  it("allows the new address as well as github.io", async () => {
    const r = await call({ form: { nope: 1 } }, "anon", "https://grantmatcher.solutionsbyrich.com");
    expect(r.status).toBe(400);
    expect(r.cors).toBe("https://grantmatcher.solutionsbyrich.com");
    expect((await call({ form: { nope: 1 } })).cors).toBe("https://rendellrich.github.io");
  });
  it("answers an unknown origin with the new address, the first allowed one", async () => {
    expect((await call({ form: { nope: 1 } }, "anon", "https://evil.test")).cors).toBe("https://grantmatcher.solutionsbyrich.com");
  });
});

describe.skipIf(!have)("with the test data", () => {
  // The gate ranks against the real clock, and the test data is a fixed snapshot whose deadlines pass in time,
  // so pin the clock to the day the snapshot's federal list was read.
  beforeAll(() => {
    const read = JSON.parse(readFileSync(new URL("meta.json", DIR), "utf8")).federal as string;
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(read));
  });
  afterAll(() => { vi.useRealTimers(); });

  it("shows a visitor three results and the counts, and no links", async () => {
    const r = await call({ form, vector: ex!.vector });
    expect(r.status).toBe(200);
    expect(r.cors).toBe("https://rendellrich.github.io");
    expect(r.body.access).toBe("preview");
    expect(r.body.reason).toBe("visitor");
    expect(Object.values(r.body.lists).flat()).toHaveLength(3);
    expect(r.body.files).toBeUndefined();
    expect(r.body.counts.fed.strong + r.body.counts.fed.possible).toBeGreaterThan(0);
    expect(searches).toHaveLength(0);
  });
  it("shows a free account the top ten in every list, and no links", async () => {
    searches = [];
    const r = await call({ form, vector: ex!.vector }, USER);
    expect(r.body.access).toBe("preview");
    expect(r.body.reason).toBe("free");
    expect(r.body.files).toBeUndefined();
    for (const k of Object.keys(r.body.counts)) {
      const n = r.body.counts[k].strong + r.body.counts[k].possible;
      // Past the top ten, only free-lane listings follow (lanes.test.ts).
      if (n) expect(r.body.lists[k].filter((e: { entryKind?: string }, i: number) => i < 10 || !e.entryKind)).toHaveLength(Math.min(10, n));
    }
    expect(searches).toHaveLength(1);
  });
  it("sends links for its state's files to a Pro account", async () => {
    answer = () => ({ full: true, plan: "pro" });
    const r = await call({ form, vector: ex!.vector }, USER);
    expect(r.body.access).toBe("full");
    expect(r.body.files.fed.json).toBe(`${BASE}/storage/v1/object/sign/data/federal.json.gz?token=t`);
    expect(r.body.files.fdn.name).toBe("foundations-FL");
    expect(r.body.files.fl.name).toBe("florida");
    expect(r.body.lists).toBeUndefined();
    answer = () => ({ full: false, plan: "free" });
  });
  it("logs a new search by its hash, and a refinement hashes the same", async () => {
    searches = [];
    const mine = { ...form, mission: `${form.mission} Synthetic change.` };
    await call({ form: mine, vector: ex!.vector }, USER);
    await call({ form: { ...mine, min_days_left: 45, hide: ["declined"] }, vector: ex!.vector }, USER);
    expect(searches).toHaveLength(2);
    expect(searches[0].sig).toBe(searches[1].sig);
    expect(searches[0].sig).toMatch(/^[0-9a-f]{64}$/);
    expect(searches[0].sig).not.toBe(createHash("sha256").update(JSON.stringify(form)).digest("hex"));
  });
  it("answers without waiting for the funnel counts, and still sends them", async () => {
    hangCounts = true;
    bumps = [];
    const waitUntil = vi.fn();
    (globalThis as Record<string, unknown>).EdgeRuntime = { waitUntil };
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const late = new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error("the reply waited on the funnel counts")), 10_000); });
      const r = await Promise.race([call({ form, vector: ex!.vector }), late]);
      expect(r.status).toBe(200);
      expect(r.body.access).toBe("preview");
      expect(bumps).toEqual(["search_run:model", "preview_shown"]);
      expect(waitUntil).toHaveBeenCalledTimes(1); // Supabase keeps the worker alive for them
      delete (globalThis as Record<string, unknown>).EdgeRuntime;
      const plain = await Promise.race([call({ form, vector: ex!.vector }), late]); // no EdgeRuntime: they just run
      expect(plain.status).toBe(200);
      expect(bumps).toHaveLength(4);
    } finally {
      clearTimeout(timer);
      hangCounts = false;
      delete (globalThis as Record<string, unknown>).EdgeRuntime;
    }
  }, 30_000);
  it("treats a forged token as a visitor", async () => {
    const r = await call({ form, vector: ex!.vector }, "xxx.yyy.zzz", "https://evil.test");
    expect(r.body.access).toBe("preview");
    expect(r.cors).toBe("https://grantmatcher.solutionsbyrich.com"); // an unknown origin gets the first allowed one
  });
});
