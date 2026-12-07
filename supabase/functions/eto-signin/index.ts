// Signs a person in to the matcher from Exceed the Odds' Owner/Admin page, where Google sign-in can't run in a frame.
//
//   POST { "assertion": "<compact JWS signed by ETO>" }  ->  { "email", "token_hash" }
//
// The page then calls supabase.auth.verifyOtp({ token_hash, type: "magiclink" }) and has a session. The assertion
// is checked in _shared/eto-assertion.ts and its jti is burned, so it works once. The same email gets, for 12 hours,
// the full search results (public.eto_access, read by record_search); the account's plan is never changed.
// Deployed by hand, like ingest:  supabase functions deploy eto-signin --project-ref lthfecwgvpekrjjqszof
// Nothing here is logged except a status code. Never the assertion, the email or a token.
import { verifyAssertion } from "../_shared/eto-assertion.ts";

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (req: Request) => Response | Promise<Response>): void;
};

const BASE = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/$/, "");
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") ?? "https://grantmatcher.solutionsbyrich.com,https://rendellrich.github.io,http://localhost:5173,http://localhost:4173").split(",").map((s) => s.trim());
const MAX_BODY = 8_000;
const ACCESS_MS = 12 * 60 * 60 * 1000;
const KEEP_JTI_MS = 60 * 60 * 1000;

const service = { Authorization: `Bearer ${SERVICE}`, apikey: SERVICE, "Content-Type": "application/json" };

function cors(origin: string | null): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": origin && ORIGINS.includes(origin) ? origin : ORIGINS[0],
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
}
const reply = (origin: string | null, status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(origin), "Content-Type": "application/json", "Cache-Control": "no-store" } });
const refused = (origin: string | null) => reply(origin, 401, { error: "Not signed in." });

async function rest(path: string, init: RequestInit): Promise<Response> {
  return fetch(`${BASE}${path}`, { ...init, headers: { ...service, ...(init.headers as Record<string, string> | undefined) } });
}

export async function handle(req: Request): Promise<Response> {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(origin) });
  if (req.method !== "POST") return reply(origin, 405, { error: "POST only" });
  if (origin && !ORIGINS.includes(origin)) return refused(origin);
  const raw = await req.text();
  if (raw.length > MAX_BODY) return reply(origin, 400, { error: "Bad request." });
  let assertion: unknown;
  try { assertion = JSON.parse(raw)?.assertion; } catch { return reply(origin, 400, { error: "Bad request." }); }
  const now = Date.now();
  const v = await verifyAssertion(assertion, Math.floor(now / 1000));
  if (!v.ok) return refused(origin);
  const { email, jti } = v.claims;
  try {
    // Burn the jti first: a second try with the same assertion stops here.
    const burn = await rest("/rest/v1/eto_jti", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ jti }) });
    if (burn.status === 409) return refused(origin);
    if (!burn.ok) throw new Error(`jti ${burn.status}`);

    // The matcher account for this email: found, or made (confirmed, since ETO has verified the address).
    const made = await rest("/auth/v1/admin/users", { method: "POST", body: JSON.stringify({ email, email_confirm: true }) });
    if (!made.ok && made.status !== 422 && made.status !== 409) throw new Error(`user ${made.status}`); // 422/409: it exists already
    const link = await rest("/auth/v1/admin/generate_link", { method: "POST", body: JSON.stringify({ type: "magiclink", email }) });
    if (!link.ok) throw new Error(`link ${link.status}`);
    const { id, hashed_token: tokenHash } = (await link.json()) as { id?: string; hashed_token?: string };
    if (!id || !tokenHash) throw new Error("link without a user or token");

    const grant = await rest("/rest/v1/eto_access?on_conflict=owner", {
      method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({ owner: id, expires_at: new Date(now + ACCESS_MS).toISOString() }),
    });
    if (!grant.ok) throw new Error(`grant ${grant.status}`);

    // Old jti rows are no use once the assertion has expired. A failed clean-up changes nothing.
    await rest(`/rest/v1/eto_jti?burned_at=lt.${encodeURIComponent(new Date(now - KEEP_JTI_MS).toISOString())}`, { method: "DELETE" }).catch(() => undefined);
    return reply(origin, 200, { email, token_hash: tokenHash });
  } catch (e) {
    console.error("eto-signin failed:", e instanceof Error ? e.message : "error");
    return reply(origin, 500, { error: "Sign-in is unavailable right now." });
  }
}

if (typeof Deno !== "undefined" && typeof Deno.serve === "function") Deno.serve(handle);
