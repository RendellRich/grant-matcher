// The weekly email of new strong matches. pg_cron calls this every ten minutes with the job's token
// (private.job_tokens). Each call takes one account that is due (public.take_digest), scores its saved profile
// with the page's own code (web/src/server/digest.ts), and emails the strong matches it hasn't sent before.
// The first run after someone turns the email on only remembers what already matches, so the first email holds
// what is new since then. POST ?off=<token> turns the email off (the page's confirm button, and one-click).
// Consultant accounts get an email per client, or one combined email, for each client the email is on for;
// each client remembers what it was sent (public.finish_client_digests).
//
// Before an email is built, each match is checked again against the current export (web/src/server/stale-guard.ts):
// a record that is gone, has a dead link, has closed or comes from stale data is left out, and the counts are logged.
// If the export looks partly written (stale-guard.ts exportProblem), the run is skipped before an account is taken.
//
// The same function sends the free accounts' monthly note (POST ?job=monthly, on its own pg_cron schedule, which is not in a
// migration: docs/monthly-note-schedule.md). Each call takes one account that turned it on (public.take_monthly). A note says
// how many new Strong matches passed the guard, goes once a calendar month, and never before MONTHLY_FIRST_SEND
// (web/src/server/monthly.ts). A run before that day, or on an account just turned on, only remembers what matches now.
// POST ?off=<token>&kind=monthly turns the note off.
//
// A Pro account's weekly email also lists what changed on its saved shortlist (web/src/server/changes.ts), checked against the
// current export by the same guard. Counts go to the log, as for every email.
//
// Every email, in both jobs, goes through web/src/server/mailer.ts. EMAIL_DRY_RUN=1 builds everything and calls no Resend,
// and skips the finish_* saves. It is NOT read-only: take_digest and take_monthly still mark the account taken, which uses up
// its week or month. Rehearse only before MONTHLY_FIRST_SEND, never on live accounts after it.
//
// Secrets: RESEND_API_KEY (sending). Built into one file by `npm run build:digest` in web/.
import { combinedEmail, digestEmail, type DigestAccount } from "../../../web/src/server/digest";
import { shortlistChanges, type Change } from "../../../web/src/server/changes";
import { sendMail } from "../../../web/src/server/mailer";
import { monthKey, monthlyEmail, monthlyOpen } from "../../../web/src/server/monthly";
import { addCounts, emptyCounts, emptyProblem, exportProblem, freshChecked, logCounts, lookupForKeys, PartialExport, type Meta } from "../../../web/src/server/stale-guard";
import { exportFiles } from "../_shared/export-files";
import type { Entry } from "../../../web/src/entries";
import { parseProfile } from "../../../web/src/profile";
import type { RankSources } from "../../../web/src/rank";
import { decodeF16 } from "../../../web/src/vectors";

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (req: Request) => Response | Promise<Response>): void;
};

const BASE = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/$/, "");
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const RESEND = Deno.env.get("RESEND_API_KEY") ?? "";
const FROM = Deno.env.get("DIGEST_FROM") ?? "Grant Matcher <noreply@solutionsbyrich.com>";
const SITE = Deno.env.get("SITE_URL") ?? "https://rendellrich.github.io/grant-matcher/";
const BUCKET = "data";
const DRY = () => Deno.env.get("EMAIL_DRY_RUN") === "1";
const service = { Authorization: `Bearer ${SERVICE}`, apikey: SERVICE };

async function rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch(`${BASE}/rest/v1/rpc/${name}`, {
    method: "POST", headers: { ...service, "Content-Type": "application/json" }, body: JSON.stringify(args),
  });
  if (!res.ok) throw new Error(`${name} ${res.status}`);
  return (await res.json()) as T;
}

// ---------- data, the same files the search function reads ----------
async function names(): Promise<Set<string>> {
  const res = await fetch(`${BASE}/storage/v1/object/list/${BUCKET}`, {
    method: "POST", headers: { ...service, "Content-Type": "application/json" },
    body: JSON.stringify({ prefix: "", limit: 1000, offset: 0 }),
  });
  if (!res.ok) throw new Error(`list ${res.status}`);
  return new Set(((await res.json()) as { name: string }[]).map((r) => r.name));
}

