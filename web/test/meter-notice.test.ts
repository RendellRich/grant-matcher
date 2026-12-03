// The notice before the meter starts: who the search function sends the start day to, what the page keeps of it, how a
// dismissal is saved, and the words.
import { readFileSync } from "node:fs";
import { h, render } from "preact";
import { act } from "preact/test-utils";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { hideMeterNotice, search, supabase } from "../src/access";
import { NOTICE_HIDDEN } from "../src/lanes";
import { MeterNotice } from "../src/meternotice";
import * as copy from "../src/plancopy";
import { PlansPage } from "../src/plansview";
import { BLANK } from "../src/profile";

const BASE = "https://gm.test";
const USER = "aaa.bbb.ccc";
const form = { ...BLANK, mission: "Reading tutoring for children and families", keywords: "reading", state: "FL" };

let full = false;
let metadata: Record<string, unknown> | undefined;
const env: Record<string, string> = {};
function fakeFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const path = String(input instanceof Request ? input.url : input).replace(BASE, "");
  const ok = (body: unknown) => Promise.resolve(new Response(JSON.stringify(body)));
  if (path === "/storage/v1/object/list/data") return ok([{ name: "meta.json", metadata: { eTag: "1" } }]);
  if (path === "/storage/v1/object/authenticated/data/meta.json") return ok({ states: [] });
  if (path === "/storage/v1/object/sign/data") return ok([]);
  if (path === "/auth/v1/user") {
    const good = new Headers(init?.headers).get("authorization") === `Bearer ${USER}`;
    return Promise.resolve(new Response(JSON.stringify({ id: "u1", user_metadata: metadata }), { status: good ? 200 : 401 }));
  }
  if (path === "/rest/v1/rpc/record_search") return ok({ full, plan: full ? "pro" : "free" });
  if (path === "/rest/v1/rpc/free_opens_month") return ok({ keys: [], spent: false, resets: "2027-02-01" });
  return ok(null);
}

let handle: (req: Request) => Promise<Response>;
beforeAll(async () => {
  (globalThis as Record<string, unknown>).Deno = { env: { get: (k: string) => env[k] } };
  vi.stubGlobal("fetch", fakeFetch);
  Object.assign(env, { SUPABASE_URL: BASE, SUPABASE_SERVICE_ROLE_KEY: "service", SUPABASE_ANON_KEY: "anon" });
  handle = (await import("../../supabase/functions/search/index")).handle;
});
afterAll(() => vi.unstubAllGlobals());
beforeEach(() => {
  full = false; metadata = undefined;
  delete env.METER;
  env.METER_NOTICE = "on"; env.METER_START = "2999-01-01";
});

async function call(token = USER) {
  const res = await handle(new Request(`${BASE}/functions/v1/search`, {
    method: "POST", headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify({ form, vector: null }),
  }));
  expect(res.status).toBe(200);
  return res.json();
}

describe("who is told the meter's start day", () => {
  it("is a signed-in free account, and the rest of the reply is unchanged", async () => {
    const on = await call();
    delete env.METER_NOTICE;
    const off = await call();
    expect(off).not.toHaveProperty("notice");
    expect(on).toEqual({ ...off, notice: "2999-01-01" });
  });

  it("is nobody unless METER_NOTICE is exactly on", async () => {
    for (const v of ["", "off", "ON", "1"]) {
      env.METER_NOTICE = v;
      expect(await call()).not.toHaveProperty("notice");
    }
  });

  it("is nobody without a real METER_START day", async () => {
    for (const v of [undefined, "", "January 1", "2999-1-1", "2999-02-30", "2999-13-01", "2999-01", "2999-01-01 ", "2999-01-01T00:00:00Z"]) {
      if (v === undefined) delete env.METER_START;
      else env.METER_START = v;
      expect(await call(), String(v)).not.toHaveProperty("notice");
    }
  });

  it("is never a visitor or an account with full results", async () => {
    for (const token of ["anon", "xxx.yyy.zzz"]) expect(await call(token)).not.toHaveProperty("notice");
    full = true;
    const paid = await call();
    expect(paid.access).toBe("full");
    expect(paid).not.toHaveProperty("notice");
  });

  it("is nobody once the meter is on", async () => {
    env.METER = "on";
    const body = await call();
    expect(body.meter).toBeDefined();
    expect(body).not.toHaveProperty("notice");
  });

  it("stops when the start day arrives in US Eastern time", async () => {
    env.METER_START = "2027-01-01";
    try {
      vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-01T04:59:00Z") }); // December 31, 11:59 pm Eastern
      expect((await call()).notice).toBe("2027-01-01");
      vi.setSystemTime(new Date("2027-01-01T05:00:00Z"));
      expect(await call()).not.toHaveProperty("notice");
    } finally { vi.useRealTimers(); }
  });

  it("marks an account that hid it for this day, and not once the day moves", async () => {
    metadata = { [NOTICE_HIDDEN]: "2999-01-01" };
    expect(await call()).toMatchObject({ notice: "2999-01-01", noticeHidden: true });
    env.METER_START = "2999-02-01";
    const moved = await call();
    expect(moved.notice).toBe("2999-02-01");
    expect(moved).not.toHaveProperty("noticeHidden");
    delete env.METER_NOTICE;
    expect(await call()).not.toHaveProperty("noticeHidden");
  });
});

