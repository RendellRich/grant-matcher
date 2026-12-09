// The two email jobs end to end with every request faked: the guard runs before an email is built, what it drops never
// reaches the mail, and its counts are logged. Nothing here reaches Resend or any network; "Resend" is a recorder.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { BLANK } from "../src/profile";

const BASE = "https://example.supabase.test";
type Handler = (req: Request) => Promise<Response>;
let reminders: Handler, weekly: Handler;
let mail: { subject: string; html: string; text: string; to: string[] }[];
let rpcs: { name: string; args: Record<string, unknown> }[];
let files: Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
let due: unknown, digestAccount: unknown;
let broken: string | null, failRpc: string | null; // a file (or "list") the fake answers 500 for, and an rpc it fails

const json = (v: unknown) => Promise.resolve(new Response(JSON.stringify(v), { status: 200 }));
function fake(url: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const u = new URL(String(url));
  if (u.hostname === "api.resend.com") { mail.push(JSON.parse(String(init?.body))); return json({ id: "x" }); }
  if (u.hostname !== "example.supabase.test") throw new Error(`unexpected request to ${u.hostname}`);
  const rpc = /^\/rest\/v1\/rpc\/(.+)$/.exec(u.pathname)?.[1];
  if (rpc) {
    const args = JSON.parse(String(init?.body ?? "{}"));
    rpcs.push({ name: rpc, args });
    if (rpc === failRpc) return Promise.resolve(new Response("down", { status: 500 }));
    return json(rpc === "due_reminders" ? due : rpc === "take_digest" ? digestAccount : true);
  }
  if (u.pathname === "/storage/v1/object/list/data") {
    return broken === "list" ? Promise.resolve(new Response("down", { status: 500 })) : json(Object.keys(files).filter((k) => files[k] !== undefined).map((name) => ({ name })));
  }
  const name = /^\/storage\/v1\/object\/authenticated\/data\/(.+)$/.exec(u.pathname)?.[1];
  if (name && name === broken) return Promise.resolve(new Response("down", { status: 500 }));
  if (name && files[name] !== undefined) return Promise.resolve(new Response(files[name] instanceof Uint8Array ? files[name] as Uint8Array<ArrayBuffer> : JSON.stringify(files[name]), { status: 200 }));
  return Promise.resolve(new Response("{}", { status: 404 }));
}

beforeAll(async () => {
  const env: Record<string, string> = { SUPABASE_URL: BASE, SUPABASE_SERVICE_ROLE_KEY: "service", RESEND_API_KEY: "re_fake", SITE_URL: "https://site.example/" };
  (globalThis as Record<string, unknown>).Deno = { env: { get: (k: string) => env[k] } };
  vi.stubGlobal("fetch", fake);
  reminders = (await import("../../supabase/functions/deadline-reminders/index")).handle;
  weekly = (await import("../../supabase/functions/weekly-email/index")).handle;
});
// A fixed clock, midday UTC. The stale-data guard counts a record's age in US Eastern days against its UTC `_checked` date, so
// between 00:00 and 05:00 UTC a record stamped "2 days ago" is only 1 day old to it; the real clock made this file pass or fail by
// the hour. Fixed dates like "2026-12-01" below also stay inside their source's limit this way.
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-12-09T15:00:00Z")); mail = []; rpcs = []; broken = null; failRpc = null; vi.spyOn(console, "log").mockImplementation(() => {}); });

afterEach(() => { vi.useRealTimers(); });

const soon = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const fed = (id: string, over: Record<string, unknown> = {}) => ({
  id, number: `N-${id}`, title: `Literacy tutoring grant ${id}`, agency_code: "ED", agency: "Dept of Education", status: "posted",
  close_date: soon(60), award_ceiling: 50000, award_floor: 10000, cost_sharing: false, applicant_types: ["nonprofit"],
  categories: ["ED"], category_labels: ["Education"], description: "Literacy tutoring after school for children, reading literacy tutoring.",
  eligibility_text: "", url: `https://example.gov/${id}`, _checked: new Date().toISOString(), ...over,
});
const call = (h: Handler, path: string) => h(new Request(`${BASE}/functions/v1/${path}`, { method: "POST", headers: { "x-job-token": "tok" } }));
const logged = () => (console.log as unknown as { mock: { calls: string[][] } }).mock.calls.map((c) => c[0]).filter((l) => l.startsWith("stale-guard"));

