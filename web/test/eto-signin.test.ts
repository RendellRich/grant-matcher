// ETO's signed handoff: the assertion check (supabase/functions/_shared/eto-assertion.ts) and the eto-signin function
// that spends it, run against a fake Supabase. The keys here are made by the test; the real one is only public.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ETO_PUBLIC_KEY, verifyAssertion } from "../../supabase/functions/_shared/eto-assertion";

const b64u = (b: ArrayBuffer | string) => {
  const bytes = typeof b === "string" ? new TextEncoder().encode(b) : new Uint8Array(b);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const gen = async () => (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
const KID = "gm-eto-2026-11";

const keys = await vi.hoisted(async () => {
  const pair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
  return { pair, jwk: { ...(await crypto.subtle.exportKey("jwk", pair.publicKey)), kid: "gm-eto-2026-11", alg: "ES256", use: "sig" } as Record<string, unknown> };
});
// The function checks against the real key; here it checks against the test key.
vi.mock("../../supabase/functions/_shared/eto-assertion.ts", async (orig) => {
  const mod = await orig<typeof import("../../supabase/functions/_shared/eto-assertion")>();
  return { ...mod, verifyAssertion: (j: unknown, now: number) => mod.verifyAssertion(j, now, keys.jwk) };
});

const NOW = 1_800_000_000;
const claims = (over: Record<string, unknown> = {}) => ({
  iss: "exceed-the-odds", aud: "grant-matcher", sub: "user-1", email: "ren@example.org", role: "owner",
  iat: NOW, exp: NOW + 60, jti: crypto.randomUUID(), ...over,
});
async function sign(payload: Record<string, unknown>, header: Record<string, unknown> = {}, key: CryptoKey = keys.pair.privateKey) {
  const h = b64u(JSON.stringify({ alg: "ES256", kid: KID, typ: "JWT", ...header }));
  const p = b64u(JSON.stringify(payload));
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(`${h}.${p}`));
  return `${h}.${p}.${b64u(sig)}`;
}
const check = (jws: unknown, now = NOW + 1) => verifyAssertion(jws, now, keys.jwk);
const why = async (jws: unknown, now?: number) => { const r = await check(jws, now); return r.ok ? "ok" : r.why; };

describe("the committed ETO key", () => {
  it("is the public half of a P-256 signing key named for this month's handoff", () => {
    expect(ETO_PUBLIC_KEY).toMatchObject({ kty: "EC", crv: "P-256", kid: KID, alg: "ES256", use: "sig" });
    expect("d" in ETO_PUBLIC_KEY).toBe(false);
  });
});

describe("verifying an assertion", () => {
  it("accepts a good one", async () => {
    const r = await check(await sign(claims({ role: "admin" })));
    expect(r).toMatchObject({ ok: true, claims: { email: "ren@example.org", role: "admin" } });
  });
  it("refuses the wrong kid, the wrong alg and a crit header", async () => {
    expect(await why(await sign(claims(), { kid: "gm-eto-2025-01" }))).toBe("header");
    expect(await why(await sign(claims(), { alg: "HS256" }))).toBe("header");
    expect(await why(await sign(claims(), { alg: "none" }))).toBe("header");
    expect(await why(await sign(claims(), { crit: ["b64"] }))).toBe("header");
  });
  it("refuses an expired one, with a little skew allowed", async () => {
    const jws = await sign(claims());
    expect(await why(jws, NOW + 60 + 4)).toBe("ok");
    expect(await why(jws, NOW + 60 + 5)).toBe("expired");
  });
  it("refuses one issued in the future, and one that lives too long", async () => {
    expect(await why(await sign(claims({ iat: NOW + 30, exp: NOW + 90 })))).toBe("future");
    expect(await why(await sign(claims({ exp: NOW + 61 })))).toBe("life");
    expect(await why(await sign(claims({ exp: NOW })))).toBe("life");
  });
  it("refuses the wrong issuer or audience", async () => {
    expect(await why(await sign(claims({ iss: "someone-else" })))).toBe("iss/aud");
    expect(await why(await sign(claims({ aud: "other-app" })))).toBe("iss/aud");
    expect(await why(await sign(claims({ aud: ["grant-matcher"] })))).toBe("iss/aud");
  });
  it("refuses any role but owner and admin", async () => {
    for (const role of ["staff", "family", "", undefined, 1]) expect(await why(await sign(claims({ role })))).toBe("role");
  });
  it("refuses a bad email or jti", async () => {
    for (const email of ["", "no-at", "Ren@Example.org", "a b@c.org", undefined, 5]) expect(await why(await sign(claims({ email })))).toBe("email");
    expect(await why(await sign(claims({ jti: "not-a-uuid" })))).toBe("jti");
  });
  it("refuses a tampered payload or signature, and another key's signature", async () => {
    const [h, p, s] = (await sign(claims())).split(".");
    const evil = b64u(JSON.stringify(claims({ email: "evil@example.org" })));
    expect(await why(`${h}.${evil}.${s}`)).toBe("signature");
    const flipped = s.slice(0, -2) + (s.endsWith("AA") ? "BB" : "AA");
    expect(await why(`${h}.${p}.${flipped}`)).toBe("signature");
    expect(await why(`${h}.${p}.${s.slice(0, 40)}`)).toBe("signature");
    expect(await why(await sign(claims(), {}, (await gen()).privateKey))).toBe("signature");
  });
  it("refuses what isn't a compact JWS, or is too long", async () => {
    for (const x of [undefined, null, 5, {}, "", "a.b", "a.b.c.d", "a.b.c", "é.b.c", `${"a".repeat(4094)}.b.c`]) expect(await why(x)).not.toBe("ok");
  });
});

// ---------- the function ----------
const BASE = "https://gm.test";
let burned: Set<string>;
let calls: { path: string; method: string; body: Record<string, unknown> | null }[];
let known: Map<string, string>; // email -> auth user id
let linkOk = true;
let burnStatus: number | null = null; // makes the jti insert answer with this status

function fakeFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const path = String(input instanceof Request ? input.url : input).replace(BASE, "");
  const method = init?.method ?? "GET";
  const body = init?.body ? JSON.parse(String(init.body)) : null;
  calls.push({ path, method, body });
  const res = (status: number, b: unknown = {}) => Promise.resolve(new Response(JSON.stringify(b), { status }));
  if (path === "/rest/v1/eto_jti" && method === "POST") {
    if (burnStatus) return res(burnStatus);
    if (burned.has(body.jti)) return res(409);
    burned.add(body.jti);
    return res(201);
  }
  if (path.startsWith("/rest/v1/eto_jti?") && method === "DELETE") return res(204);
  if (path === "/auth/v1/admin/users") {
    if (known.has(body.email)) return res(422, { error_code: "email_exists" });
    known.set(body.email, `uid-${known.size + 1}`);
    return res(200, { id: known.get(body.email) });
  }
  if (path === "/auth/v1/admin/generate_link") {
    if (!linkOk) return res(500);
    return res(200, { id: known.get(body.email), email: body.email, hashed_token: "hash-1", email_otp: "123456", action_link: "https://gm.test/auth/v1/verify?token=hash-1" });
  }
  if (path === "/rest/v1/eto_access?on_conflict=owner") return res(201);
  return res(500);
}

