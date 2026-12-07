// "Post your grant": takes a funder's submission (or a request to take a posting down) from the form and stores it as
// pending, for a person to review.
//
//   POST { ...form fields }                ->  { ok: true }  or  { errors: { field: message } }  or  429 { error }
//   POST { kind: "removal", ...fields }    ->  the same, stored in public.removal_requests
//   POST { kind: "listing", request_type, ...fields }  ->  { ok: true, received: "listing" }: a correction or removal asked
//     from a funder's card. Stored in public.removal_requests under the same limits. It changes nothing by itself: a
//     person checks it first (docs/corrections.md).
//
// The browser roles have no access to the tables (supabase/migrations/20261201120000_submissions.sql), so this function
// (service role) is the only way in. It checks length limits, personal data, the apply link and a hidden honeypot field
// (web/src/posting.ts), turns most callers away on the early counts, and public.insert_submission checks them again and
// inserts under one lock. Limits: 2 an hour and 5 a day per caller (an IPv4 address or an IPv6 /64, keyed hash), and 300 a
// day for the site, and a separate 300 a day for removal and correction requests. It sends no email, ever (account emails are opt-in and come from weekly-email and deadline-reminders, never to a posting's contact email). Nothing from the body is logged.
// The caller's address comes from cf-connecting-ip, else the last x-forwarded-for entry (the one the platform's proxy added).
// With neither, the request is refused: pooling everyone under one key would cap the whole site at two posts an hour.
// Built into one file by `npm run build:post` in web/ and deployed with the other bundled functions.
import { ipKey, MAX_BODY, RATE, rateVerdict, validateListing, validateRemoval, validateSubmission } from "../../../web/src/posting";

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (req: Request) => Response | Promise<Response>): void;
};

const BASE = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/$/, "");
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
// POST_IP_SALT is required (set it as a function secret). The service key is only a safety net so a missing salt can't take
// posting down; it is still secret, but it ties the hashes to a key that rotates.
const SALT = Deno.env.get("POST_IP_SALT") ?? "";
if (!SALT) console.warn("post-grant: POST_IP_SALT is not set; falling back to the service key. Set it as a function secret.");
// Only the live site by default; add localhost origins for local work through the ALLOWED_ORIGINS secret.
const ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") ?? "https://grantmatcher.solutionsbyrich.com,https://rendellrich.github.io").split(",").map((s) => s.trim());
const service = { Authorization: `Bearer ${SERVICE}`, apikey: SERVICE };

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

async function ipHash(req: Request): Promise<string | null> {
  const key = ipKey(req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for")?.split(",").pop());
  if (!key) return null;
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${SALT || SERVICE}|${key}`));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** How many rows match, from PostgREST's Content-Range, without reading them. */
async function count(table: string, query: string): Promise<number> {
  const r = await fetch(`${BASE}/rest/v1/${table}?select=id&${query}`, { headers: { ...service, Prefer: "count=exact", Range: "0-0" } });
  if (!r.ok) throw new Error(`count ${r.status}`);
  return Number(r.headers.get("content-range")?.split("/")[1] ?? NaN);
}

export async function handle(req: Request): Promise<Response> {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(origin) });
  if (req.method !== "POST") return reply(origin, 405, { error: "POST only" });
  if (origin && !ORIGINS.includes(origin)) return reply(origin, 403, { error: "Not allowed." });
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return reply(origin, 413, { error: "That is too long to send." });
  const raw = await req.text();
  if (raw.length > MAX_BODY) return reply(origin, 413, { error: "That is too long to send." });
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return reply(origin, 400, { error: "Bad request." }); }
  const kind = typeof body === "object" && body !== null ? (body as { kind?: unknown }).kind : undefined;
  const listing = kind === "listing";
  const removal = listing || kind === "removal";
  const v = listing ? validateListing(body) : removal ? validateRemoval(body) : validateSubmission(body);
  // The page takes "received" as proof that this version, not an older one, took a card's request.
  const taken = { ok: true, ...(listing ? { received: "listing" } : {}) };
  if (!v.ok && v.honeypot) return reply(origin, 200, taken); // looks like success to a bot; nothing is stored
  if (!v.ok) return reply(origin, 400, { errors: v.errors });
  try {
    const hash = await ipHash(req);
    if (!hash) {
      console.error("post-grant: no usable client address header (cf-connecting-ip or x-forwarded-for); refused");
      return reply(origin, 503, { error: "Posting is unavailable right now. Please try again later." });
    }
    const table = removal ? "removal_requests" : "submissions";
    const now = Date.now();
    const since = (ms: number) => encodeURIComponent(new Date(now - ms).toISOString());
    const [ipHour, ipDay, siteDay] = await Promise.all([
      count(table, `ip_hash=eq.${hash}&created_at=gte.${since(36e5)}`),
      count(table, `ip_hash=eq.${hash}&created_at=gte.${since(864e5)}`),
      count(table, `created_at=gte.${since(864e5)}`),
    ]);
    if ([ipHour, ipDay, siteDay].some(Number.isNaN)) throw new Error("count unreadable");
    if (rateVerdict({ ipHour, ipDay, siteDay }, removal ? RATE.removalSiteDay : RATE.siteDay) !== "ok") {
      return reply(origin, 429, { error: "We are not taking more from you right now. Please try again tomorrow." });
    }
    // The counts above turn most callers away early. This call checks them again and inserts in one locked step, so a
    // burst of parallel posts can't all read "under the limit" (public.insert_submission, in the migration).
    const ins = await fetch(`${BASE}/rest/v1/rpc/${removal ? "insert_removal_request" : "insert_submission"}`, {
      method: "POST", headers: { ...service, "Content-Type": "application/json" },
      body: JSON.stringify({ p: removal ? v.clean : { ...v.clean, flags: (v as { flags?: string[] }).flags ?? [] }, p_ip_hash: hash }),
    });
    if (!ins.ok) throw new Error(`insert ${ins.status}`);
    const verdict = (await ins.json()) as string;
    if (verdict === "ip" || verdict === "site") return reply(origin, 429, { error: "We are not taking more from you right now. Please try again tomorrow." });
    return reply(origin, 200, taken); // "dup" (this program is already waiting or listed) looks like success too
  } catch (e) {
    console.error("post-grant failed:", e instanceof Error ? e.message : "error");
    return reply(origin, 500, { error: "Posting is unavailable right now. Please try again later." });
  }
}

if (typeof Deno !== "undefined" && typeof Deno.serve === "function") Deno.serve(handle);
