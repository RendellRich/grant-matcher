// With the meter off, the search function must answer exactly as it did before the meter. meter-off-main.json holds the
// answers of origin/main's own function (commit 149dd5a, the one the meter branched from) to the fixed input below.
//
// To make it again, from the repository root, then delete the snapshot:
//   mkdir web/.main-snapshot
//   git archive 149dd5a web/src supabase/functions | tar -x -C web/.main-snapshot
//   cd web && GM_FROM=../.main-snapshot npx vitest run test/meter-off.test.ts -t "origin/main"
//   rm -rf .main-snapshot
import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { BLANK } from "../src/profile";

const FROM = process.env.GM_FROM; // set only to make the fixture: a folder holding the older web/ and supabase/
const FIXTURE = new URL("meter-off-main.json", import.meta.url);
const BASE = "https://gm.test";
const USER = "aaa.bbb.ccc";
const form = { ...BLANK, mission: "Reading tutoring for children and families", keywords: "children, families, youth, reading", state: "FL", cities: "Bradenton" };

const rec = (id: string, over: Record<string, unknown> = {}) => ({
  id, csfa: "", title: `Children and youth reading grants ${id}`, agency: `Funder ${id}`, objectives: "Reading programs for children, youth and families.",
  assistance: "Grant", applicant_types: "Nonprofit organizations", nonprofit_eligible: true, earmark: false, restrictions: "",
  application: "Apply on the funder's page.", award: "Up to $10,000.", deadlines: "See the notice.", contact: "", web: "https://example.org/apply",
  subjects: "Children; Youth; Families", fiscal_year: "", url: `https://example.org/${id}`, cluster: `lnk:${id}`, ...over,
});
const county = { level: "County", entry_kind: "local", counties: ["Manatee"] };
const RECORDS = [
  rec("forecast", { status: "forecasted", closes: "2027-03-01" }),
  rec("no-window", { status: "active" }),
  rec("open-call", { status: "active", closes: "2027-03-01" }),
  rec("cycle", { level: "Community foundation", entry_kind: "cf_cycle", counties: ["Manatee"], deadlines: "Due April 1 each year." }),
  rec("mine", { ...county, rolling: true }),
  rec("statewide", { level: "State", entry_kind: "local", counties: [] }),
  rec("catalog"),
];
const bytes = (v: unknown) => new TextEncoder().encode(JSON.stringify(v));
const files: Record<string, Uint8Array> = {
  "meta.json": bytes({ states: [] }),
  "florida.json.gz": new Uint8Array(gzipSync(JSON.stringify({ records: RECORDS, vec_ids: [], dim: 384 }))),
  "florida.f16": new Uint8Array(0),
  "counties-FL.json": bytes({ Manatee: ["Bradenton"] }),
};

function fakeFetch(input: string | URL | Request): Promise<Response> {
  const path = String(input instanceof Request ? input.url : input).replace(BASE, "");
  const ok = (body: unknown) => Promise.resolve(new Response(body instanceof Uint8Array ? (body as Uint8Array<ArrayBuffer>) : JSON.stringify(body)));
  if (path === "/storage/v1/object/list/data") return ok(Object.keys(files).map((name) => ({ name, metadata: { eTag: name } })));
  if (path.startsWith("/storage/v1/object/authenticated/data/")) return ok(files[path.split("/").pop()!]);
  if (path === "/auth/v1/user") return ok({ id: "11111111-2222-3333-4444-555555555555" });
  if (path === "/rest/v1/rpc/record_search") return ok({ full: false, plan: "free" });
  if (path === "/rest/v1/rpc/bump_funnel") return ok(null);
  return Promise.resolve(new Response("not faked", { status: 500 })); // free_opens_month included
}

const env: Record<string, string> = { SUPABASE_URL: BASE, SUPABASE_SERVICE_ROLE_KEY: "service", SUPABASE_ANON_KEY: "anon" };
let handle: (req: Request) => Promise<Response>;
beforeAll(async () => {
  (globalThis as Record<string, unknown>).Deno = { env: { get: (k: string) => env[k] } };
  vi.stubGlobal("fetch", fakeFetch);
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 11, 3, 12) });
  const older = `${FROM}/supabase/functions/search/index.ts`;
  handle = (FROM ? ((await import(/* @vite-ignore */ older)) as { handle: typeof handle }) : await import("../../supabase/functions/search/index")).handle;
});
afterAll(() => vi.useRealTimers());

// sortClose is a local midnight in milliseconds; as a day it reads the same in every time zone.
const day = (key: string, v: unknown) => (key === "sortClose" && typeof v === "number" ? new Date(v).toLocaleDateString("en-CA") : v);
async function answer(token: string) {
  const res = await handle(new Request(`${BASE}/functions/v1/search`, {
    method: "POST", headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify({ form, vector: null }),
  }));
  expect(res.status).toBe(200);
  return JSON.parse(JSON.stringify(await res.json(), day));
}

describe("the meter switched off", () => {
  it("answers a free account and a visitor exactly as origin/main does", async () => {
    const got = { free: await answer(USER), visitor: await answer("anon") };
    if (FROM) writeFileSync(FIXTURE, `${JSON.stringify(got, null, 1)}\n`);
    else expect(got).toStrictEqual(JSON.parse(readFileSync(FIXTURE, "utf8")));
    expect(got.free.lists.fl).toHaveLength(RECORDS.length); // the input really reaches the answer
  });
  it("still tells the meter, once on, which calls have no open round, without putting that in the answer", async () => {
    env.METER = "on";
    vi.stubGlobal("fetch", (input: string | URL | Request) => String(input).endsWith("/rpc/free_opens_month")
      ? Promise.resolve(new Response(JSON.stringify({ keys: [], spent: false, resets: "2027-01-01" }))) : fakeFetch(input));
    const body = await answer(USER);
    const closed = Object.fromEntries(body.lists.fl.map((e: { cluster: string; closed?: unknown }) => [e.cluster, e.closed]));
    expect(closed["lnk:forecast"]).toEqual({ free: "round" });
    expect(closed["lnk:no-window"]).toEqual({ free: "round" });
    expect(closed["lnk:catalog"]).toEqual({ free: "undated" });
    expect(closed["lnk:open-call"]).toEqual({});
    expect(JSON.stringify(body)).not.toContain("noRound");
  });
});
