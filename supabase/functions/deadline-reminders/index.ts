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
// Reminders are opt-in for every account (accounts.remind_on, off by default). A free account has at most FREE_REMINDER_CAP
// grants at a time (the database holds it too); each reminder's date is the grant's earliest required step (web/src/steps.ts).
// EMAIL_DRY_RUN=1 builds everything and sends nothing: no Resend request, and nothing is marked sent
// (due_reminders only reads, so a reminder dry run costs no one a reminder).
//
// Secrets: RESEND_API_KEY. Built into one file by `npm run build:reminders` in web/.
import { reminderEmail, type ReminderAccount } from "../../../web/src/server/reminder-email";
import { sendMail } from "../../../web/src/server/mailer";
import { FREE_REMINDER_CAP } from "../../../web/src/plancopy";
import { addCounts, emptyCounts, guardReminders, logCounts, lookupForKeys } from "../../../web/src/server/stale-guard";
import { exportFiles } from "../_shared/export-files";
import { storeFromEnv } from "../../../web/src/server/blobstore";

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (req: Request) => Response | Promise<Response>): void;
};

const BASE = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/$/, "");
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const RESEND = Deno.env.get("RESEND_API_KEY") ?? "";
const FROM = Deno.env.get("DIGEST_FROM") ?? "Grant Matcher <noreply@solutionsbyrich.com>";
const SITE = Deno.env.get("SITE_URL") ?? "https://grantmatcher.solutionsbyrich.com/";
const DRY = () => Deno.env.get("EMAIL_DRY_RUN") === "1";
const service = { Authorization: `Bearer ${SERVICE}`, apikey: SERVICE, "Content-Type": "application/json" };

async function rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch(`${BASE}/rest/v1/rpc/${name}`, { method: "POST", headers: service, body: JSON.stringify(args) });
  if (!res.ok) throw new Error(`${name} ${res.status}`);
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

const files = exportFiles(storeFromEnv((k) => Deno.env.get(k), BASE, SERVICE));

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
  if (!RESEND && !DRY()) return new Response("not set up", { status: 503 });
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
      if (done.length && !DRY()) await rpc("mark_reminders", { p_account: raw.account_id, p_keys: done });
      const a = g.account;
      // The database already holds a free account to its cap; this is the second check, soonest dates first.
      if (a.paid === false) a.items = a.items.sort((x, y) => x.due.localeCompare(y.due)).slice(0, FREE_REMINDER_CAP);
      if (!a.items.length) continue;
      const oneClick = `${BASE}/functions/v1/deadline-reminders?off=${a.token}`;
      const mail = reminderEmail(a, SITE, `${SITE}?reminders-off=${a.token}`);
      await sendMail({ key: RESEND, from: FROM, to: a.email, mail, unsubscribe: oneClick, dry: DRY() });
      if (!DRY()) await rpc("mark_reminders", { p_account: a.account_id, p_keys: a.items.map(keyOf) });
      sent++;
    } catch (e) {
      failed++;
      console.error("deadline-reminders failed:", raw.account_id, e instanceof Error ? e.message : String(e));
    }
  }
  logCounts("deadline-reminders", counts);
  return new Response(`${DRY() ? "dry run, would send" : "sent"} ${sent}${failed ? `, failed ${failed}` : ""}`, { status: failed && !sent ? 500 : 200 });
}

if (typeof Deno !== "undefined" && typeof Deno.serve === "function") Deno.serve(handle);