async function download(name: string): Promise<Uint8Array<ArrayBuffer>> {
  const res = await fetch(`${BASE}/storage/v1/object/authenticated/${BUCKET}/${name}`, { headers: service });
  if (!res.ok) throw new Error(`${name} ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

async function parseJson<T>(bytes: Uint8Array<ArrayBuffer>): Promise<T> {
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
    return JSON.parse(await new Response(stream).text()) as T;
  }
  return JSON.parse(new TextDecoder().decode(bytes)) as T;
}

async function source<T>(have: Set<string>, name: string, meta: Meta) {
  if (!have.has(`${name}.f16`)) return null;
  const file = have.has(`${name}.slim.json.gz`) ? `${name}.slim.json.gz` : `${name}.json.gz`;
  const [payload, raw] = await Promise.all([
    parseJson<{ records: T[]; vec_ids: string[]; dim: number }>(await download(file)),
    download(`${name}.f16`),
  ]);
  // A file the export names that holds no records (or fewer than meta says) would make every match in it look gone, and
  // finish_digest would forget what was sent: stop before anything is sent or remembered.
  const bad = emptyProblem(name, payload.records.length, meta);
  if (bad) throw new PartialExport(bad);
  // The vectors are float16 rows, one per id (export_web.emit): a short file is a half-uploaded one.
  const want = payload.vec_ids.length * payload.dim * 2;
  if (raw.byteLength !== want) throw new PartialExport(`${name}.f16 has ${raw.byteLength} bytes, expected ${want}`);
  const buf = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer;
  return { records: payload.records, vecs: decodeF16(buf, payload.vec_ids, payload.dim) };
}

async function sourcesFor(state: string): Promise<RankSources> {
  const have = await names();
  const meta = await parseJson<Meta>(await download("meta.json"));
  const fdn = (meta.states ?? []).includes(state) ? `foundations-${state}` : null;
  const fl = state === "FL" ? "florida" : meta.programs?.[state]?.file ?? null;
  const counties = have.has(`counties-${state}.json`) ? await parseJson<Record<string, string[]>>(await download(`counties-${state}.json`)) : {};
  const [fed, fdnSrc, flSrc] = await Promise.all([
    source<never>(have, "federal", meta), fdn ? source<never>(have, fdn, meta) : null, fl ? source<never>(have, fl, meta) : null,
  ]);
  return { fed, fdn: fdnSrc, fl: flSrc, flState: state, counties };
}

/** Why the export looks partly written (stale-guard.ts exportProblem), or null. Before an account is taken it sees the file
 *  list and meta.json: every file meta lists is there with its vectors (and slim copy), and federal has records by meta's own
 *  count, so nothing big is downloaded. It can't see a state file that loads short (programs, foundations): the state is the
 *  account's, so that is found after the account is taken, and the run then stops with nothing sent or remembered (see source),
 *  which uses up that account's week as any failure does. */
async function exportSkip(): Promise<string | null> {
  try {
    const have = await names();
    return have.has("meta.json") ? exportProblem(have, await parseJson<Meta>(await download("meta.json"))) : "meta.json missing";
  } catch {
    return "export unreadable";
  }
}

const send = (to: string, mail: { subject: string; html: string; text: string }, unsubscribe: string) =>
  sendMail({ key: RESEND, from: FROM, to, mail, unsubscribe, dry: DRY() });

/** A run that stopped: skipped when the export turned out partly written, failed otherwise. Nothing was sent or remembered. */
function stopped(e: unknown, id: string, counts: ReturnType<typeof emptyCounts>, fn = "weekly-email"): Response {
  if (e instanceof PartialExport) {
    logCounts(fn, counts, { skipped: e.message });
    return new Response(`skipped: ${e.message}`, { status: 503 });
  }
  logCounts(fn, counts, { error: "failed" });
  console.error(`${fn} failed:`, id, e instanceof Error ? e.message : String(e));
  return new Response("failed", { status: 500 });
}

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const say = (text: string, status = 200) => new Response(text, { status, headers: { ...CORS, "Content-Type": "text/plain; charset=utf-8" } });

/** What public.take_monthly() returns: a free account that turned the note on, with the profile saved for it. `last_month` is
 *  the month ("2027-01") it was last handled in, before this call. */
interface MonthlyAccount { id: string; email: string; profile: unknown; vector: number[] | null; seen: string[] | null; last_month: string | null; token: string }

/** The monthly note, one account a call. */
async function runMonthly(): Promise<Response> {
  const now = new Date();
  const open = monthlyOpen(now);
  const skip = await exportSkip();
  if (skip) {
    logCounts("monthly-note", emptyCounts(), { skipped: skip });
    return new Response(`skipped: ${skip}`, { status: 503 });
  }
  const acct = await rpc<MonthlyAccount | null>("take_monthly", { p_can_send: open });
  if (!acct) return new Response("none due", { status: 200 });
  let counts = emptyCounts();
  try {
    const form = parseProfile(JSON.stringify(acct.profile));
    const { fresh, all, counts: g } = freshChecked(form, await sourcesFor(form.state), acct.vector, acct.seen, now);
    counts = addCounts(counts, g);
    // N is what is left after the guard. Three things hold a note back: it is not the first-send day yet, the account was just
    // turned on (nothing to compare with), or this month's note already went (the database says so too).
    const note = open && acct.seen !== null && acct.last_month !== monthKey(now) && fresh.length > 0;
    if (note) {
      await send(acct.email, monthlyEmail(fresh.length, SITE, `${SITE}?monthly-off=${acct.token}`), `${BASE}/functions/v1/weekly-email?off=${acct.token}&kind=monthly`);
    }
    if (!DRY()) await rpc("finish_monthly", { p_id: acct.id, p_seen: all, p_sent: note });
    logCounts("monthly-note", counts);
    return new Response(acct.seen === null ? "seeded" : note ? `sent ${fresh.length}` : "nothing to send", { status: 200 });
  } catch (e) {
    return stopped(e, acct.id, counts, "monthly-note");
  }
}

export async function handle(req: Request): Promise<Response> {
  const params = new URL(req.url).searchParams;
  const off = params.get("off");
  if (off !== null) {
    // Unsubscribe: the page's confirm button and mail apps' one-click (RFC 8058) both POST here. A plain visit changes
    // nothing, so a mail scanner opening links can't turn anyone's email off. Asking twice is not an error.
    if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
    const monthly = params.get("kind") === "monthly";
    if (req.method !== "POST") return say(`To turn off the ${monthly ? "monthly note" : "weekly email"}, use the link in the email and press the button.`, 405);
    if (!/^[0-9a-f-]{36}$/i.test(off)) return say("That link isn't right.", 400);
    return say((await rpc<boolean>(monthly ? "monthly_off" : "digest_off", { p_token: off })) ? "off" : "already off");
  }
  if (req.method !== "POST") return new Response("POST only", { status: 405 });
  const token = req.headers.get("x-job-token") ?? "";
  if (!token || !(await rpc<boolean>("check_job_token", { p_name: "weekly-email", p_token: token }))) {
    return new Response("not allowed", { status: 401 });
  }
  if (!RESEND && !DRY()) return new Response("not set up", { status: 503 });
  if (params.get("job") === "monthly") return runMonthly();
  // A partly written export is not scored against, and take_digest uses up the account's week, so this comes first.
  const skip = await exportSkip();
  if (skip) {
    logCounts("weekly-email", emptyCounts(), { skipped: skip });
    return new Response(`skipped: ${skip}`, { status: 503 });
  }
  const acct = await rpc<DigestAccount | null>("take_digest");
  if (!acct) return new Response("none due", { status: 200 });
  const oneClick = `${BASE}/functions/v1/weekly-email?off=${acct.token}`;
  const turnOff = `${SITE}?weekly-off=${acct.token}`;
  const now = new Date();
  let counts = emptyCounts();
  if (Array.isArray(acct.clients)) {
    // Consultant: score each client's saved profile; a client just turned on only remembers what matches now.
    try {
      const sources = new Map<string, Promise<RankSources>>();
      const seen: Record<string, string[]> = {};
      const sections: { client: string; fresh: Entry[]; form: ReturnType<typeof parseProfile> }[] = [];
      for (const c of acct.clients) {
        const form = parseProfile(JSON.stringify(c.profile));
        if (!sources.has(form.state)) sources.set(form.state, sourcesFor(form.state));
        const { fresh, all, counts: g } = freshChecked(form, await sources.get(form.state)!, c.vector, c.seen, now);
        counts = addCounts(counts, g);
        seen[c.id] = all;
        if (c.seen !== null && fresh.length) sections.push({ client: c.label, fresh, form });
      }
      if (sections.length && acct.mode === "combined") await send(acct.email, combinedEmail(sections, SITE, turnOff), oneClick);
      else for (const s of sections) await send(acct.email, digestEmail(s.form, s.fresh, SITE, turnOff, s.client), oneClick);
      if (!DRY()) await rpc("finish_client_digests", { p_id: acct.id, p_seen: seen });
      logCounts("weekly-email", counts);
      return new Response(`clients ${acct.clients.length}, sent ${sections.length ? (acct.mode === "combined" ? 1 : sections.length) : 0}`, { status: 200 });
    } catch (e) {
      return stopped(e, acct.id, counts);
    }
  }
  try {
    const form = parseProfile(JSON.stringify(acct.profile));
    const src = await sourcesFor(form.state);
    const { fresh, all, counts: g } = freshChecked(form, src, acct.vector, acct.seen, now);
    counts = addCounts(counts, g);
    // "Changed on your shortlist": the saved shortlist against the current export. If the export can't be checked, the section
    // is left out and what was already told stays as it was; the weekly email itself goes on.
    let changes: Change[] = [], told: string[] | null = null;
    if (Array.isArray(acct.shortlist)) {
      try {
        const checked = await lookupForKeys(exportFiles(BASE, SERVICE), acct.shortlist.map((x) => x.key), now);
        if ("lookup" in checked) {
          const r = shortlistChanges(acct.shortlist, checked.lookup, now, acct.changed ?? null);
          changes = r.changes; told = r.all; counts = addCounts(counts, r.counts);
        }
      } catch (e) {
        console.error("weekly-email: shortlist not checked:", acct.id, e instanceof Error ? e.message : String(e));
      }
    }
    if (acct.seen !== null && (fresh.length || changes.length)) {
      await send(acct.email, digestEmail(form, fresh, SITE, turnOff, undefined, changes), oneClick);
    }
    if (!DRY()) await rpc("finish_digest", { p_id: acct.id, p_seen: all, p_changed: told });
    logCounts("weekly-email", counts);
    return new Response(acct.seen === null ? "seeded" : `sent ${fresh.length}${changes.length ? `, changed ${changes.length}` : ""}`, { status: 200 });
  } catch (e) {
    return stopped(e, acct.id, counts);
  }
}

if (typeof Deno !== "undefined" && typeof Deno.serve === "function") Deno.serve(handle);
