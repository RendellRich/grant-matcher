// The two email jobs end to end with every request faked: the guard runs before an email is built, what it drops never
// reaches the mail, and its counts are logged. Nothing here reaches Resend or any network; "Resend" is a recorder.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { BLANK } from "../src/profile";

const BASE = "https://example.supabase.test";
type Handler = (req: Request) => Promise<Response>;
let reminders: Handler, weekly: Handler;
let mail: { subject: string; html: string; text: string; to: string[] }[];
let rpcs: { name: string; args: Record<string, unknown> }[];
let files: Record<string, unknown>;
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
beforeEach(() => { mail = []; rpcs = []; broken = null; failRpc = null; vi.spyOn(console, "log").mockImplementation(() => {}); });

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
/** A whole export as export_web.py writes it, with what a test changes put over it. */
const exportFiles = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  "meta.json": { federal: "2026-12-01", states: [] }, "foundation-states.json": { "111111111": "FL" },
  "federal.f16": new Uint8Array(0), "federal.json.gz": { records: [], vec_ids: [], dim: 1 }, ...over,
});
const lastLine = () => JSON.parse(logged().at(-1)!.split(" ").slice(2).join(" "));
const marked = () => rpcs.filter((r) => r.name === "mark_reminders").flatMap((r) => r.args.p_keys as string[]);

