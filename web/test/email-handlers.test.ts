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

const json = (v: unknown) => Promise.resolve(new Response(JSON.stringify(v), { status: 200 }));
function fake(url: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const u = new URL(String(url));
  if (u.hostname === "api.resend.com") { mail.push(JSON.parse(String(init?.body))); return json({ id: "x" }); }
  if (u.hostname !== "example.supabase.test") throw new Error(`unexpected request to ${u.hostname}`);
  const rpc = /^\/rest\/v1\/rpc\/(.+)$/.exec(u.pathname)?.[1];
  if (rpc) {
    const args = JSON.parse(String(init?.body ?? "{}"));
    rpcs.push({ name: rpc, args });
    return json(rpc === "due_reminders" ? due : rpc === "take_digest" ? digestAccount : true);
  }
  if (u.pathname === "/storage/v1/object/list/data") return json(Object.keys(files).map((name) => ({ name })));
  const name = /^\/storage\/v1\/object\/authenticated\/data\/(.+)$/.exec(u.pathname)?.[1];
  if (name && name in files) return Promise.resolve(new Response(files[name] instanceof Uint8Array ? files[name] as Uint8Array<ArrayBuffer> : JSON.stringify(files[name]), { status: 200 }));
  return Promise.resolve(new Response("{}", { status: 404 }));
}

beforeAll(async () => {
  const env: Record<string, string> = { SUPABASE_URL: BASE, SUPABASE_SERVICE_ROLE_KEY: "service", RESEND_API_KEY: "re_fake", SITE_URL: "https://site.example/" };
  (globalThis as Record<string, unknown>).Deno = { env: { get: (k: string) => env[k] } };
  vi.stubGlobal("fetch", fake);
  reminders = (await import("../../supabase/functions/deadline-reminders/index")).handle;
  weekly = (await import("../../supabase/functions/weekly-email/index")).handle;
});
beforeEach(() => { mail = []; rpcs = []; vi.spyOn(console, "log").mockImplementation(() => {}); });

const soon = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const fed = (id: string, over: Record<string, unknown> = {}) => ({
  id, number: `N-${id}`, title: `Literacy tutoring grant ${id}`, agency_code: "ED", agency: "Dept of Education", status: "posted",
  close_date: soon(60), award_ceiling: 50000, award_floor: 10000, cost_sharing: false, applicant_types: ["nonprofit"],
  categories: ["ED"], category_labels: ["Education"], description: "Literacy tutoring after school for children, reading literacy tutoring.",
  eligibility_text: "", url: `https://example.gov/${id}`, _checked: new Date().toISOString(), ...over,
});
const call = (h: Handler, path: string) => h(new Request(`${BASE}/functions/v1/${path}`, { method: "POST", headers: { "x-job-token": "tok" } }));
const logged = () => (console.log as unknown as { mock: { calls: string[][] } }).mock.calls.map((c) => c[0]).filter((l) => l.startsWith("stale-guard"));

