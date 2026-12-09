// Opt-in email (M3). The three email jobs end to end with every request faked: nothing here reaches Resend or any network
// ("Resend" is a recorder), and no function is called on a live address. Also the pieces around them: the first-send day,
// the free cap, the earliest required step, one-click unsubscribe, and what the migration says (it is read, never run).
import { readdirSync, readFileSync } from "node:fs";
import { beforeAll, beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { FREE_REMINDER_CAP, MONTHLY_FIRST_WORDS } from "../src/plancopy";
import { BLANK } from "../src/profile";
import { dayWords, resendBody } from "../src/server/mailer";
import { MONTHLY_FIRST_SEND, monthKey, monthlyEmail, monthlyOpen } from "../src/server/monthly";
import { capReminders, reminderItems, type Item } from "../src/shortlist";
import { stepsIn } from "../src/steps";
import type { Entry } from "../src/entries";

const BASE = "https://example.supabase.test";
const TOKEN = "7f1b8a2e-0000-4000-8000-000000000001";
type Handler = (req: Request) => Promise<Response>;
type Rec = Record<string, unknown>;
type Sent = { subject: string; html: string; text: string; to: string[]; headers: Record<string, string> };
let reminders: Handler, weekly: Handler;
let mail: Sent[], resendCalls: number, rpcs: { name: string; args: Rec }[];
let answers: Record<string, unknown>; // what each rpc answers; anything else answers true
let files: Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const env: Record<string, string | undefined> = { SUPABASE_URL: BASE, SUPABASE_SERVICE_ROLE_KEY: "service", RESEND_API_KEY: "re_fake", SITE_URL: "https://site.example/" };

const json = (v: unknown) => Promise.resolve(new Response(JSON.stringify(v), { status: 200 }));

// PostgREST answers a function that returns void with an empty body, and the jobs read every reply as JSON. So the fake answers
// the way the database will: each rpc's return type is read from the latest migration that defines it, and a void function
// answers nothing (20261119234000_finish_digest_returns_boolean.sql was this bug). An rpc with an entry in `answers` answers that.
const MIGRATIONS = new URL("../../supabase/migrations/", import.meta.url);
function returnTypes(): Map<string, string> {
  const out = new Map<string, string>();
  for (const f of readdirSync(MIGRATIONS).filter((x) => x.endsWith(".sql")).sort()) {
    for (const m of readFileSync(new URL(f, MIGRATIONS), "utf8").matchAll(/create (?:or replace )?function public\.(\w+)\([^)]*\)\s*returns (\w+)/g)) out.set(m[1], m[2]);
  }
  return out;
}
const RETURNS = returnTypes();
const EMPTY = () => Promise.resolve(new Response("", { status: 200 }));

function fake(url: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const u = new URL(String(url));
  if (u.hostname === "api.resend.com") { resendCalls++; mail.push(JSON.parse(String(init?.body))); return json({ id: "x" }); }
  if (u.hostname !== "example.supabase.test") throw new Error(`unexpected request to ${u.hostname}`);
  const rpc = /^\/rest\/v1\/rpc\/(.+)$/.exec(u.pathname)?.[1];
  if (rpc) {
    rpcs.push({ name: rpc, args: JSON.parse(String(init?.body ?? "{}")) });
    if (rpc in answers) return json(answers[rpc]);
    return RETURNS.get(rpc) === "void" ? EMPTY() : json(true);
  }
  if (u.pathname === "/storage/v1/object/list/data") return json(Object.keys(files).map((name) => ({ name })));
  const name = /^\/storage\/v1\/object\/authenticated\/data\/(.+)$/.exec(u.pathname)?.[1];
  if (name && files[name] !== undefined) return Promise.resolve(new Response(files[name] instanceof Uint8Array ? files[name] as Uint8Array<ArrayBuffer> : JSON.stringify(files[name]), { status: 200 }));
  return Promise.resolve(new Response("{}", { status: 404 }));
}

beforeAll(async () => {
  (globalThis as Record<string, unknown>).Deno = { env: { get: (k: string) => env[k] } };
  vi.stubGlobal("fetch", fake);
  reminders = (await import("../../supabase/functions/deadline-reminders/index")).handle;
  weekly = (await import("../../supabase/functions/weekly-email/index")).handle;
});
beforeEach(() => {
  mail = []; rpcs = []; resendCalls = 0; answers = {}; delete env.EMAIL_DRY_RUN;
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => { vi.useRealTimers(); });

/** The date the job sees as now. Only Date is faked, so the request plumbing still runs. */
const at = (iso: string) => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(iso)); };
const soon = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const fed = (id: string, over: Rec = {}) => ({
  id, number: `N-${id}`, title: `Literacy tutoring grant ${id}`, agency_code: "ED", agency: "Dept of Education", status: "posted",
  close_date: soon(60), award_ceiling: 50000, award_floor: 10000, cost_sharing: false, applicant_types: ["nonprofit"],
  categories: ["ED"], category_labels: ["Education"], description: "Literacy tutoring after school for children, reading literacy tutoring.",
  eligibility_text: "", url: `https://example.gov/${id}`, _checked: new Date().toISOString(), ...over,
});
/** A whole export as export_web.py writes it, with federal records only. */
function exportOf(federal: Rec[]): Record<string, any> { // eslint-disable-line @typescript-eslint/no-explicit-any
  return {
    "federal.json.gz": { records: federal, vec_ids: [], dim: 1 }, "federal.f16": new Uint8Array(0),
    "foundation-states.json": { "999999999": [] },
    "meta.json": { federal: "2026-12-01", states: [], programs: {}, files: { "federal.json.gz": { records: federal.length } } },
  };
}
const post = (h: Handler, path: string, headers: Record<string, string> = { "x-job-token": "tok" }) =>
  h(new Request(`${BASE}/functions/v1/${path}`, { method: "POST", headers }));