const TOKEN = "7f1b8a2e-0000-4000-8000-000000000001";
type Rec = Record<string, unknown>;
interface Spec { federal?: Rec[]; florida?: Rec[]; programs?: Record<string, Rec[]>; foundations?: Record<string, Rec[]> }
/** A whole export as export_web.py writes it: each record file with its vectors, a slim copy of each foundation file, meta.json
 *  with `files` (exact record counts), and foundation-states.json as { EIN: [states] }. A test changes what it needs after. */
function exportFiles(spec: Spec = {}): Record<string, any> {
  const out: Record<string, any> = {};
  const counts: Record<string, { records: number }> = {};
  const add = (name: string, records: Rec[], slim = false) => {
    const payload = { records, vec_ids: [], dim: 1 };
    out[`${name}.json.gz`] = payload; out[`${name}.f16`] = new Uint8Array(0);
    if (slim) out[`${name}.slim.json.gz`] = payload;
    counts[`${name}.json.gz`] = { records: records.length };
  };
  add("federal", spec.federal ?? [fed("1")]);
  if (spec.florida) add("florida", spec.florida);
  for (const [st, r] of Object.entries(spec.programs ?? {})) add(`programs-${st}`, r);
  const index: Record<string, string[]> = {};
  for (const [st, r] of Object.entries(spec.foundations ?? {})) {
    add(`foundations-${st}`, r, true);
    for (const x of r) (index[String(x.ein)] ??= []).push(st);
  }
  out["foundation-states.json"] = Object.keys(index).length ? index : { "999999999": [] }; // never read by a run with no foundations
  out["meta.json"] = {
    federal: "2026-12-01", ...(spec.florida ? { florida: "2026" } : {}), states: Object.keys(spec.foundations ?? {}),
    programs: Object.fromEntries(Object.keys(spec.programs ?? {}).map((st) => [st, { file: `programs-${st}` }])), files: counts,
  };
  return out;
}
const lastLine = () => JSON.parse(logged().at(-1)!.split(" ").slice(2).join(" "));
const marked = () => rpcs.filter((r) => r.name === "mark_reminders").flatMap((r) => r.args.p_keys as string[]);