describe("deadline-reminders", () => {
  const item = (key: string, title: string, d: string, days: number) => ({ key, title, url: "https://example.gov/x", source: "fed", stage: "saved", due: d, days });
  it("sends the grants that check out, with a moved date said, and leaves out and marks the rest", async () => {
    files = { "federal.json.gz": { records: [fed("1", { close_date: soon(10) }), fed("2", { close_date: soon(9) }), fed("3", { _link: "dead", close_date: soon(10) }), fed("5", { _checked: "2020-01-01", close_date: soon(10) })] } };
    due = [{ account_id: "a1", email: "reader@invalid", token: "7f1b8a2e-0000-4000-8000-000000000001", items: [
      item("fed:1", "Synthetic still open", soon(10), 10), item("fed:2", "Synthetic date moved", soon(11), 11),
      item("fed:3", "Synthetic dead link", soon(10), 10), item("fed:4", "Synthetic removed record", soon(10), 10),
      item("fed:5", "Synthetic stale data", soon(10), 10)] }];
    const res = await call(reminders, "deadline-reminders");
    expect(res.status).toBe(200);
    expect(mail).toHaveLength(1);
    expect(mail[0].html + mail[0].text).toMatch(/Deadline moved from .* to .* \(Grants\.gov, checked .*\)/);
    expect(mail[0].text).toContain("Synthetic still open");
    expect(mail[0].text).not.toMatch(/dead link|removed record|stale data/);
    const marks = rpcs.filter((r) => r.name === "mark_reminders").flatMap((r) => r.args.p_keys as string[]);
    expect(marks.sort()).toEqual(["|fed:1", "|fed:2", "|fed:3", "|fed:4"]); // not fed:5: stale data is tried again at the next run
    expect(logged()).toHaveLength(1);
    expect(JSON.parse(logged()[0].split(" ").slice(2).join(" "))).toMatchObject({ checked: 5, kept: 2, corrected: 1, dropped: { unlisted: 1, dead: 1, expired: 0, old: 1 } });
  });
  it("sends nothing to an account whose reminders are all dropped, and still marks them so the queue moves on", async () => {
    files = { "federal.json.gz": { records: [fed("3", { _link: "dead", close_date: soon(10) })] } };
    due = [{ account_id: "a1", email: "reader@invalid", token: "7f1b8a2e-0000-4000-8000-000000000001", items: [item("fed:3", "Synthetic dead link", soon(10), 10)] }];
    await call(reminders, "deadline-reminders");
    expect(mail).toEqual([]);
    expect(rpcs.filter((r) => r.name === "mark_reminders")).toHaveLength(1);
  });
  it("leaves a stale-data reminder unmarked when it is the only one, so the next run tries it again", async () => {
    files = { "federal.json.gz": { records: [fed("5", { _checked: "2020-01-01", close_date: soon(10) })] } };
    due = [{ account_id: "a1", email: "reader@invalid", token: "7f1b8a2e-0000-4000-8000-000000000001", items: [item("fed:5", "Synthetic stale data", soon(10), 10)] }];
    await call(reminders, "deadline-reminders");
    expect(mail).toEqual([]);
    expect(rpcs.filter((r) => r.name === "mark_reminders")).toEqual([]);
  });
  it("sends nothing, marks nothing and logs it when the export can't be read", async () => {
    files = {};
    due = [{ account_id: "a1", email: "reader@invalid", token: "7f1b8a2e-0000-4000-8000-000000000001", items: [item("fed:1", "Synthetic", soon(10), 10)] }];
    const res = await call(reminders, "deadline-reminders");
    expect(res.status).toBe(500);
    expect(mail).toEqual([]);
    expect(rpcs.filter((r) => r.name === "mark_reminders")).toEqual([]);
    expect(logged()[0]).toContain('"error":"export unreadable"');
  });
});

describe("weekly-email", () => {
  it("logs the counts when the run fails", async () => {
    files = { "federal.f16": new Uint8Array(0) }; // listed with no federal.json.gz and no meta.json: the download answers 404
    digestAccount = { id: "acct", email: "reader@invalid", profile: "not a profile", vector: null, seen: [], token: "7f1b8a2e-0000-4000-8000-000000000001" };
    expect(await (await call(weekly, "weekly-email")).text()).toBe("failed");
    expect(mail).toEqual([]);
    expect(logged()[0]).toContain('"error":"failed"');
  });
  it("lists only the matches that check out, and remembers only those", async () => {
    files = {
      "federal.f16": new Uint8Array(0), "federal.json.gz": { records: [fed("1"), fed("2", { _link: "dead" }), fed("3", { _checked: "2020-01-01" })], vec_ids: [], dim: 1 },
      "meta.json": { states: [] },
    };
    digestAccount = { id: "acct", email: "reader@invalid", profile: { ...BLANK, mission: "Literacy tutoring after school", keywords: "literacy, tutoring", categories: [], funder_types: ["federal"], state: "FL" },
      vector: null, seen: [], token: "7f1b8a2e-0000-4000-8000-000000000001" };
    const res = await call(weekly, "weekly-email");
    expect(await res.text()).toBe("sent 1");
    expect(mail).toHaveLength(1);
    expect(mail[0].subject).toBe("1 new strong grant match this week");
    expect(mail[0].html).toContain("Literacy tutoring grant 1");
    expect(mail[0].html).not.toMatch(/grant [23]/);
    expect(rpcs.find((r) => r.name === "finish_digest")?.args.p_seen).toEqual(["fed:1"]);
    expect(JSON.parse(logged()[0].split(" ").slice(2).join(" "))).toMatchObject({ checked: 3, kept: 1, dropped: { dead: 1, old: 1 } });
  });
});
