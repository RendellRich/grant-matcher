// "Post your grant": takes a funder's submission from the form and stores it as pending in public.submissions.
//
//   POST { ...form fields }  ->  { ok: true }  or  { errors: { field: message } }  or  429 { error }
//
// The browser roles have no access to the table (supabase/migrations/20261201120000_submissions.sql), so this function
// (service role) is the only way in. It checks length limits, personal data, the apply link and a hidden honeypot field
// (web/src/posting.ts), and limits each caller: 2 an hour and 5 a day per keyed IP hash, 300 a day for the site.
// It sends no email, ever: not to the funder, not to the Grant Matcher team. Nothing from the body is logged.
// Built into one file by `npm run build:post` in web/ and deployed with the other bundled functions.
import { MAX_BODY, rateVerdict, validateSubmission } from "../../../web/src/posting";

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (req: Request) => Response | Promise<Response>): void;
};

const BASE = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/$/, "");
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const SALT = Deno.env.get("POST_IP_SALT") ?? SERVICE; // a secret either way, so a hash can't be reversed by trying every address
const ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") ?? "https://rendellrich.github.io,http://localhost:5173,http://localhost:4173").split(",").map((s) => s.trim());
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

async function ipHash(req: Request): Promise<string> {
  // cf-connecting-ip is set by the platform; failing that, the LAST x-forwarded-for entry (the proxy's, not one the caller wrote).
  const ip = (req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for")?.split(",").pop() ?? "unknown").trim().slice(0, 64);
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${SALT}|${ip}`));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** How many rows match, from PostgREST's Content-Range, without reading them. */
async function count(query: string): Promise<number> {
  const r = await fetch(`${BASE}/rest/v1/submissions?select=id&${query}`, { headers: { ...service, Prefer: "count=exact", Range: "0-0" } });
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
  const v = validateSubmission(body);
  if (!v.ok && v.honeypot) return reply(origin, 200, { ok: true }); // looks like success to a bot; nothing is stored
  if (!v.ok) return reply(origin, 400, { errors: v.errors });
  try {
    const hash = await ipHash(req);
    const now = Date.now();
    const since = (ms: number) => encodeURIComponent(new Date(now - ms).toISOString());
    const [ipHour, ipDay, siteDay] = await Promise.all([
      count(`ip_hash=eq.${hash}&created_at=gte.${since(36e5)}`),
      count(`ip_hash=eq.${hash}&created_at=gte.${since(864e5)}`),
      count(`created_at=gte.${since(864e5)}`),
    ]);
    if ([ipHour, ipDay, siteDay].some(Number.isNaN)) throw new Error("count unreadable");
    const limit = rateVerdict({ ipHour, ipDay, siteDay });
    if (limit !== "ok") {
      return reply(origin, 429, { error: limit === "ip" ? "You have sent several already. Please try again tomorrow." : "We are not taking more today. Please try again tomorrow." });
    }
    // The counts above turn most callers away early. This call checks them again and inserts in one locked step, so a
    // burst of parallel posts can't all read "under the limit" (public.insert_submission, in the migration).
    const ins = await fetch(`${BASE}/rest/v1/rpc/insert_submission`, {
      method: "POST", headers: { ...service, "Content-Type": "application/json" },
      body: JSON.stringify({ p: { ...v.clean, flags: v.flags }, p_ip_hash: hash }),
    });
    if (!ins.ok) throw new Error(`insert ${ins.status}`);
    const verdict = (await ins.json()) as string;
    if (verdict === "ip" || verdict === "site") return reply(origin, 429, { error: "We are not taking more from you right now. Please try again tomorrow." });
    return reply(origin, 200, { ok: true }); // "dup" (this program is already waiting or listed) looks like success too
  } catch (e) {
    console.error("post-grant failed:", e instanceof Error ? e.message : "error");
    return reply(origin, 500, { error: "Posting is unavailable right now. Please try again later." });
  }
}

if (typeof Deno !== "undefined" && typeof Deno.serve === "function") Deno.serve(handle);