describe("deadline-reminders", () => {
  const item = (key: string, title: string, d: string, days: number, source = "fed") => ({ key, title, url: "https://example.gov/x", source, stage: "saved", due: d, days });
  const account = (items: unknown[]) => [{ account_id: "a1", email: "reader@invalid", token: TOKEN, items }];
  it("sends the grants that check out, with a moved date said, and leaves out and marks the rest", async () => {
    files = exportFiles({ "federal.json.gz": { records: [fed("1", { close_date: soon(10) }), fed("2", { close_date: soon(9) }), fed("3", { _link: "dead", close_date: soon(10) }), fed("5", { _checked: "2020-01-01", close_date: soon(10) })] } });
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
    files = exportFiles({ "federal.json.gz": { records: [fed("3", { _link: "dead", close_date: soon(10) })] } });
    due = account([item("fed:3", "Synthetic dead link", soon(10), 10)]);
    await call(reminders, "deadline-reminders");
    expect(mail).toEqual([]);
    expect(marked()).toEqual(["|fed:3"]);
  });
  it("leaves a stale-data reminder unmarked when it is the only one, so the next run tries it again", async () => {
    files = exportFiles({ "federal.json.gz": { records: [fed("5", { _checked: "2020-01-01", close_date: soon(10) })] } });
    due = account([item("fed:5", "Synthetic stale data", soon(10), 10)]);
    await call(reminders, "deadline-reminders");
    expect(mail).toEqual([]);
    expect(marked()).toEqual([]);
  });

  describe("foundations, through foundation-states.json", () => {
    const withFoundations = (index: Record<string, string>, records: unknown[]) => exportFiles({
      "meta.json": { federal: "2026-12-01", states: ["FL"] }, "foundation-states.json": index,
      "foundations-FL.json.gz": { records }, "foundations-FL.f16": new Uint8Array(0),
    });
    const f = (ein: string, over: Record<string, unknown> = {}) => ({ ein, _checked: new Date().toISOString(), ...over });
    const items = () => account([
      item("fdn:111111111", "Synthetic current funder", soon(5), 5, "fdn"), item("fdn:222222222", "Synthetic funder gone from its file", soon(5), 5, "fdn"),
      item("fdn:333333333", "Synthetic funder gone from the index", soon(5), 5, "fdn"), item("fdn:444444444", "Synthetic stale funder", soon(5), 5, "fdn")]);
    it("sends a funder in the index and its file, drops one missing from either, and leaves none unchecked", async () => {
      files = withFoundations({ "111111111": "FL", "222222222": "FL", "444444444": "FL" }, [f("111111111"), f("444444444", { _checked: "2020-01-01" })]);
      due = items();
      const res = await call(reminders, "deadline-reminders");
      expect(res.status).toBe(200);
      expect(mail).toHaveLength(1);
      expect(mail[0].text).toContain("Synthetic current funder");
      expect(mail[0].text).not.toMatch(/gone from|stale funder/);
      expect(marked().sort()).toEqual(["|fdn:111111111", "|fdn:222222222", "|fdn:333333333"]); // gone ones marked, the stale one tried again
      expect(lastLine()).toMatchObject({ checked: 4, kept: 1, unchecked: 0, dropped: { unlisted: 2, old: 1 } });
    });
    it("sends nothing and marks nothing when the index is missing, empty or unreadable", async () => {
      for (const [change, why] of [[{ "foundation-states.json": undefined }, "foundation-states.json missing"], [{ "foundation-states.json": {} }, "foundation-states.json is empty"]] as const) {
        mail = []; rpcs = []; (console.log as unknown as { mockClear(): void }).mockClear();
        files = { ...withFoundations({ "111111111": "FL" }, [f("111111111")]), ...change };
        due = items();
        const res = await call(reminders, "deadline-reminders");
        expect([res.status, await res.text()]).toEqual([503, `skipped: ${why}`]);
        expect(mail).toEqual([]);
        expect(marked()).toEqual([]);
        expect(lastLine()).toMatchObject({ skipped: why, checked: 0 });
      }
      mail = []; rpcs = [];
      files = withFoundations({ "111111111": "FL" }, [f("111111111")]);
      broken = "foundation-states.json"; // the index answers 500
      due = items();
      expect((await call(reminders, "deadline-reminders")).status).toBe(500);
      expect(mail).toEqual([]);
      expect(marked()).toEqual([]);
    });
  });

  describe("an export that looks partly written", () => {
    const run = async (broke: Record<string, unknown>, why: string) => {
      mail = []; rpcs = []; (console.log as unknown as { mockClear(): void }).mockClear();
      files = exportFiles({ "federal.json.gz": { records: [fed("3", { _link: "dead", close_date: soon(10) })] }, ...broke });
      due = account([item("fed:3", "Synthetic dead link", soon(10), 10), item("fed:1", "Synthetic removed record", soon(10), 10)]);
      const res = await call(reminders, "deadline-reminders");
      expect([res.status, await res.text()]).toEqual([503, `skipped: ${why}`]);
      expect(mail).toEqual([]); // sends nothing
      expect(marked()).toEqual([]); // marks nothing sent, and drops nothing: not even the dead link or the removed record
      expect(lastLine()).toMatchObject({ skipped: why, checked: 0, kept: 0, dropped: { unlisted: 0, dead: 0, expired: 0, old: 0 } });
    };
    it("is skipped whole: no federal vectors", () => run({ "federal.f16": undefined }, "federal files missing"));
    it("is skipped whole: no federal records", () => run({ "federal.json.gz": undefined }, "federal files missing"));
    it("is skipped whole: no foundation index", () => run({ "foundation-states.json": undefined }, "foundation-states.json missing"));
    it("is skipped whole: meta names a foundation file the bucket lacks", () => run({ "meta.json": { federal: "2026-12-01", states: ["TX"] } }, "foundations-TX files missing"));
    it("is skipped whole: meta names a program file the bucket lacks", () => run({ "meta.json": { federal: "2026-12-01", states: [], programs: { TX: { file: "programs-TX" } } } }, "programs-TX files missing"));
    it("is skipped whole: no meta.json", () => run({ "meta.json": undefined }, "meta.json missing"));
    it("is skipped whole: no federal date in meta", () => run({ "meta.json": { states: [] } }, "meta.json has no federal date"));
  });

  describe("a file the export names that holds no records", () => {
    const FILES = (name: string) => [[`${name}.json.gz`, { records: [] }], [`${name}.f16`, new Uint8Array(0)]] as const;
    const empties = [
      ["federal", {}, "fed:3", "federal has no records"],
      ["a program file", { "meta.json": { federal: "2026-12-01", states: [], programs: { TX: { file: "programs-TX" } } }, ...Object.fromEntries(FILES("programs-TX")) }, "fl:local-tx-a", "programs-TX has no records"],
      ["a foundation file", { "meta.json": { federal: "2026-12-01", states: ["FL"] }, ...Object.fromEntries(FILES("foundations-FL")) }, "fdn:111111111", "foundations-FL has no records"],
    ] as const;
    for (const [name, over, key, why] of empties) {
      it(`skips the whole run when ${name} is empty: nothing sent, dropped or marked`, async () => {
        files = exportFiles({ "federal.json.gz": { records: name === "federal" ? [] : [fed("3")] }, ...over });
        due = account([item(key, "Synthetic reminder", soon(10), 10, key.split(":")[0])]);
        const res = await call(reminders, "deadline-reminders");
        expect([res.status, await res.text()]).toEqual([503, `skipped: ${why}`]);
        expect(mail).toEqual([]);
        expect(marked()).toEqual([]);
        expect(lastLine()).toMatchObject({ skipped: why, checked: 0, kept: 0, dropped: { unlisted: 0, dead: 0, expired: 0, old: 0 } });
      });
    }
  });

  it("sends nothing, marks nothing and logs it when the export can't be read", async () => {
    files = exportFiles({ "federal.json.gz": { records: [] } });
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
  const account = () => ({ id: "acct", email: "reader@invalid", profile: { ...BLANK, mission: "Literacy tutoring after school", keywords: "literacy, tutoring", categories: [], funder_types: ["federal"], state: "FL" },
    vector: null, seen: [], token: TOKEN });
  it("logs the counts when the run fails", async () => {
    files = exportFiles({ "federal.json.gz": { records: [fed("1")], vec_ids: [], dim: 1 } });
    digestAccount = account();
    failRpc = "finish_digest";
    expect(await (await call(weekly, "weekly-email")).text()).toBe("failed");
    expect(logged()[0]).toContain('"error":"failed"');
    expect(logged()[0]).toContain('"checked":1');
  });
  it("lists only the matches that check out, and remembers only those", async () => {
    files = exportFiles({ "federal.json.gz": { records: [fed("1"), fed("2", { _link: "dead" }), fed("3", { _checked: "2020-01-01" })], vec_ids: [], dim: 1 } });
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
  for (const [name, broke, why] of [
    ["federal vectors", { "federal.f16": undefined }, "federal files missing"],
    ["the foundation index", { "foundation-states.json": undefined }, "foundation-states.json missing"],
    ["a foundation file meta names", { "meta.json": { federal: "2026-12-01", states: ["TX"] } }, "foundations-TX files missing"],
    ["meta.json", { "meta.json": undefined }, "meta.json missing"],
  ] as const) {
    it(`skips the whole run, before it takes an account, when ${name} is missing`, async () => {
      files = exportFiles({ ...broke });
      digestAccount = account();
      const res = await call(weekly, "weekly-email");
      expect([res.status, await res.text()]).toEqual([503, `skipped: ${why}`]);
      expect(mail).toEqual([]);
      expect(rpcs.map((r) => r.name)).not.toContain("take_digest"); // taking an account uses up its week
      expect(rpcs.map((r) => r.name)).not.toContain("finish_digest");
      expect(lastLine()).toMatchObject({ skipped: why, checked: 0 });
    });
  }
  describe("a file the export names that holds no records", () => {
    const tx = { ...account(), profile: { ...account().profile, state: "TX" } };
    const empty = (name: string) => ({ [`${name}.json.gz`]: { records: [], vec_ids: [], dim: 1 }, [`${name}.f16`]: new Uint8Array(0) });
    const withFed = { "federal.json.gz": { records: [fed("1")], vec_ids: [], dim: 1 } };
    it("skips before an account is taken when federal is empty", async () => {
      files = exportFiles();
      digestAccount = account();
      const res = await call(weekly, "weekly-email");
      expect([res.status, await res.text()]).toEqual([503, "skipped: federal has no records"]);
      expect(mail).toEqual([]);
      expect(rpcs.map((r) => r.name)).not.toContain("take_digest");
      expect(lastLine()).toMatchObject({ skipped: "federal has no records", checked: 0 });
    });
    for (const [name, over, profile, why] of [
      ["a program file", { "meta.json": { federal: "2026-12-01", states: [], programs: { TX: { file: "programs-TX" } } }, ...empty("programs-TX") }, tx, "programs-TX has no records"],
      ["a foundation file", { "meta.json": { federal: "2026-12-01", states: ["FL"] }, ...empty("foundations-FL") }, account(), "foundations-FL has no records"],
    ] as const) {
      it(`stops with nothing sent or remembered when ${name} is empty (found after the account is taken)`, async () => {
        files = exportFiles({ ...withFed, ...over });
        digestAccount = profile;
        const res = await call(weekly, "weekly-email");
        expect([res.status, await res.text()]).toEqual([503, `skipped: ${why}`]);
        expect(mail).toEqual([]);
        expect(rpcs.map((r) => r.name)).not.toContain("finish_digest"); // the seen list is kept, so nothing comes back as new later
        expect(lastLine()).toMatchObject({ skipped: why });
      });
    }
  });
  it("skips the whole run when the export can't be listed", async () => {
    files = exportFiles();
    broken = "list";
    expect([(await call(weekly, "weekly-email")).status, lastLine().skipped]).toEqual([503, "export unreadable"]);
    expect(rpcs.map((r) => r.name)).not.toContain("take_digest");
  });
});