describe("deadline-reminders", () => {
  const item = (key: string, title: string, d: string, days: number, source = "fed") => ({ key, title, url: "https://example.gov/x", source, stage: "saved", due: d, days });
  const account = (items: unknown[]) => [{ account_id: "a1", email: "reader@invalid", token: TOKEN, items }];
  it("sends the grants that check out, with a moved date said, and leaves out and marks the rest", async () => {
    files = exportFiles({ federal: [fed("1", { close_date: soon(10) }), fed("2", { close_date: soon(9) }), fed("3", { _link: "dead", close_date: soon(10) }), fed("5", { _checked: "2020-01-01", close_date: soon(10) })] });
    due = account([
      item("fed:1", "Synthetic still open", soon(10), 10), item("fed:2", "Synthetic date moved", soon(11), 11),
      item("fed:3", "Synthetic dead link", soon(10), 10), item("fed:4", "Synthetic removed record", soon(10), 10),
      item("fed:5", "Synthetic stale data", soon(10), 10)]);
    const res = await call(reminders, "deadline-reminders");
    expect(res.status).toBe(200);
    expect(mail).toHaveLength(1);
    expect(mail[0].html + mail[0].text).toMatch(/Deadline moved from .* to .* \(Grants\.gov, checked .*\)/);
    expect(mail[0].text).toContain("Synthetic still open");
    expect(mail[0].text).not.toMatch(/dead link|removed record|stale data/);
    expect(marked().sort()).toEqual(["|fed:1", "|fed:2", "|fed:3", "|fed:4"]); // not fed:5: stale data is tried again at the next run
    expect(logged()).toHaveLength(1);
    expect(lastLine()).toMatchObject({ checked: 5, kept: 2, corrected: 1, dropped: { unlisted: 1, dead: 1, expired: 0, old: 1 } });
  });
  it("sends nothing to an account whose reminders are all dropped, and still marks them so the queue moves on", async () => {
    files = exportFiles({ federal: [fed("3", { _link: "dead", close_date: soon(10) })] });
    due = account([item("fed:3", "Synthetic dead link", soon(10), 10)]);
    await call(reminders, "deadline-reminders");
    expect(mail).toEqual([]);
    expect(marked()).toEqual(["|fed:3"]);
  });
  it("leaves a stale-data reminder unmarked when it is the only one, so the next run tries it again", async () => {
    files = exportFiles({ federal: [fed("5", { _checked: "2020-01-01", close_date: soon(10) })] });
    due = account([item("fed:5", "Synthetic stale data", soon(10), 10)]);
    await call(reminders, "deadline-reminders");
    expect(mail).toEqual([]);
    expect(marked()).toEqual([]);
  });
  it("follows a forecast merged into its posting (_also) instead of calling it removed", async () => {
    files = exportFiles({ federal: [fed("10", { close_date: soon(12), _also: [{ s: "Grants.gov forecast", k: "fed:9" }] })] });
    due = account([item("fed:9", "Synthetic saved forecast", soon(14), 14)]);
    await call(reminders, "deadline-reminders");
    expect(mail).toHaveLength(1);
    expect(mail[0].text).toMatch(/Deadline moved from .* to .* \(Grants\.gov/);
    expect(lastLine()).toMatchObject({ kept: 1, corrected: 1, dropped: { unlisted: 0 } });
  });

  describe("foundations, through foundation-states.json", () => {
    const f = (ein: string, over: Rec = {}) => ({ ein, _checked: new Date().toISOString(), ...over });
    const items = () => account([
      item("fdn:111111111", "Synthetic current funder", soon(5), 5, "fdn"), item("fdn:222222222", "Synthetic funder gone from its file", soon(5), 5, "fdn"),
      item("fdn:333333333", "Synthetic funder gone from the index", soon(5), 5, "fdn"), item("fdn:444444444", "Synthetic stale funder", soon(5), 5, "fdn"),
      item("fdn:777777777", "Synthetic Texas funder in Florida's file", soon(5), 5, "fdn"), item("fdn:888888888", "Synthetic funder in two files", soon(5), 5, "fdn")]);
    const full = () => {
      const fx = exportFiles({ foundations: { FL: [f("111111111"), f("444444444", { _checked: "2020-01-01" }), f("777777777", { state: "TX" })], TX: [f("888888888")] } });
      fx["foundation-states.json"] = { ...fx["foundation-states.json"], "222222222": ["FL"], "888888888": ["FL", "TX"] }; // the second is no longer in FL's file
      return fx;
    };
    it("checks every one: current kept, removed and missing ones dropped as unlisted, a Texas funder in Florida's file kept, none unchecked", async () => {
      files = full();
      due = items();
      const res = await call(reminders, "deadline-reminders");
      expect(res.status).toBe(200);
      expect(mail).toHaveLength(1);
      expect(mail[0].text).toContain("Synthetic current funder");
      expect(mail[0].text).toContain("Synthetic Texas funder in Florida's file");
      expect(mail[0].text).toContain("Synthetic funder in two files"); // found in the second file it is listed in
      expect(mail[0].text).not.toMatch(/gone from|stale funder/);
      expect(marked().sort()).toEqual(["|fdn:111111111", "|fdn:222222222", "|fdn:333333333", "|fdn:777777777", "|fdn:888888888"]); // the stale one is tried again
      expect(lastLine()).toMatchObject({ checked: 6, kept: 3, unchecked: 0, dropped: { unlisted: 2, old: 1 } });
    });
    it("sends nothing and marks nothing when the index is missing, empty, the wrong shape or unreadable", async () => {
      for (const [change, why] of [
        [(fx: Rec) => delete fx["foundation-states.json"], "foundation-states.json missing"],
        [(fx: Rec) => (fx["foundation-states.json"] = {}), "foundation-states.json is empty"],
        [(fx: Rec) => (fx["foundation-states.json"] = { "111111111": "FL" }), "foundation-states.json is not { EIN: [states] }"],
      ] as const) {
        mail = []; rpcs = [];
        files = full();
        change(files);
        due = items();
        const res = await call(reminders, "deadline-reminders");
        expect([res.status, await res.text()]).toEqual([503, `skipped: ${why}`]);
        expect(mail).toEqual([]);
        expect(marked()).toEqual([]);
        expect(lastLine()).toMatchObject({ skipped: why, checked: 0 });
      }
      mail = []; rpcs = [];
      files = full();
      broken = "foundation-states.json"; // the index answers 500
      due = items();
      expect((await call(reminders, "deadline-reminders")).status).toBe(500);
      expect(mail).toEqual([]);
      expect(marked()).toEqual([]);
    });
  });

  describe("an export that looks partly written", () => {
    const shapes: [string, (fx: Record<string, any>) => void, string][] = [
      ["a file listed in meta files is missing", (fx) => delete fx["programs-TX.json.gz"], "programs-TX.json.gz missing"],
      ["federal is missing", (fx) => delete fx["federal.json.gz"], "federal.json.gz missing"],
      ["federal's vectors are missing", (fx) => delete fx["federal.f16"], "federal.f16 missing"],
      ["a program file's vectors are missing", (fx) => delete fx["programs-TX.f16"], "programs-TX.f16 missing"],
      ["a foundation file's vectors are missing", (fx) => delete fx["foundations-FL.f16"], "foundations-FL.f16 missing"],
      ["a foundation file's slim copy is missing", (fx) => delete fx["foundations-FL.slim.json.gz"], "foundations-FL.slim.json.gz missing"],
      ["the foundation index is missing", (fx) => delete fx["foundation-states.json"], "foundation-states.json missing"],
      ["meta.json has no files list", (fx) => delete fx["meta.json"].files, "meta.json has no files list"],
      ["meta.json is missing", (fx) => delete fx["meta.json"], "meta.json missing"],
      ["a file holds more records than meta says", (fx) => (fx["federal.json.gz"].records.push(fed("99")), 0), "federal has 2 records, meta.json says 1"],
      ["a file holds fewer records than meta says", (fx) => (fx["meta.json"].files["programs-TX.json.gz"].records = 4), "programs-TX has 1 records, meta.json says 4"],
      ["a file the export names has no records", (fx) => (fx["foundations-FL.json.gz"].records.length = 0), "foundations-FL has no records"],
      ["federal has no records by meta's count", (fx) => (fx["meta.json"].files["federal.json.gz"].records = 0), "federal.json.gz has no records"],
    ];
    for (const [name, change, why] of shapes) {
      it(`skips the whole run when ${name}: nothing sent, dropped or marked`, async () => {
        files = exportFiles({ federal: [fed("3", { _link: "dead", close_date: soon(10) })], programs: { TX: [{ id: "local-tx-a", level: "county", status: "active", closes: soon(10), _checked: "2026-12-01" }] }, foundations: { FL: [{ ein: "111111111", _checked: new Date().toISOString() }] } });
        change(files);
        due = account([item("fed:3", "Synthetic dead link", soon(10), 10), item("fed:1", "Synthetic removed record", soon(10), 10), item("fl:local-tx-a", "Synthetic program", soon(10), 10, "fl"), item("fdn:111111111", "Synthetic funder", soon(10), 10, "fdn")]);
        const res = await call(reminders, "deadline-reminders");
        expect([res.status, await res.text()]).toEqual([503, `skipped: ${why}`]);
        expect(mail).toEqual([]);
        expect(marked()).toEqual([]); // not even the dead link or the removed record
        expect(lastLine()).toMatchObject({ skipped: why, checked: 0, kept: 0, dropped: { unlisted: 0, dead: 0, expired: 0, old: 0 } });
      });
    }
  });

  it("sends nothing, marks nothing and logs it when the export can't be read", async () => {
    files = exportFiles();
    broken = "federal.json.gz";
    due = account([item("fed:1", "Synthetic", soon(10), 10)]);
    const res = await call(reminders, "deadline-reminders");
    expect(res.status).toBe(500);
    expect(mail).toEqual([]);
    expect(marked()).toEqual([]);
    expect(logged()[0]).toContain('"error":"export unreadable"');
  });
  it("reads nothing when nothing is due", async () => {
    files = {};
    due = [];
    expect(await (await call(reminders, "deadline-reminders")).text()).toBe("none due");
    expect(logged()).toEqual([]);
  });
});

describe("weekly-email", () => {
  const account = (state = "FL") => ({ id: "acct", email: "reader@invalid", profile: { ...BLANK, mission: "Literacy tutoring after school", keywords: "literacy, tutoring", categories: [], funder_types: ["federal"], state },
    vector: null, seen: [], token: TOKEN });
  it("logs the counts when the run fails", async () => {
    files = exportFiles({ federal: [fed("1")] });
    digestAccount = account();
    failRpc = "finish_digest";
    expect(await (await call(weekly, "weekly-email")).text()).toBe("failed");
    expect(logged()[0]).toContain('"error":"failed"');
    expect(logged()[0]).toContain('"checked":1');
  });
  it("lists only the matches that check out, and remembers only those", async () => {
    files = exportFiles({ federal: [fed("1"), fed("2", { _link: "dead" }), fed("3", { _checked: new Date(Date.now() - 2 * 864e5).toISOString(), _old_after: 1 })] });
    digestAccount = account();
    const res = await call(weekly, "weekly-email");
    expect(await res.text()).toBe("sent 1");
    expect(mail).toHaveLength(1);
    expect(mail[0].subject).toBe("1 new strong grant match this week");
    expect(mail[0].html).toContain("Literacy tutoring grant 1");
    expect(mail[0].html).not.toMatch(/grant [23]/);
    expect(rpcs.find((r) => r.name === "finish_digest")?.args.p_seen).toEqual(["fed:1"]);
    expect(lastLine()).toMatchObject({ checked: 3, kept: 1, dropped: { dead: 1, old: 1 } });
  });

  describe("an export that looks partly written", () => {
    const base = () => exportFiles({ federal: [fed("1")], programs: { TX: [{ id: "tx-1", status: "active", _checked: "2026-12-01" }] }, foundations: { FL: [{ ein: "111111111", _checked: "2026-12-01" }] } });
    const shapes: [string, (fx: Record<string, any>) => void, string][] = [
      ["a file listed in meta files is missing", (fx) => delete fx["programs-TX.json.gz"], "programs-TX.json.gz missing"],
      ["federal's vectors are missing", (fx) => delete fx["federal.f16"], "federal.f16 missing"],
      ["a foundation file's slim copy is missing", (fx) => delete fx["foundations-FL.slim.json.gz"], "foundations-FL.slim.json.gz missing"],
      ["a foundation file's vectors are missing", (fx) => delete fx["foundations-FL.f16"], "foundations-FL.f16 missing"],
      ["the foundation index is missing", (fx) => delete fx["foundation-states.json"], "foundation-states.json missing"],
      ["meta.json has no files list", (fx) => delete fx["meta.json"].files, "meta.json has no files list"],
      ["meta.json is missing", (fx) => delete fx["meta.json"], "meta.json missing"],
      ["meta says federal has no records", (fx) => (fx["meta.json"].files["federal.json.gz"].records = 0), "federal.json.gz has no records"],
    ];
    for (const [name, change, why] of shapes) {
      it(`skips the whole run, before it takes an account, when ${name}`, async () => {
        files = base();
        change(files);
        digestAccount = account();
        const res = await call(weekly, "weekly-email");
        expect([res.status, await res.text()]).toEqual([503, `skipped: ${why}`]);
        expect(mail).toEqual([]);
        expect(rpcs.map((r) => r.name)).not.toContain("take_digest"); // taking an account uses up its week
        expect(rpcs.map((r) => r.name)).not.toContain("finish_digest");
        expect(lastLine()).toMatchObject({ skipped: why, checked: 0 });
      });
    }
    // These are found in the account's own state's files, after it is taken: nothing is sent or remembered.
    for (const [name, change, state, why] of [
      ["a program file loads with no records", (fx: Rec) => ((fx["programs-TX.json.gz"] as { records: Rec[] }).records.length = 0), "TX", "programs-TX has no records"],
      ["a program file loads with other than meta's count", (fx: Rec) => ((fx["programs-TX.json.gz"] as { records: Rec[] }).records.push({ id: "tx-2", status: "active", _checked: "2026-12-01" }) && 0), "TX", "programs-TX has 2 records, meta.json says 1"],
      ["a foundation file loads with no records", (fx: Rec) => ((fx["foundations-FL.slim.json.gz"] as { records: Rec[] }).records.length = 0), "FL", "foundations-FL has no records"],
    ] as const) {
      it(`stops with nothing sent or remembered when ${name} (found after the account is taken)`, async () => {
        files = base();
        change(files);
        digestAccount = account(state);
        const res = await call(weekly, "weekly-email");
        expect([res.status, await res.text()]).toEqual([503, `skipped: ${why}`]);
        expect(mail).toEqual([]);
        expect(rpcs.map((r) => r.name)).toContain("take_digest");
        expect(rpcs.map((r) => r.name)).not.toContain("finish_digest"); // the seen list is kept, so nothing comes back as new later
        expect(lastLine()).toMatchObject({ skipped: why });
      });
    }
  });
  describe("a vectors file", () => {
    // export_web.emit writes float16 rows, one per id: vec_ids.length * dim * 2 bytes.
    const withVectors = (bytes: number) => {
      files = exportFiles({ federal: [fed("1")] });
      files["federal.json.gz"].vec_ids = ["1"];
      files["federal.json.gz"].dim = 2;
      files["federal.f16"] = new Uint8Array(bytes);
      digestAccount = account();
    };
    it("that is whole goes through", async () => {
      withVectors(4);
      expect(await (await call(weekly, "weekly-email")).text()).toBe("sent 1");
    });
    it("that is truncated skips the run: nothing sent, nothing remembered", async () => {
      withVectors(3);
      const res = await call(weekly, "weekly-email");
      expect([res.status, await res.text()]).toEqual([503, "skipped: federal.f16 has 3 bytes, expected 4"]);
      expect(mail).toEqual([]);
      expect(rpcs.map((r) => r.name)).not.toContain("finish_digest"); // the seen list is kept
      expect(lastLine()).toMatchObject({ skipped: "federal.f16 has 3 bytes, expected 4" });
    });
    it("that is longer than its ids need skips the run too", async () => {
      withVectors(6);
      expect((await (await call(weekly, "weekly-email")).text())).toBe("skipped: federal.f16 has 6 bytes, expected 4");
    });
  });
  it("skips the whole run when the export can't be listed", async () => {
    files = exportFiles();
    broken = "list";
    expect([(await call(weekly, "weekly-email")).status, lastLine().skipped]).toEqual([503, "export unreadable"]);
    expect(rpcs.map((r) => r.name)).not.toContain("take_digest");
  });
});

describe("with no SITE_URL secret", () => {
  it("links to the new address at its root, and the turn-off links keep the token", async () => {
    const before = (globalThis as Record<string, unknown>).Deno;
    const env: Record<string, string> = { SUPABASE_URL: BASE, SUPABASE_SERVICE_ROLE_KEY: "service", RESEND_API_KEY: "re_fake" };
    (globalThis as Record<string, unknown>).Deno = { env: { get: (k: string) => env[k] } };
    vi.resetModules();
    try {
      const own = (await import("../../supabase/functions/deadline-reminders/index")).handle;
      files = exportFiles({ federal: [fed("1", { close_date: soon(10) })] });
      due = [{ account_id: "a1", email: "reader@invalid", token: TOKEN, items: [{ key: "fed:1", title: "Synthetic still open", url: "", source: "fed", stage: "saved", due: soon(10), days: 10 }] }];
      expect((await call(own, "deadline-reminders")).status).toBe(200);
      expect(mail).toHaveLength(1);
      expect(mail[0].text).toContain("Open your shortlist: https://grantmatcher.solutionsbyrich.com/\n");
      expect(mail[0].html).toContain(`href="https://grantmatcher.solutionsbyrich.com/?reminders-off=${TOKEN}"`);
      expect(mail[0].html + mail[0].text).not.toContain("github.io");

      const weeklyOwn = (await import("../../supabase/functions/weekly-email/index")).handle;
      mail = [];
      files = exportFiles({ federal: [fed("1")] });
      digestAccount = { id: "acct", email: "reader@invalid", profile: { ...BLANK, mission: "Literacy tutoring after school", keywords: "literacy, tutoring", categories: [], funder_types: ["federal"], state: "FL" },
        vector: null, seen: [], token: TOKEN };
      expect(await (await call(weeklyOwn, "weekly-email")).text()).toBe("sent 1");
      expect(mail).toHaveLength(1);
      expect(mail[0].text).toContain("See every match: https://grantmatcher.solutionsbyrich.com/\n");
      expect(mail[0].html).toContain(`href="https://grantmatcher.solutionsbyrich.com/?weekly-off=${TOKEN}"`);
      expect(mail[0].html + mail[0].text).not.toContain("github.io");
    } finally {
      (globalThis as Record<string, unknown>).Deno = before;
    }
  });
});
