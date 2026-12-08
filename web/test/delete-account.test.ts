// The delete-account function (supabase/functions/delete-account), run against a fake Supabase and a fake Stripe.
// Nothing here reaches a network: every request goes to the recorder below, and the Stripe key is a made-up test value.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const BASE = "https://gm.supabase.test";
const GOOD = "aaa.bbb.ccc"; // the fake Auth accepts only this token
type Call = { url: string; method: string; auth: string | null };
let calls: Call[];
let account: { id: string; stripe_customer_id: string | null } | null;
let subs: { id: string; status: string }[];
let cancelStatus: number;
let accountDeleteStatus: number;

function fakeFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const url = String(input instanceof Request ? input.url : input);
  const method = init?.method ?? "GET";
  const auth = new Headers(init?.headers).get("authorization");
  calls.push({ url, method, auth });
  const res = (status: number, b: unknown = {}) => Promise.resolve(new Response(status === 204 ? null : JSON.stringify(b), { status }));
  const u = new URL(url);
  if (u.hostname === "api.stripe.com") {
    if (u.pathname === "/v1/subscriptions" && method === "GET") return res(200, { data: subs, has_more: false });
    if (u.pathname.startsWith("/v1/subscriptions/") && method === "DELETE") return res(cancelStatus);
    return res(500);
  }
  if (!url.startsWith(BASE)) throw new Error(`unexpected request to ${u.hostname}`);
  const path = url.slice(BASE.length);
  if (path === "/auth/v1/user") return auth === `Bearer ${GOOD}` ? res(200, { id: "user-1", email: "reader@invalid" }) : res(401);
  if (path.startsWith("/rest/v1/accounts?owner=eq.user-1") && method === "GET") return res(200, account ? [account] : []);
  if (path === "/rest/v1/accounts?id=eq.acct-1" && method === "DELETE") return res(accountDeleteStatus);
  if (path === "/auth/v1/admin/users/user-1" && method === "DELETE") return res(200);
  return res(500);
}

let handle: (req: Request) => Promise<Response>;
beforeAll(async () => {
  const env: Record<string, string> = { SUPABASE_URL: BASE, SUPABASE_SERVICE_ROLE_KEY: "service", SUPABASE_ANON_KEY: "anon", STRIPE_SECRET_KEY: "rk_test_fake" };
  (globalThis as Record<string, unknown>).Deno = { env: { get: (k: string) => env[k] } };
  vi.stubGlobal("fetch", fakeFetch);
  handle = (await import("../../supabase/functions/delete-account/index")).handle;
});
beforeEach(() => {
  calls = []; account = { id: "acct-1", stripe_customer_id: "cus_1" };
  subs = [{ id: "sub_live", status: "active" }, { id: "sub_old", status: "canceled" }];
  cancelStatus = 200; accountDeleteStatus = 204;
});

const post = async (token: string | null = GOOD, body: unknown = { confirm: true }, origin = "https://grantmatcher.solutionsbyrich.com") => {
  const res = await handle(new Request(`${BASE}/functions/v1/delete-account`, {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  }));
  return { status: res.status, body: await res.json().catch(() => null) };
};
const deletes = () => calls.filter((c) => c.method === "DELETE").map((c) => c.url.replace(BASE, ""));
const stripeCalls = () => calls.filter((c) => c.url.startsWith("https://api.stripe.com"));

describe("delete-account", () => {
  it("refuses a missing or invalid sign-in with 401 and deletes nothing", async () => {
    for (const t of [null, "not-a-jwt", "xxx.yyy.zzz"]) {
      const r = await post(t);
      expect(r.status).toBe(401);
    }
    expect(deletes()).toEqual([]);
    expect(stripeCalls()).toEqual([]);
  });

  it("asks for a deliberate confirm and only POST from the site's origins", async () => {
    expect((await post(GOOD, {})).status).toBe(400);
    expect((await post(GOOD, { confirm: "yes" })).status).toBe(400);
    expect((await post(GOOD, { confirm: true }, "https://evil.example")).status).toBe(403);
    expect(calls).toEqual([]);
    expect((await handle(new Request(`${BASE}/functions/v1/delete-account`, { method: "GET" }))).status).toBe(405);
  });

  it("cancels the live Stripe subscription, then deletes the account row, then the sign-in", async () => {
    const r = await post();
    expect(r).toEqual({ status: 200, body: { deleted: true } });
    const list = stripeCalls()[0];
    expect(list.method).toBe("GET");
    expect(new URL(list.url).searchParams.get("customer")).toBe("cus_1");
    expect(list.auth).toBe("Bearer rk_test_fake");
    // Only the subscription that hasn't ended is cancelled, and the order is Stripe, account row, sign-in.
    expect(deletes()).toEqual([
      "https://api.stripe.com/v1/subscriptions/sub_live",
      "/rest/v1/accounts?id=eq.acct-1",
      "/auth/v1/admin/users/user-1",
    ]);
  });

  it("never deletes the Stripe customer, an invoice or a payment", async () => {
    await post();
    for (const c of stripeCalls()) {
      expect(c.url).not.toMatch(/\/v1\/(customers|invoices|charges|payment_intents)/);
      if (c.method === "DELETE") expect(c.url).toMatch(/^https:\/\/api\.stripe\.com\/v1\/subscriptions\/sub_/);
    }
  });

  it("stops before deleting anything when Stripe can't cancel", async () => {
    cancelStatus = 403; // for example a key without Subscriptions write
    const r = await post();
    expect(r.status).toBe(500);
    expect(deletes()).toEqual(["https://api.stripe.com/v1/subscriptions/sub_live"]);
  });

  it("treats a subscription Stripe no longer has as already cancelled", async () => {
    cancelStatus = 404;
    expect((await post()).status).toBe(200);
    expect(deletes()).toContain("/auth/v1/admin/users/user-1");
  });

  it("calls Stripe not at all for an account that never paid", async () => {
    account = { id: "acct-1", stripe_customer_id: null };
    expect((await post()).status).toBe(200);
    expect(stripeCalls()).toEqual([]);
    expect(deletes()).toEqual(["/rest/v1/accounts?id=eq.acct-1", "/auth/v1/admin/users/user-1"]);
  });

  it("keeps the sign-in when the account row can't be deleted", async () => {
    accountDeleteStatus = 500;
    expect((await post()).status).toBe(500);
    expect(deletes()).not.toContain("/auth/v1/admin/users/user-1");
  });

  it("finishes a run that stopped after the account row: no row left, so it deletes the sign-in", async () => {
    account = null;
    expect((await post()).status).toBe(200);
    expect(stripeCalls()).toEqual([]);
    expect(deletes()).toEqual(["/auth/v1/admin/users/user-1"]);
  });
});
