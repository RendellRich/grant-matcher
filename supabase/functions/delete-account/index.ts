// Deletes the signed-in person's Grant Matcher account, when they ask from the Account panel.
//
//   POST { "confirm": true }  with the person's own sign-in token  ->  { "deleted": true }
//
// In this order, stopping at the first failure:
//   1. Checks the sign-in token with Supabase Auth, as billing does.
//   2. Cancels, at once, every Stripe subscription on the account's Stripe customer that hasn't ended. A failed cancel stops
//      here, before anything is deleted, so no one keeps paying for an account that is gone. No refund is made here.
//   3. Deletes the account row. ON DELETE CASCADE takes the saved profiles (with their shortlist_items and match_runs),
//      reminders, search_log and free_opens; the email settings are columns on the row itself. email_log rows keep no link
//      (their profile_id is set to null).
//   4. Deletes the sign-in with the Auth admin API, which also takes eto_access.
// The Stripe customer, its invoices and its payments are never deleted: billing records the law requires stay in Stripe.
// Run again after a failure, it finishes the job: with no account row left, it goes straight to step 4.
// Deployed by hand, like eto-signin:  supabase functions deploy delete-account --project-ref lthfecwgvpekrjjqszof
// Secrets: STRIPE_SECRET_KEY (the restricted key billing uses; it needs Subscriptions write). Nothing is logged but a status.
import { ENDED } from "../_shared/billing-core.ts";

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (req: Request) => Response | Promise<Response>): void;
};

const BASE = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/$/, "");
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const PUBLIC_KEY = (() => {
  try { return JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}").default ?? Deno.env.get("SUPABASE_ANON_KEY") ?? ""; } catch { return Deno.env.get("SUPABASE_ANON_KEY") ?? ""; }
})();
const ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") ?? "https://grantmatcher.solutionsbyrich.com,https://rendellrich.github.io,http://localhost:5173,http://localhost:4173").split(",").map((s) => s.trim());
const KEY = Deno.env.get("STRIPE_SECRET_KEY") ?? "";
const STRIPE = "https://api.stripe.com/v1";

const service = { Authorization: `Bearer ${SERVICE}`, apikey: SERVICE, "Content-Type": "application/json" };
const stripeAuth = { Authorization: `Bearer ${KEY}` };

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
const UNAVAILABLE = "Couldn't delete your account right now. Try again in a minute.";

async function currentUser(token: string | null): Promise<string | null> {
  if (!token || token.split(".").length !== 3) return null;
  const res = await fetch(`${BASE}/auth/v1/user`, { headers: { apikey: PUBLIC_KEY, Authorization: `Bearer ${token}` } });
  if (!res.ok) return null;
  const u = await res.json().catch(() => null);
  return typeof u?.id === "string" && u.id ? u.id : null;
}

/** Cancels every subscription on the customer that hasn't ended. Throws if Stripe can't be read or a cancel fails. */
async function cancelSubscriptions(customer: string): Promise<void> {
  let after = "";
  for (;;) {
    const res = await fetch(`${STRIPE}/subscriptions?customer=${encodeURIComponent(customer)}&status=all&limit=100${after}`, { headers: stripeAuth });
    if (!res.ok) throw new Error(`list subscriptions ${res.status}`);
    const page = (await res.json()) as { data: { id: string; status: string }[]; has_more: boolean };
    for (const s of page.data) {
      if (ENDED.includes(s.status)) continue;
      const cancel = await fetch(`${STRIPE}/subscriptions/${encodeURIComponent(s.id)}`, { method: "DELETE", headers: stripeAuth });
      if (!cancel.ok && cancel.status !== 404) throw new Error(`cancel subscription ${cancel.status}`); // 404: already gone
    }
    if (!page.has_more || !page.data.length) return;
    after = `&starting_after=${encodeURIComponent(page.data[page.data.length - 1].id)}`;
  }
}

export async function handle(req: Request): Promise<Response> {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(origin) });
  if (req.method !== "POST") return reply(origin, 405, { error: "POST only" });
  if (origin && !ORIGINS.includes(origin)) return reply(origin, 403, { error: "Not allowed." });
  let body: { confirm?: unknown };
  try { body = await req.json(); } catch { return reply(origin, 400, { error: "Bad request." }); }
  if (body?.confirm !== true) return reply(origin, 400, { error: "Confirm that you want to delete your account." });
  try {
    const userId = await currentUser(req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? null);
    if (!userId) return reply(origin, 401, { error: "Sign in first." });

    const read = await fetch(`${BASE}/rest/v1/accounts?owner=eq.${encodeURIComponent(userId)}&select=id,stripe_customer_id`, { headers: service });
    if (!read.ok) throw new Error(`accounts ${read.status}`);
    const acct = ((await read.json()) as { id: string; stripe_customer_id: string | null }[])[0] ?? null;

    if (acct) {
      if (acct.stripe_customer_id) {
        if (!KEY) return reply(origin, 503, { error: UNAVAILABLE });
        await cancelSubscriptions(acct.stripe_customer_id);
      }
      const gone = await fetch(`${BASE}/rest/v1/accounts?id=eq.${encodeURIComponent(acct.id)}`, { method: "DELETE", headers: { ...service, Prefer: "return=minimal" } });
      if (!gone.ok) throw new Error(`delete account ${gone.status}`);
    }

    const user = await fetch(`${BASE}/auth/v1/admin/users/${encodeURIComponent(userId)}`, { method: "DELETE", headers: service });
    if (!user.ok && user.status !== 404) throw new Error(`delete user ${user.status}`);
    return reply(origin, 200, { deleted: true });
  } catch (e) {
    console.error("delete-account failed:", e instanceof Error ? e.message : "error");
    return reply(origin, 500, { error: UNAVAILABLE });
  }
}

if (typeof Deno !== "undefined" && typeof Deno.serve === "function") Deno.serve(handle);
