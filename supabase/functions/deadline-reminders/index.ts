// Deadline reminders. pg_cron calls this every ten minutes from 8 to 11 am Eastern with the job's token
// (private.job_tokens). Each call takes up to 25 accounts with reminders due today (public.due_reminders),
// sends each one email listing them (web/src/server/reminder-email.ts) and marks them sent, so a reminder
// goes out once. POST ?off=<token> turns reminders off (the page's confirm button, and one-click).
//
// Before an email is built, each reminder is checked again against the current export (web/src/server/stale-guard.ts):
// a grant that is gone, dead or closed is left out (and marked, so it doesn't hold up the queue), one whose data is stale
// is left out and tried again at the next run (a refresh outage mustn't use up a reminder), and a date that moved is
// corrected in the email. The counts are logged, also when the export can't be read.
//
// Secrets: RESEND_API_KEY. Built into one file by `npm run build:reminders` in web/.
import { reminderEmail, type ReminderAccount } from "../../../web/src/server/reminder-email";
import { addCounts, emptyCounts, guardReminders, logCounts, lookupForKeys, type Files, type Meta } from "../../../web/src/server/stale-guard";

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (req: Request) => Response | Promise<Response>): void;
};

const BASE = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/$/, "");
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const RESEND = Deno.env.get("RESEND_API_KEY") ?? "";
const FROM = Deno.env.get("DIGEST_FROM") ?? "Grant Matcher <noreply@solutionsbyrich.com>";
const SITE = Deno.env.get("SITE_URL") ?? "https://rendellrich.github.io/grant-matcher/";
const service = { Authorization: `Bearer ${SERVICE}`, apikey: SERVICE, "Content-Type": "application/json" };

async function rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch(`${BASE}/rest/v1/rpc/${name}`, { method: "POST", headers: service, body: JSON.stringify(args) });
  if (!res.ok) throw new Error(`${name} ${res.status}`);
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

// The export's files, read the way the weekly email reads them (weekly-email/index.ts), without the vectors.
const STORAGE = `${BASE}/storage/v1/object`;
async function parse<T>(res: Response): Promise<T> {
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    return JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).text()) as T;
  }
  return JSON.parse(new TextDecoder().decode(bytes)) as T;
}
const data = (name: string) => fetch(`${STORAGE}/authenticated/data/${name}`, { headers: service });
const files: Files = {
  async names() {
    const res = await fetch(`${STORAGE}/list/data`, { method: "POST", headers: service, body: JSON.stringify({ prefix: "", limit: 1000, offset: 0 }) });
    if (!res.ok) throw new Error(`list ${res.status}`);
    return new Set(((await res.json()) as { name: string }[]).map((r) => r.name));
  },
  async meta() {
    const res = await data("meta.json");
    if (!res.ok) throw new Error(`meta.json ${res.status}`);
    return parse<Meta>(res);
  },
  async records(name) {
    // A foundation file has a slim copy, the one the search and the weekly email read.
    for (const file of name.startsWith("foundations-") ? [`${name}.slim.json.gz`, `${name}.json.gz`] : [`${name}.json.gz`]) {
      const res = await data(file);
      if (res.status === 404 || res.status === 400) continue;
      if (!res.ok) throw new Error(`${file} ${res.status}`);
      return (await parse<{ records: Record<string, unknown>[] }>(res)).records;
    }
    return null;
  },
  async foundationStates() {
    const res = await data("foundation-states.json");
    if (res.status === 404 || res.status === 400) return null;
    if (!res.ok) throw new Error(`foundation-states ${res.status}`);
    return parse<Record<string, string[]>>(res);
  },
};

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const say = (text: string, status = 200) => new Response(text, { status, headers: { ...CORS, "Content-Type": "text/plain; charset=utf-8" } });

export async function handle(req: Request): Promise<Response> {
  const off = new URL(req.url).searchParams.get("off");
  if (off !== null) {
    if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
    if (req.method !== "POST") return say("To turn off deadline reminders, use the link in the email and press the button.", 405);
    if (!/^[0-9a-f-]{36}$/i.test(off)) return say("That link isn't right.", 400);
    return say((await rpc<boolean>("reminders_off", { p_token: off })) ? "off" : "already off");
  }
  if (req.method !== "POST") return new Response("POST only", { status: 405 });
  const token = req.headers.get("x-job-token") ?? "";
  if (!token || !(await rpc<boolean>("check_job_token", { p_name: "deadline-reminders", p_token: token }))) {
    return new Response("not allowed", { status: 401 });
  }
  if (!RESEND) return new Response("not set up", { status: 503 });
  const due = (await rpc<ReminderAccount[]>("due_reminders", { p_limit: 25 })) ?? [];
  if (!due.length) return new Response("none due", { status: 200 });
  let sent = 0, failed = 0, counts = emptyCounts();
  const now = new Date();
  // If the export can't be read, nothing is sent: a reminder that couldn't be checked doesn't go out.
  let checked;
  try {
    checked = await lookupForKeys(files, due.flatMap((a) => a.items.map((x) => x.key)), now);
  } catch (e) {
    logCounts("deadline-reminders", counts, { error: "export unreadable" });
    console.error("deadline-reminders: export unreadable:", e instanceof Error ? e.message : String(e));
    return new Response("export unreadable", { status: 500 });
  }
  // A partly written export is not checked against: the whole run is skipped, with nothing sent, dropped or marked.
  if ("skip" in checked) {
    logCounts("deadline-reminders", counts, { skipped: checked.skip });
    return new Response(`skipped: ${checked.skip}`, { status: 503 });
  }
  const lookup = checked.lookup;
  for (const raw of due) {
    try {
      const g = guardReminders(raw, lookup, now);
      counts = addCounts(counts, g.counts);
      const keyOf = (x: ReminderAccount["items"][number]) => `${x.client ?? ""}|${x.key}`;
      // Gone, dead or closed won't come back: marked. Stale data may, so those are left to be tried again.
      const done = g.dropped.filter((d) => d.reason !== "old").map((d) => keyOf(d.item));
      if (done.length) await rpc("mark_reminders", { p_account: raw.account_id, p_keys: done });
      const a = g.account;
      if (!a.items.length) continue;
      const oneClick = `${BASE}/functions/v1/deadline-reminders?off=${a.token}`;
      const mail = reminderEmail(a, SITE, `${SITE}?reminders-off=${a.token}`);
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${RESEND}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: FROM, to: [a.email], reply_to: "ren@solutionsbyrich.com", subject: mail.subject, html: mail.html, text: mail.text,
          headers: { "List-Unsubscribe": `<${oneClick}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
        }),
      });
      if (!res.ok) throw new Error(`resend ${res.status} ${(await res.text()).slice(0, 200)}`);
      await rpc("mark_reminders", { p_account: a.account_id, p_keys: a.items.map(keyOf) });
      sent++;
    } catch (e) {
      failed++;
      console.error("deadline-reminders failed:", raw.account_id, e instanceof Error ? e.message : String(e));
    }
  }
  logCounts("deadline-reminders", counts);
  return new Response(`sent ${sent}${failed ? `, failed ${failed}` : ""}`, { status: failed && !sent ? 500 : 200 });
}

if (typeof Deno !== "undefined" && typeof Deno.serve === "function") Deno.serve(handle);