const logged = (fn: string) => (console.log as unknown as { mock: { calls: string[][] } }).mock.calls.map((c) => c[0]).filter((l) => l.startsWith(`stale-guard ${fn} `));
const lastLine = (fn: string) => JSON.parse(logged(fn).at(-1)!.split(" ").slice(2).join(" "));
const names = () => rpcs.map((r) => r.name);
const profile = { ...BLANK, mission: "Literacy tutoring after school", keywords: "literacy, tutoring", categories: [], funder_types: ["federal"], state: "FL" };
/** Every send carries the plain-text part and the one-click headers, pointing at the job's own POST address. */
const oneClick = (m: Sent, address: string) => {
  expect(m.text.length).toBeGreaterThan(40);
  expect(m.headers).toEqual({ "List-Unsubscribe": `<${address}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" });
};

// ---------- the monthly note ----------
describe("the monthly note", () => {
  const monthly = (over: Rec = {}) => ({ id: "acct", email: "reader@invalid", profile, vector: null, seen: [], token: TOKEN, last_month: null, ...over });
  const run = () => post(weekly, "weekly-email?job=monthly");
  const MONTHLY_ADDR = `${BASE}/functions/v1/weekly-email?off=${TOKEN}&kind=monthly`;

  it("is not sent before the first-send day, and the job says so to the database", async () => {
    at("2026-12-20T15:00:00Z");
    files = exportOf([fed("1")]);
    answers.take_monthly = monthly(); // even an account the database wrongly hands over
    expect(await (await run()).text()).toBe("nothing to send");
    expect(resendCalls).toBe(0);
    expect(rpcs.find((r) => r.name === "take_monthly")?.args).toEqual({ p_can_send: false });
    expect(rpcs.find((r) => r.name === "finish_monthly")?.args).toMatchObject({ p_sent: false });
  });
  it("starts January 2, 2027 Eastern, and that day is in words for the page", () => {
    expect(MONTHLY_FIRST_SEND).toBe("2027-01-02");
    expect(dayWords(MONTHLY_FIRST_SEND)).toBe(MONTHLY_FIRST_WORDS);
    expect(monthlyOpen(new Date("2027-01-02T04:59:00Z"))).toBe(false); // still the evening of January 1 in New York
    expect(monthlyOpen(new Date("2027-01-02T05:00:00Z"))).toBe(true);
    expect(monthKey(new Date("2027-02-01T03:00:00Z"))).toBe("2027-01");
  });
  it("counts only the matches that pass the guard, sends that count and nothing else, with the one-click headers", async () => {
    at("2027-01-05T15:00:00Z");
    files = exportOf([fed("1"), fed("2", { _link: "dead" }), fed("3", { _checked: new Date(Date.now() - 2 * 864e5).toISOString(), _old_after: 1 })]);
    answers.take_monthly = monthly();
    expect(await (await run()).text()).toBe("sent 1");
    expect(mail).toHaveLength(1);
    expect(mail[0].subject).toBe("You have 1 new Strong match"); // 3 matched; a dead link and stale data were dropped first
    expect(mail[0].to).toEqual(["reader@invalid"]);
    oneClick(mail[0], MONTHLY_ADDR);
    expect(mail[0].html + mail[0].text).not.toMatch(/Literacy|grant [123]|example\.gov/); // counts only: no title, no grant link
    expect(rpcs.find((r) => r.name === "take_monthly")?.args).toEqual({ p_can_send: true });
    expect(rpcs.find((r) => r.name === "finish_monthly")?.args).toEqual({ p_id: "acct", p_seen: ["fed:1"], p_sent: true });
    expect(lastLine("monthly-note")).toMatchObject({ checked: 3, kept: 1, dropped: { dead: 1, old: 1 } });
  });
  it("is sent once a month: an account already handled this month gets nothing", async () => {
    at("2027-01-20T15:00:00Z");
    files = exportOf([fed("1")]);
    answers.take_monthly = monthly({ last_month: "2027-01" });
    expect(await (await run()).text()).toBe("nothing to send");
    expect(resendCalls).toBe(0);
    answers.take_monthly = monthly({ last_month: "2026-12" }); // last month's note: this month's goes
    expect(await (await run()).text()).toBe("sent 1");
  });
  it("only remembers what matches on an account just turned on, even after the first-send day", async () => {
    at("2027-01-05T15:00:00Z");
    files = exportOf([fed("1"), fed("2")]);
    answers.take_monthly = monthly({ seen: null });
    expect(await (await run()).text()).toBe("seeded");
    expect(resendCalls).toBe(0);
    expect((rpcs.find((r) => r.name === "finish_monthly")?.args.p_seen as string[]).sort()).toEqual(["fed:1", "fed:2"]);
  });
  it("sends nothing when no new Strong match passes the guard, and asks nothing of the database to send", async () => {
    at("2027-01-05T15:00:00Z");
    files = exportOf([fed("2", { _link: "dead" })]);
    answers.take_monthly = monthly();
    expect(await (await run()).text()).toBe("nothing to send");
    expect(resendCalls).toBe(0);
    expect(lastLine("monthly-note")).toMatchObject({ checked: 1, kept: 0, dropped: { dead: 1 } });
  });
  it("skips the run on a partly written export before it takes an account, and logs the counts", async () => {
    at("2027-01-05T15:00:00Z");
    files = exportOf([fed("1")]);
    delete files["federal.f16"];
    const res = await run();
    expect([res.status, await res.text()]).toEqual([503, "skipped: federal.f16 missing"]);
    expect(names()).not.toContain("take_monthly");
    expect(lastLine("monthly-note")).toMatchObject({ skipped: "federal.f16 missing", checked: 0 });
  });
  it("a dry run builds and logs everything and sends nothing, but still takes the account (it is not read-only)", async () => {
    at("2027-01-05T15:00:00Z");
    env.EMAIL_DRY_RUN = "1";
    files = exportOf([fed("1")]);
    answers.take_monthly = monthly();
    expect(await (await run()).text()).toBe("sent 1"); // what it would send
    expect(resendCalls).toBe(0);
    expect(names()).not.toContain("finish_monthly");
    expect(names()).toContain("take_monthly"); // this marks the account taken for the month, so a dry run on a live account costs it its note
    expect(logged("monthly-note")).toHaveLength(1);
  });
  it("makes the email from the count alone", () => {
    const m = monthlyEmail(12, "https://site.example/", "https://site.example/?monthly-off=t");
    expect(m.subject).toBe("You have 12 new Strong matches");
    expect(m.text).toContain("See your matches: https://site.example/");
  });
});

// ---------- one-click unsubscribe ----------
describe("one-click unsubscribe (RFC 8058)", () => {
  const cases: [string, Handler, string, string][] = [
    ["weekly email", weekly as Handler, "weekly-email?off=", "digest_off"],
    ["monthly note", weekly as Handler, "weekly-email?kind=monthly&off=", "monthly_off"],
    ["deadline reminders", reminders as Handler, "deadline-reminders?off=", "reminders_off"],
  ];
  for (const [name, , path, rpc] of cases) {
    it(`turns the ${name} off with one POST, and a second POST changes nothing and is not an error`, async () => {
      const h = name === "deadline reminders" ? reminders : weekly;
      answers[rpc] = true;
      const first = await h(new Request(`${BASE}/functions/v1/${path}${TOKEN}`, { method: "POST", body: "List-Unsubscribe=One-Click", headers: { "content-type": "application/x-www-form-urlencoded" } }));
      expect([first.status, await first.text()]).toEqual([200, "off"]);
      answers[rpc] = false; // the database finds it already off
      const second = await h(new Request(`${BASE}/functions/v1/${path}${TOKEN}`, { method: "POST" }));
      expect([second.status, await second.text()]).toEqual([200, "already off"]);
      expect(names().filter((n) => n === rpc)).toHaveLength(2);
      expect(rpcs.every((r) => r.args.p_token === TOKEN)).toBe(true);
    });
    it(`does not turn the ${name} off on a plain visit (a mail scanner opening links), and refuses a bad token`, async () => {
      const h = name === "deadline reminders" ? reminders : weekly;
      const get = await h(new Request(`${BASE}/functions/v1/${path}${TOKEN}`));
      expect(get.status).toBe(405);
      const bad = await h(new Request(`${BASE}/functions/v1/${path}not-a-token`, { method: "POST" }));
      expect(bad.status).toBe(400);
      expect(names()).toEqual([]);
    });
  }
});

// ---------- the Pro weekly email: "Changed on your shortlist" ----------
describe("the weekly email's Changed on your shortlist", () => {
  const WEEKLY_ADDR = `${BASE}/functions/v1/weekly-email?off=${TOKEN}`;
  const list = [
    { key: "fed:1", title: "Saved grant that moved", url: "https://example.gov/1", saved_close: soon(40) },
    { key: "fed:7", title: "Saved grant that left the list", url: "https://example.gov/7", saved_close: soon(40) },
    { key: "fed:8", title: "Saved grant with a dead link", url: "https://example.gov/8", saved_close: soon(40) },
    { key: "fed:9", title: "Saved grant whose data is old", url: "https://example.gov/9", saved_close: soon(40) },
  ];
  const exp = () => exportOf([fed("1", { close_date: soon(30) }), fed("8", { _link: "dead" }), fed("9", { _checked: "2020-01-01", close_date: soon(30) })]);
  const acct = (over: Rec = {}) => ({ id: "acct", email: "reader@invalid", profile, vector: null, seen: ["fed:1"], token: TOKEN, shortlist: list, changed: [], ...over });
  const finished = () => rpcs.find((r) => r.name === "finish_digest")!.args;

  it("lists a moved date, a record that left, and a dead link, each under its own heading, and not out-of-date data", async () => {
    files = exp();
    answers.take_digest = acct();
    expect(await (await post(weekly, "weekly-email")).text()).toBe("sent 0, changed 3");
    expect(mail).toHaveLength(1);
    expect(mail[0].subject).toBe("3 changes on your shortlist this week");
    expect(mail[0].html).toMatch(/<h2[^>]*>Changed on your shortlist<\/h2>/);
    expect(mail[0].text).toContain("== Changed on your shortlist ==");
    expect(mail[0].text).toMatch(/Saved grant that moved\nDeadline moved from [A-Z][a-z]+ \d+, \d{4} to [A-Z][a-z]+ \d+, \d{4} \(Grants\.gov, checked [A-Z][a-z]+ \d+, \d{4}\)/);
    expect(mail[0].text).toContain("Saved grant that left the list\nNo longer listed by its source");
    expect(mail[0].text).toContain("Saved grant with a dead link\nIts link no longer works");
    expect(mail[0].text).not.toContain("data is old"); // stale data is not news
    oneClick(mail[0], WEEKLY_ADDR);
    expect(finished().p_changed).toEqual(expect.arrayContaining([expect.stringMatching(/^fed:1\|moved\|/), "fed:7|unlisted", "fed:8|dead"]));
    expect((finished().p_changed as string[])).toHaveLength(3);
    // the guard's counts include the shortlist
    expect(lastLine("weekly-email")).toMatchObject({ checked: 5, unchecked: 0, corrected: 1, dropped: { unlisted: 1, dead: 2, old: 1 } }); // 1 new match (dead) + 4 saved
  });
  it("says each change once: what an earlier email told is not told again", async () => {
    files = exp();
    answers.take_digest = acct();
    await post(weekly, "weekly-email");
    const told = finished().p_changed as string[];
    mail = []; rpcs = [];
    answers.take_digest = acct({ changed: told });
    expect(await (await post(weekly, "weekly-email")).text()).toBe("sent 0");
    expect(mail).toEqual([]); // nothing new: no email at all
    expect(finished().p_changed).toEqual(told);
  });
  it("sends the new matches with the changes together, matches first", async () => {
    files = exportOf([fed("1", { close_date: soon(30) }), fed("2")]);
    answers.take_digest = acct({ seen: [], shortlist: [list[0]] });
    expect(await (await post(weekly, "weekly-email")).text()).toBe("sent 2, changed 1");
    expect(mail[0].subject).toMatch(/^2 new strong grant matches this week and 1 change on your shortlist$/);
    expect(mail[0].html.indexOf("New strong matches")).toBeLessThan(mail[0].html.indexOf("Changed on your shortlist"));
  });
  it("makes no claim the first time it looks (nothing recorded yet) and on an account just turned on, but remembers", async () => {
    files = exp();
    answers.take_digest = acct({ changed: null });
    await post(weekly, "weekly-email");
    expect(mail).toEqual([]);
    expect((finished().p_changed as string[])).toHaveLength(3);
    rpcs = [];
    answers.take_digest = acct({ seen: null, changed: [] });
    expect(await (await post(weekly, "weekly-email")).text()).toBe("seeded");
    expect(mail).toEqual([]);
    expect((finished().p_changed as string[])).toHaveLength(3);
  });
  it("leaves the section out, and leaves what was told as it was, when the shortlist can't be checked against the export", async () => {
    files = exp();
    delete files["foundation-states.json"]; // exportProblem skips the whole run first: nothing at all happens
    answers.take_digest = acct();
    const res = await post(weekly, "weekly-email");
    expect(res.status).toBe(503);
    expect(names()).not.toContain("take_digest");
    expect(mail).toEqual([]);
  });
  it("a consultant's per-client emails carry no such section (it is the Pro weekly email's)", async () => {
    files = exportOf([fed("1")]);
    answers.take_digest = { id: "acct", email: "reader@invalid", token: TOKEN, mode: "each", clients: [{ id: "c1", label: "Client one", profile, vector: null, seen: [] }] };
    await post(weekly, "weekly-email");
    expect(mail).toHaveLength(1);
    expect(mail[0].html).not.toContain("Changed on your shortlist");
    oneClick(mail[0], WEEKLY_ADDR);
  });
  it("a dry run sends nothing and saves nothing, but still takes the account (it uses up its week)", async () => {
    env.EMAIL_DRY_RUN = "1";
    files = exp();
    answers.take_digest = acct();
    await post(weekly, "weekly-email");
    expect(resendCalls).toBe(0);
    expect(names()).not.toContain("finish_digest");
    expect(names()).toContain("take_digest");
  });
});

// ---------- deadline reminders for free accounts ----------
describe("deadline reminders", () => {
  const REMIND_ADDR = `${BASE}/functions/v1/deadline-reminders?off=${TOKEN}`;
  const item = (id: string, days: number, over: Rec = {}) => ({ key: `fed:${id}`, title: `Synthetic reminder ${id}`, url: `https://example.gov/${id}`, source: "fed", stage: "saved", due: soon(days), days, ...over });
  const account = (items: unknown[], over: Rec = {}) => [{ account_id: "a1", email: "reader@invalid", token: TOKEN, paid: false, items, ...over }];
  const marked = () => rpcs.filter((r) => r.name === "mark_reminders").flatMap((r) => r.args.p_keys as string[]);
  const exp = (ids: string[], over: Rec = {}) => exportOf(ids.map((id) => fed(id, { close_date: soon(Number(id)), ...over })));

  it("holds a free account to its cap of 3, the earliest dates first, even if the database handed over more", async () => {
    files = exp(["5", "6", "7", "8", "9"]);
    answers.due_reminders = account(["9", "7", "5", "8", "6"].map((id) => item(id, Number(id))));
    expect(FREE_REMINDER_CAP).toBe(3);
    await post(reminders, "deadline-reminders");
    expect(mail).toHaveLength(1);
    expect(mail[0].text).toContain("Synthetic reminder 5");
    expect(mail[0].text).toContain("Synthetic reminder 7");
    expect(mail[0].text).not.toMatch(/Synthetic reminder [89]/);
    expect(marked().sort()).toEqual(["|fed:5", "|fed:6", "|fed:7"]);
    oneClick(mail[0], REMIND_ADDR);
  });
  it("does not cap a paid account", async () => {
    files = exp(["5", "6", "7", "8", "9"]);
    answers.due_reminders = account(["9", "7", "5", "8", "6"].map((id) => item(id, Number(id))), { paid: true });
    await post(reminders, "deadline-reminders");
    expect(marked()).toHaveLength(5);
  });
  it("says the 14-day and the 3-day reminder on the earliest required step's date, and calls that date a step, not a moved deadline", async () => {
    files = exp(["40"]); // the listing's own close date is 40 days out; the letter of intent is due first
    answers.due_reminders = account([item("40", 14, { own: true, step: "Letter of intent" })]);
    await post(reminders, "deadline-reminders");
    expect(mail[0].text).toMatch(/Letter of intent: [A-Z][a-z]+ \d+, \d{4}, due in 14 days/);
    expect(mail[0].text + mail[0].html).not.toContain("Deadline moved");
    expect(lastLine("deadline-reminders")).toMatchObject({ corrected: 0, kept: 1 });
    mail = []; rpcs = [];
    answers.due_reminders = account([item("40", 3, { own: true, step: "Letter of intent" })]);
    await post(reminders, "deadline-reminders");
    expect(mail[0].text).toMatch(/due in 3 days/);
    // the same item without `own` is read as the source's date moving, which is what the flag prevents
    mail = []; rpcs = [];
    answers.due_reminders = account([item("40", 14, { own: false })]);
    await post(reminders, "deadline-reminders");
    expect(mail[0].text).toContain("Deadline moved from");
  });
  it("runs the stale-data guard first: a dead, removed or out-of-date grant is not mentioned", async () => {
    files = exportOf([fed("5", { close_date: soon(5) }), fed("6", { _link: "dead", close_date: soon(6) }), fed("7", { _checked: "2020-01-01", close_date: soon(7) })]);
    answers.due_reminders = account([item("5", 5), item("6", 6), item("7", 7), item("99", 8)]);
    await post(reminders, "deadline-reminders");
    expect(mail[0].text).toContain("Synthetic reminder 5");
    expect(mail[0].text).not.toMatch(/Synthetic reminder (6|7|99)/);
    expect(lastLine("deadline-reminders")).toMatchObject({ checked: 4, kept: 1, dropped: { unlisted: 1, dead: 1, old: 1 } });
  });
  it("sends nothing when a free account's grants all lack a usable date (none are due)", async () => {
    answers.due_reminders = [];
    files = exp(["5"]);
    expect(await (await post(reminders, "deadline-reminders")).text()).toBe("none due");
    expect(resendCalls).toBe(0);
  });
  it("a dry run sends nothing and marks nothing", async () => {
    env.EMAIL_DRY_RUN = "1";
    files = exp(["5"]);
    answers.due_reminders = account([item("5", 5)]);
    expect(await (await post(reminders, "deadline-reminders")).text()).toBe("dry run, would send 1");
    expect(resendCalls).toBe(0);
    expect(names()).not.toContain("mark_reminders");
  });
});

// ---------- the headers, on the one place that builds the request ----------
describe("every send", () => {
  it("builds the plain-text part and both one-click headers, from the job's own POST address", () => {
    const body = resendBody("Grant Matcher <noreply@example.org>", "a@example.org", { subject: "s", html: "<p>h</p>", text: "t" }, "https://fn.example/x?off=1");
    expect(body.text).toBe("t");
    expect(body.headers).toEqual({ "List-Unsubscribe": "<https://fn.example/x?off=1>", "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" });
    expect(body.to).toEqual(["a@example.org"]);
  });
});

// ---------- the earliest required step, and the free cap, on the page ----------
describe("the earliest required step", () => {
  const entry = (key: string, how: string, over: Partial<Item> = {}): Item => ({
    key, source: "fl", title: `Synthetic ${key}`, url: "https://example.org/x", catalog: "", facts: [], side: "", score: 80, tier: "Strong", fits: [], cautions: [],
    also: [], status: [], stage: "saved", stageAt: "", rows: [{ label: "How to apply", text: how }], ...over,
  } as Entry & Item);
  const today = new Date(2026, 9, 1); // October 1, 2026
  const close = (y: number, m: number, d: number) => new Date(y, m - 1, d).getTime();

  it("reads a dated letter of intent, intent to apply or pre-application, and nothing undated", () => {
    expect(stepsIn("Letter of intent deadline: Friday, October 16, 2026. Read the request for proposals.")).toEqual([{ label: "Letter of intent", date: "2026-10-16" }]);
    expect(stepsIn("Letter of intent deadline: Dec. 3, 2026, for new or newly returning applicants.")).toEqual([{ label: "Letter of intent", date: "2026-12-03" }]);
    expect(stepsIn("Intent to apply deadline: November 2, 2026. Pre-application webinar on October 20, 2026.").map((s) => s.date)).toEqual(["2026-10-20", "2026-11-02"]);
    expect(stepsIn("A letter of intent is required. Register at SAM.gov first; it takes weeks.")).toEqual([]);
    expect(stepsIn("Applications open May 1, 2026 and close October 30, 2026.")).toEqual([]);
  });
  it("gives no step when the text says it is not required, optional, or not asked for", () => {
    for (const text of [
      "Letter of intent not required, due Oct 5, 2027",
      "Letter of intent is optional, due October 5, 2027.",
      "No letter of intent is needed. Intent to apply date: October 5, 2027 is not required.",
      "There is no letter of intent due October 5, 2027.",
      "A pre-application webinar on October 5, 2027 (optional).",
      "Letter of intent deadline: October 5, 2027, not required for returning applicants.",
      "Letter of intent is no longer required, due October 5, 2027.",
      "Optional pre-application due Oct 5, 2027",
      "optional pre-application, due October 5, 2027",
      "An optional letter of intent for new applicants is not required: January 4, 2027",
    ]) expect(stepsIn(text), text).toEqual([]);
    // Missouri's wording puts a few words between the step and the date
    expect(stepsIn("Intent to Apply deadline for new applicants: January 4, 2027")).toEqual([{ label: "Intent to apply", date: "2027-01-04" }]);
    // the real ones still work, including words that only look like a "no"
    expect(stepsIn("Letter of intent due Oct 5, 2027, no extensions.").map((s) => s.date)).toEqual(["2027-10-05"]);
    expect(stepsIn("Letter of intent is required, due October 5, 2027.").map((s) => s.date)).toEqual(["2027-10-05"]);
    expect(stepsIn("Notice of intent due Oct 5, 2027. A letter of intent is not required.").map((s) => s.label)).toEqual(["Intent to apply"]);
  });
  it("anchors a reminder on the earliest step when it comes before the deadline", () => {
    const x = entry("fl:ar-1", "Letter of intent deadline: Friday, October 16, 2026.", { sortClose: close(2026, 11, 30) });
    expect(reminderItems([x], new Map(), today)).toEqual([expect.objectContaining({ key: "fl:ar-1", due: "2026-10-16", step: "Letter of intent", own: true })]);
  });
  it("uses the deadline when there is no step, or the step has passed, and the person's own date over both", () => {
    const plain = entry("fl:ar-2", "Apply online.", { sortClose: close(2026, 11, 30) });
    expect(reminderItems([plain], new Map(), today)).toEqual([expect.objectContaining({ due: "2026-11-30", step: "", own: false })]);
    const passed = entry("fl:ar-3", "Letter of intent deadline: September 15, 2026.", { sortClose: close(2026, 11, 30) });
    expect(reminderItems([passed], new Map(), today)).toEqual([expect.objectContaining({ due: "2026-11-30", step: "" })]);
    const own = entry("fl:ar-4", "Letter of intent deadline: October 16, 2026.", { sortClose: close(2026, 11, 30), due: "2026-11-15" });
    expect(reminderItems([own], new Map(), today)).toEqual([expect.objectContaining({ due: "2026-11-15", step: "", own: true })]);
  });
  it("makes no reminder with no date: a federal grant that needs SAM.gov but states no date, or none at all", () => {
    expect(reminderItems([entry("fed:1", "Register at SAM.gov and get a UEI first.", { source: "fed" })], new Map(), today)).toEqual([]);
    expect(reminderItems([entry("fl:ar-5", "A letter of intent is required.")], new Map(), today)).toEqual([]);
  });
  it("never reads a step out of a foundation's IRS-filing text", () => {
    const fdn = entry("fdn:111111111", "Letter of intent deadline: October 16, 2026.", { source: "fdn", sortClose: close(2026, 11, 30) });
    expect(reminderItems([fdn], new Map(), today)).toEqual([expect.objectContaining({ due: "2026-11-30", step: "" })]);
  });
  it("makes a reminder on a step with no deadline at all", () => {
    expect(reminderItems([entry("fl:ar-6", "Letter of intent deadline: October 16, 2026.")], new Map(), today)).toEqual([expect.objectContaining({ due: "2026-10-16", step: "Letter of intent" })]);
  });
  it("holds a free account's reminders to the soonest FREE_REMINDER_CAP, and leaves a paid account's alone", () => {
    const items = [5, 1, 4, 2, 3].map((n) => entry(`fl:ar-${n}`, "Apply online.", { sortClose: close(2026, 11, n) }));
    const all = reminderItems(items, new Map(), today);
    expect(all.map((r) => r.due)).toEqual(["2026-11-01", "2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05"]);
    expect(capReminders(all, false).map((r) => r.due)).toEqual(["2026-11-01", "2026-11-02", "2026-11-03"]);
    expect(capReminders(all, true)).toHaveLength(5);
  });
});

// ---------- what the migration says (read, never run) ----------
describe("the migration", () => {
  const dir = new URL("../../supabase/migrations/", import.meta.url);
  const all = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  const sql = (f: string) => readFileSync(new URL(f, dir), "utf8");
  const m3 = "20261204120000_opt_in_email.sql";

  it("is new, after the migrations it builds on", () => {
    expect(all).toContain(m3);
    expect(m3 > "20261203120000").toBe(true);
  });
  it("turns every email off by default: weekly, reminders and the monthly note", () => {
    const text = all.map(sql).join("\n");
    for (const col of ["digest_on", "remind_on", "monthly_on"]) {
      expect(text, col).toMatch(new RegExp(`add column (?:if not exists )?${col} boolean not null default false`));
    }
  });
  it("holds the free cap at the number the page uses, in both the save and the send", () => {
    const text = sql(m3);
    expect(text).toMatch(/free_reminder_cap\(\)\s*\n?returns int language sql immutable[^;]*select (\d+)/);
    expect(Number(/free_reminder_cap\(\)\s*\n?returns int language sql immutable[^;]*select (\d+)/.exec(text)![1])).toBe(FREE_REMINDER_CAP);
    const setIt = text.slice(text.indexOf("function public.set_reminders"), text.indexOf("function public.due_reminders"));
    const sendIt = text.slice(text.indexOf("function public.due_reminders"), text.indexOf("function public.take_digest"));
    expect(setIt).toContain("private.free_reminder_cap()");
    expect(sendIt).toContain("n <= private.free_reminder_cap()");
    expect(sendIt).toMatch(/between 4 and 14/); // the 14-day reminder
    expect(sendIt).toMatch(/between 0 and 3/); // the 3-day reminder
  });
  it("schedules nothing: no cron job, no HTTP call, no secret; the schedule is applied by hand and the doc says so", () => {
    const text = sql(m3);
    expect(text).not.toMatch(/cron\.schedule|net\.http_post|create extension|job_tokens/i);
    expect(readFileSync(new URL("../../docs/monthly-note-schedule.md", import.meta.url), "utf8")).toMatch(/Applied on December 9, 2026[\s\S]*not in a migration on purpose[\s\S]*cron\.schedule\('monthly-note'/);
  });
  it("sends the monthly note to accounts that are not paid, once a calendar month, and only after the first-send day", () => {
    const text = sql(m3);
    const take = text.slice(text.indexOf("function public.take_monthly"), text.indexOf("function public.finish_monthly"));
    expect(take).toContain("not private.paid");
    expect(take).toContain("p_can_send and a.monthly_month is distinct from cur");
    expect(take).toContain("monthly_month = case when a.monthly_seen is not null then cur");
    expect(take).toContain("monthly_on");
  });
  it("declares nothing the jobs call as void (a void reply is empty and the jobs would fail reading it)", () => {
    for (const fn of ["finish_digest", "finish_monthly", "finish_client_digests", "mark_reminders", "take_digest", "take_monthly", "due_reminders", "digest_off", "monthly_off", "reminders_off", "check_job_token"]) {
      expect(RETURNS.get(fn), fn).toBeDefined();
      expect(RETURNS.get(fn), fn).not.toBe("void");
    }
  });
  it("saves what the jobs remember even though the database answers a void function with nothing", async () => {
    // The harness answers like PostgREST for any rpc not given an answer. These three saves are the ones that, as void, broke.
    at("2027-01-05T15:00:00Z");
    files = exportOf([fed("1")]);
    answers.take_monthly = { id: "acct", email: "reader@invalid", profile, vector: null, seen: [], token: TOKEN, last_month: null };
    expect(await (await post(weekly, "weekly-email?job=monthly")).text()).toBe("sent 1");
    expect(names()).toContain("finish_monthly");
    rpcs = []; mail = [];
    answers.take_digest = { id: "acct", email: "reader@invalid", profile, vector: null, seen: [], token: TOKEN };
    expect(await (await post(weekly, "weekly-email")).text()).toBe("sent 1");
    expect(names()).toContain("finish_digest");
    rpcs = []; mail = [];
    delete answers.take_digest;
    answers.take_digest = { id: "acct", email: "reader@invalid", token: TOKEN, mode: "each", clients: [{ id: "c1", label: "Client one", profile, vector: null, seen: [] }] };
    expect(await (await post(weekly, "weekly-email")).text()).toBe("clients 1, sent 1");
    expect(names()).toContain("finish_client_digests");
  });
  it("can be run again: columns and indexes are if-not-exists, constraints and triggers are dropped first, a changed function is dropped first", () => {
    const text = sql(m3);
    expect(text.match(/\badd column (?!if not exists)/g)).toBeNull();
    expect(text.match(/\bcreate (?:unique )?index (?!if not exists)/g)).toBeNull();
    for (const c of text.matchAll(/add constraint (\w+)/g)) expect(text, c[1]).toContain(`drop constraint if exists ${c[1]};`);
    for (const t of text.matchAll(/create trigger (\w+) /g)) expect(text, t[1]).toContain(`drop trigger if exists ${t[1]} on public.accounts;`);
    expect(text.match(/\bdrop function (?!if exists)/g)).toBeNull();
    expect(text.match(/\bdrop (?:trigger|constraint) (?!if exists)/g)).toBeNull();
    for (const fn of ["finish_digest", "finish_monthly", "finish_client_digests"]) expect(text, fn).toMatch(new RegExp(`drop function if exists public\\.${fn}\\(`));
  });
  it("gives the monthly note its own turn-off token, so another email's link does not turn it off", () => {
    const text = sql(m3);
    expect(text).toMatch(/monthly_off[\s\S]*?where monthly_token = p_token and monthly_on/);
    expect(text).toContain("'token', t.monthly_token");
    expect(text).toContain("create unique index if not exists accounts_monthly_token_idx");
  });
  it("lets only the service role take, finish or turn off by token, and only the owner turn the note on", () => {
    const text = sql(m3);
    for (const fn of ["take_monthly(boolean)", "finish_monthly(uuid, text[], boolean)", "monthly_off(uuid)", "finish_digest(uuid, text[], text[])"]) {
      expect(text, fn).toContain(`revoke execute on function public.${fn} from public, anon, authenticated;`);
      expect(text, fn).toContain(`grant execute on function public.${fn} to service_role;`);
    }
    expect(text).toContain("grant execute on function public.set_monthly(jsonb, real[], boolean) to authenticated;");
  });
});

describe("the words about email", () => {
  it("no longer say the whole site sends no email, and keep saying posting sends none", () => {
    const post = readFileSync(new URL("../src/post.tsx", import.meta.url), "utf8");
    expect(post).not.toMatch(/This site sends no email|this site sends no email/);
    expect(post).toMatch(/posting a grant sends no email/);
    const sub = readFileSync(new URL("../../supabase/migrations/20261201120000_submissions.sql", import.meta.url), "utf8");
    expect(sub).not.toMatch(/never emailed|\(no email\)/);
  });
  it("the Privacy page and the data inventory name the new stored data", () => {
    const privacy = readFileSync(new URL("../../docs/policies/privacy.md", import.meta.url), "utf8");
    const inventory = readFileSync(new URL("../../docs/data-inventory.md", import.meta.url), "utf8");
    expect(privacy).toMatch(/monthly note/);
    expect(privacy).toMatch(/off until you turn it on/);
    expect(inventory).toMatch(/monthly note's saved profile/);
    expect(inventory).toMatch(/which step/);
  });
});

describe("the Email box for a free account (keyboard and screen reader)", () => {
  // There is no DOM test setup in this repo, so this reads the source: a toggle must keep one button element across on and off,
  // or keyboard focus falls to the page body when it is pressed. The click-through is the A9 walk's job.
  const src = readFileSync(new URL("../src/weekly.tsx", import.meta.url), "utf8");
  const box = src.slice(src.indexOf("function FreeEmail"), src.indexOf("function ClientEmails"));
  it("swaps no Fragment of buttons for a button: each toggle is one element whose label and action change", () => {
    expect(box).not.toMatch(/<>|<\/>|<Fragment/);
    expect(box).toContain("ref={mainBtn}");
    expect(box.match(/Turn off the monthly note/g)).toHaveLength(1);
  });
  it("moves focus back to the main button when the second button goes away", () => {
    expect(box).toContain('"The monthly note now uses this profile.", () => mainBtn.current?.focus()');
  });
  it("says each change in a polite status line, and every button keeps the 44px .btn", () => {
    expect(box).toMatch(/<p class="sr-only" role="status">/);
    expect(box.match(/<button type="button" class="btn"/g)!.length).toBe(box.match(/<button /g)!.length);
  });
});