describe("the page's side", () => {
  it("keeps the start day the server sent, and nothing when it sends none", async () => {
    const reply = async (body: unknown) => {
      vi.stubGlobal("fetch", () => Promise.resolve(new Response(JSON.stringify(body))));
      try { return await search(form, null); } finally { vi.stubGlobal("fetch", fakeFetch); }
    };
    expect(await reply({ access: "preview", reason: "free", notice: "2027-01-01" })).toMatchObject({ notice: "2027-01-01", noticeHidden: false });
    expect(await reply({ access: "preview", reason: "free", notice: "2027-01-01", noticeHidden: true })).toMatchObject({ noticeHidden: true });
    expect(await reply({ access: "preview", reason: "free" })).not.toHaveProperty("notice");
  });

  it("saves a dismissal on the account as the start day only, and a failed save is silent", async () => {
    const save = vi.spyOn(supabase!.auth, "updateUser").mockRejectedValue(new Error("offline"));
    try {
      expect(() => hideMeterNotice("2027-01-01")).not.toThrow();
      expect(save).toHaveBeenCalledWith({ data: { [NOTICE_HIDDEN]: "2027-01-01" } });
      await new Promise((r) => setTimeout(r, 0)); // an unhandled rejection would fail the run
    } finally { save.mockRestore(); }
  });

  it("draws it only for a signed-in free preview, as an ordinary section that links to Plans", () => {
    const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
    expect(read("../src/app.tsx")).toContain('{!embedded && email ? <MeterNotice email={email} start={pv?.reason === "free" ? pv.notice : undefined} saved={pv?.noticeHidden} /> : null}');
    const view = read("../src/meternotice.tsx");
    expect(view).toContain('href="#/plans"');
    expect(view).toContain('<h2 class="weekly-h" id="meter-notice-h">');
    expect(view).not.toMatch(/dialog|role="alert"|toast/);
  });

  it("names the limit and the day in plain words, with no pressure and no em dashes", () => {
    const said = [copy.noticeHeading("January 1"), copy.noticeLimit("January 1"), copy.noticeLead("January 1"), copy.NOTICE_STAYS, ...copy.NOTICE_FREE, copy.NOTICE_HIDE].join(" ");
    expect(copy.noticeHeading("January 1")).toContain("January 1");
    expect(copy.noticeLead("January 1")).toContain(`${copy.METER_SIZE} full grants each month`);
    expect(said).not.toMatch(/—|!|hurry|act now|don't miss|missed|last chance|limited time|running out|soon|upgrade/i);
  });
});

// No DOM library is installed, so this is the least of one that Preact needs to draw the notice and take a click.
class Node_ {
  childNodes: Node_[] = [];
  parentNode: Node_ | null = null;
  on: Record<string, (e: unknown) => void> = {};
  onclick = null; // Preact then listens for "click", as in a browser
  namespaceURI = "http://www.w3.org/1999/xhtml";
  constructor(public localName: string, public data = "") {}
  get nodeType() { return this.localName === "#text" ? 3 : 1; }
  get firstChild() { return this.childNodes[0] ?? null; }
  get nextSibling(): Node_ | null { return this.parentNode?.childNodes[this.parentNode.childNodes.indexOf(this) + 1] ?? null; }
  get textContent(): string { return this.data + this.childNodes.map((c) => c.textContent).join(""); }
  insertBefore(c: Node_, before: Node_ | null) {
    c.remove();
    c.parentNode = this;
    this.childNodes.splice(before ? this.childNodes.indexOf(before) : this.childNodes.length, 0, c);
    return c;
  }
  appendChild(c: Node_) { return this.insertBefore(c, null); }
  removeChild(c: Node_) { c.remove(); return c; }
  remove() { this.parentNode?.childNodes.splice(this.parentNode.childNodes.indexOf(this), 1); this.parentNode = null; }
  setAttribute() { /* */ }
  removeAttribute() { /* */ }
  addEventListener(type: string, fn: (e: unknown) => void) { this.on[type] = fn; }
  removeEventListener() { /* */ }
  focus() { /* */ }
  find(tag: string): Node_ | undefined { return this.localName === tag ? this : this.childNodes.map((c) => c.find(tag)).find(Boolean); }
}

describe("the drawn notice", () => {
  const seen: string[] = []; // what was on screen when focus moved
  const stubDocument = (page: Node_) => vi.stubGlobal("document", {
      createElement: (t: string) => new Node_(t),
      createElementNS: (_ns: string, t: string) => new Node_(t),
      createTextNode: (d: string) => new Node_("#text", d),
      getElementById: (id: string) => (id === "results" ? { focus: () => seen.push(page.textContent) } : null),
  });
  const into = (n: Node_) => n as unknown as Element;

  it("moves focus to the results, then hides for that account and day only", async () => {
    const page = new Node_("div");
    stubDocument(page);
    const save = vi.spyOn(supabase!.auth, "updateUser").mockRejectedValue(new Error("offline"));
    try {
      const draw = (email: string, start?: string, saved?: boolean) => act(() => { render(h(MeterNotice, { email, start, saved }), into(page)); });
      await draw("a@example.org", "2027-01-01");
      expect(page.textContent).toContain(copy.noticeHeading("January 1"));
      const button = page.find("button")!;
      await act(() => { button.on.click.call(button, { type: "click" }); });
      expect(seen).toHaveLength(1);
      expect(seen[0]).toContain(copy.NOTICE_HIDE); // focus left before the button went away
      expect(page.textContent).toBe("");
      expect(save).toHaveBeenCalledWith({ data: { [NOTICE_HIDDEN]: "2027-01-01" } });
      await draw("a@example.org", "2027-01-01");
      expect(page.textContent).toBe("");
      await draw("b@example.org", "2027-01-01");
      expect(page.textContent).toContain(copy.noticeHeading("January 1"));
      await draw("a@example.org", "2027-02-01");
      expect(page.textContent).toContain(copy.noticeHeading("February 1"));
      await draw("a@example.org");
      expect(page.textContent).toBe("");
      await draw("c@example.org", "2027-01-01", true); // hidden on another visit or device
      expect(page.textContent).toBe("");
      await act(() => { render(null, into(page)); });
    } finally {
      save.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it("keeps one line on the Plans view while the server sends the day, hidden notice or not", async () => {
    const matcher = new Node_("div"), plans = new Node_("div");
    stubDocument(matcher);
    const line = copy.noticeLimit("January 1");
    const draw = (start?: string, saved?: boolean) => act(() => { render(h(MeterNotice, { email: "a@example.org", start, saved }), into(matcher)); });
    try {
      await act(() => { render(h(PlansPage, {}), into(plans)); });
      expect(plans.textContent).not.toContain(line);
      await draw("2027-01-01");
      expect(plans.textContent).toContain(line);
      await draw("2027-01-01", true);
      expect(matcher.textContent).toBe("");
      expect(plans.textContent).toContain(line);
      await draw(); // the switch is off, the meter is on, or the plan is paid
      expect(plans.textContent).not.toContain(line);
      await draw("2027-01-01");
      await act(() => { render(null, into(matcher)); }); // signed out
      expect(plans.textContent).not.toContain(line);
    } finally {
      await act(() => { render(null, into(plans)); });
      vi.unstubAllGlobals();
    }
  });
});