let handle: (req: Request) => Promise<Response>;
beforeAll(async () => {
  const env: Record<string, string> = { SUPABASE_URL: BASE, SUPABASE_SERVICE_ROLE_KEY: "service" };
  (globalThis as Record<string, unknown>).Deno = { env: { get: (k: string) => env[k] } };
  vi.stubGlobal("fetch", fakeFetch);
  handle = (await import("../../supabase/functions/eto-signin/index")).handle;
});
beforeEach(() => { burned = new Set(); calls = []; known = new Map(); linkOk = true; burnStatus = null; });

const post = async (assertion: unknown, origin: string | null = "https://rendellrich.github.io", raw?: string) => {
  const res = await handle(new Request(`${BASE}/functions/v1/eto-signin`, {
    method: "POST", headers: { ...(origin ? { Origin: origin } : {}), "Content-Type": "application/json" }, body: raw ?? JSON.stringify({ assertion }),
  }));
  return { status: res.status, headers: res.headers, text: await res.text() };
};
// The function reads the real clock, so these are signed for now.
const fresh = (over: Record<string, unknown> = {}) => { const n = Math.floor(Date.now() / 1000); return sign(claims({ iat: n, exp: n + 60, ...over })); };

describe("the eto-signin function", () => {
  it("makes the account, grants 12 hours, and hands back only the email and a token hash", async () => {
    const t0 = Date.now();
    const r = await post(await fresh());
    expect(r.status).toBe(200);
    expect(JSON.parse(r.text)).toEqual({ email: "ren@example.org", token_hash: "hash-1" });
    expect(r.text).not.toMatch(/action_link|https?:|123456/);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(r.headers.get("access-control-allow-origin")).toBe("https://rendellrich.github.io");
    expect(calls.find((c) => c.path === "/auth/v1/admin/users")!.body).toEqual({ email: "ren@example.org", email_confirm: true });
    expect(calls.find((c) => c.path === "/auth/v1/admin/generate_link")!.body).toEqual({ type: "magiclink", email: "ren@example.org" });
    const grant = calls.find((c) => c.path.startsWith("/rest/v1/eto_access"))!;
    expect(grant.body!.owner).toBe("uid-1");
    const ms = Date.parse(String(grant.body!.expires_at)) - t0;
    expect(ms).toBeGreaterThan(12 * 3600_000 - 5000);
    expect(ms).toBeLessThan(12 * 3600_000 + 5000);
  });
  it("reuses an existing matcher account for the same email", async () => {
    known.set("ren@example.org", "uid-old");
    const r = await post(await fresh());
    expect(r.status).toBe(200);
    expect(calls.find((c) => c.path.startsWith("/rest/v1/eto_access"))!.body!.owner).toBe("uid-old");
  });
  it("burns the jti: the same assertion works once", async () => {
    const jws = await fresh();
    expect((await post(jws)).status).toBe(200);
    const again = await post(jws);
    expect(again.status).toBe(401);
    expect(again.text).not.toContain("hash-1");
  });
  it("answers a bad assertion with a plain 401 and touches nothing", async () => {
    const n = Math.floor(Date.now() / 1000);
    for (const bad of [await fresh({ role: "family" }), await fresh({ aud: "x" }), await sign(claims({ iat: n - 600, exp: n - 540 })), "a.b.c", 5, undefined]) {
      expect((await post(bad)).status).toBe(401);
    }
    expect(calls).toHaveLength(0);
  });
  it("answers a malformed or oversized body with 400", async () => {
    expect((await post(null, undefined, "not json")).status).toBe(400);
    expect((await post(null, undefined, JSON.stringify({ assertion: "a".repeat(9000) }))).status).toBe(400);
  });
  it("answers only POST from the site's origins", async () => {
    expect((await post(await fresh(), "https://evil.example")).status).toBe(401);
    expect(calls).toHaveLength(0);
    const get = await handle(new Request(`${BASE}/functions/v1/eto-signin`, { method: "GET" }));
    expect(get.status).toBe(405);
    const pre = await handle(new Request(`${BASE}/functions/v1/eto-signin`, { method: "OPTIONS", headers: { Origin: "https://rendellrich.github.io" } }));
    expect(pre.headers.get("access-control-allow-origin")).toBe("https://rendellrich.github.io");
    const unknown = await handle(new Request(`${BASE}/functions/v1/eto-signin`, { method: "OPTIONS", headers: { Origin: "https://evil.example" } }));
    expect(unknown.headers.get("access-control-allow-origin")).toBe("https://grantmatcher.solutionsbyrich.com"); // the first allowed one
  });
  it("also answers from the new address", async () => {
    const r = await post(await fresh(), "https://grantmatcher.solutionsbyrich.com");
    expect(r.status).toBe(200);
    expect(r.headers.get("access-control-allow-origin")).toBe("https://grantmatcher.solutionsbyrich.com");
    const pre = await handle(new Request(`${BASE}/functions/v1/eto-signin`, { method: "OPTIONS", headers: { Origin: "https://grantmatcher.solutionsbyrich.com" } }));
    expect(pre.headers.get("access-control-allow-origin")).toBe("https://grantmatcher.solutionsbyrich.com");
  });
  it("fails closed, with a generic message and no assertion, email or token in the log", async () => {
    linkOk = false;
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const jws = await fresh();
    const r = await post(jws);
    expect(r.status).toBe(500);
    expect(r.text).not.toContain(jws);
    expect(JSON.stringify(log.mock.calls)).not.toContain(jws.split(".")[1]);
    expect(JSON.stringify(log.mock.calls)).not.toContain("ren@example.org");
    expect(calls.some((c) => c.path.startsWith("/rest/v1/eto_access"))).toBe(false);
    log.mockRestore();
  });
  it("fails closed when burning the jti fails with a status other than 409", async () => {
    burnStatus = 500;
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const jws = await fresh();
    const r = await post(jws);
    expect(r.status).toBe(500);
    expect(JSON.parse(r.text)).toEqual({ error: "Sign-in is unavailable right now." });
    // It stopped at the jti: no user made, no link, no access granted, nothing cleaned up.
    expect(calls.map((c) => c.path)).toEqual(["/rest/v1/eto_jti"]);
    const logged = JSON.stringify(log.mock.calls);
    for (const secret of [jws, jws.split(".")[1], "ren@example.org", "hash-1", "123456"]) expect(logged).not.toContain(secret);
    log.mockRestore();
  });
});
