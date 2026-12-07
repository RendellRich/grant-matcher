// Post your grant, second round: the takedown path, removal requests, the caller key behind the proxy, static checks on the
// migration's SQL (nothing runs it before it is applied), the export's second gate and the extra scrub rules.
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { PostedView } from "../src/post";
import { DECISIONS, exportApproved, ipKey, POSTED_LABEL, RATE, validateRemoval, validateSubmission, type SubmissionRow } from "../src/posting";

const NOW = new Date("2026-12-01T12:00:00");
const good = () => ({
  org_name: "Rivertown Community Fund", org_website: "https://www.rivertownfund.example.org", program_name: "Youth Reading Grants",
  funds: "Tutoring and literacy programs for children in grades K to 5 run by small nonprofits.", who_can_apply: "Small nonprofits with a budget under 1 million dollars.",
  org_types: ["501(c)(3) nonprofit"], states: ["FL"], counties: "", award_min: "5000", award_max: "25000", deadline: "2027-03-01", rolling: false,
  apply_url: "https://apply.rivertownfund.example.org/youth", support_kind: "grant", contact_email: "team@rivertownfund.example.org", agree: true, url_confirm: "",
});
const errorsOf = (over: Record<string, unknown>) => { const v = validateSubmission({ ...good(), ...over }, NOW); return v.ok || v.honeypot ? null : v.errors; };
const row = (over: Partial<SubmissionRow> = {}): SubmissionRow => {
  const v = validateSubmission(good(), NOW);
  if (!v.ok) throw new Error("fixture");
  return { ...v.clean, id: "11111111-1111-4111-8111-111111111111", status: "approved", created_at: "2026-11-30T00:00:00Z", ...over };
};

describe("taking an approved posting down", () => {
  it("lets `remove` act on approved rows only, and approve or reject on pending rows only", () => {
    expect(DECISIONS.remove).toMatchObject({ from: "approved", to: "rejected" });
    expect(DECISIONS.approve).toMatchObject({ from: "pending", to: "approved" });
    expect(DECISIONS.reject).toMatchObject({ from: "pending", to: "rejected" });
  });
  it("is wired into the review script, which also lists approved postings and removal requests", () => {
    const cli = readFileSync(new URL("../scripts/review-submissions.ts", import.meta.url), "utf8");
    for (const c of ['"list-approved"', '"remove"', '"list-removals"', '"removal-done"', "DECISIONS[cmd]", "status=eq.${from}"]) expect(cli).toContain(c);
  });
  it("drops a removed posting from the next export", () => {
    expect(exportApproved([row({ id: "a" }), row({ id: "b", status: "rejected" })], NOW).map((r) => r.id)).toEqual(["a"]);
  });
  it("clears contact emails and caller hashes at 90 days, and the rules page says so", () => {
    const sql = readFileSync(new URL("../../supabase/migrations/20261202120000_funnel_retention.sql", import.meta.url), "utf8");
    expect(sql).toContain("set contact_email = null where contact_email is not null and reviewed_at < now() - interval '90 days'");
    expect(sql).toContain("set ip_hash = '' where ip_hash <> '' and created_at < now() - interval '90 days'");
    const page = readFileSync(new URL("../src/post.tsx", import.meta.url), "utf8");
    expect(page).toContain("The hash is cleared 90 days after you send it");
    expect(page).toContain("Request removal of a posting");
    expect(page).not.toMatch(/GitHub page/);
  });
});

describe("removal requests", () => {
  const ask = (over: Record<string, unknown> = {}) => ({ program_name: "Youth Reading Grants", org_website: "https://fund.example.org", apply_url: "https://fund.example.org/apply", contact_email: "Team@Fund.Example.org", reason: "Closed.", agree: true, url_confirm: "", ...over });
  it("accepts a complete request and cleans it", () => {
    const v = validateRemoval(ask());
    expect(v.ok && v.clean.contact_email).toBe("team@fund.example.org");
  });
  it("needs the posting's name, https links, a contact address and the funder's confirmation", () => {
    for (const k of ["program_name", "org_website", "apply_url", "contact_email", "agree"]) {
      const v = validateRemoval(ask({ [k]: k === "agree" ? false : "" }));
      expect(!v.ok && !v.honeypot && Object.keys(v.errors)).toContain(k);
    }
    expect(validateRemoval(ask({ apply_url: "javascript:alert(1)" })).ok).toBe(false);
    expect(validateRemoval(ask({ url_confirm: "x" }))).toEqual({ ok: false, honeypot: true });
  });
});

describe("the caller key", () => {
  it("keeps an IPv4 address and takes an IPv6 address by its /64", () => {
    expect(ipKey("203.0.113.9")).toBe("203.0.113.9");
    expect(ipKey("::ffff:203.0.113.9")).toBe("203.0.113.9");
    const a = ipKey("2001:db8:abcd:12:1:2:3:4"), b = ipKey("2001:0DB8:abcd:0012:ffff::1");
    expect(a).toBe("2001:0db8:abcd:0012::/64");
    expect(b).toBe(a);
    expect(ipKey("2001:db8:abcd:13::1")).not.toBe(a);
    expect(ipKey("::1")).toBe("0000:0000:0000:0000::/64");
  });
  it("returns nothing for what is not an address, so nobody is pooled under one key", () => {
    for (const bad of [undefined, null, "", "unknown", "999.1.1.1", "1.2.3", "a:b:c", "2001:db8::1::2", "<script>"]) expect(ipKey(bad as string)).toBeNull();
  });
});

describe("the post-grant function behind a proxy", () => {
  async function call(headers: Record<string, string>, bodyOver: Record<string, unknown> = {}) {
    (globalThis as { Deno?: unknown }).Deno = { env: { get: (k: string) => ({ SUPABASE_URL: "https://x.example", SUPABASE_SERVICE_ROLE_KEY: "svc", ALLOWED_ORIGINS: "https://rendellrich.github.io", POST_IP_SALT: "salt" } as Record<string, string>)[k] }, serve: () => undefined };
    const seen: { url: string; method?: string; body?: string }[] = [];
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      seen.push({ url: String(url), method: init?.method, body: init?.body as string | undefined });
      return init?.method === "POST" ? new Response('"ok"', { status: 200 }) : new Response("[]", { status: 206, headers: { "content-range": "0-0/0" } });
    }) as typeof fetch;
    const { handle } = await import("../../supabase/functions/post-grant/index");
    const deadline = new Date(Date.now() + 60 * 864e5).toISOString().slice(0, 10);
    const res = await handle(new Request("https://x.example/functions/v1/post-grant", { method: "POST", headers: { origin: "https://rendellrich.github.io", ...headers }, body: JSON.stringify({ ...good(), deadline, ...bodyOver }) }));
    return { res, seen, hash: seen.find((s) => s.url.includes("ip_hash=eq."))?.url.match(/ip_hash=eq\.([0-9a-f]+)/)?.[1] };
  }
  it("refuses, and stores nothing, when no client address header is present", async () => {
    const { res, seen } = await call({});
    expect(res.status).toBe(503);
    expect(seen.some((s) => s.method === "POST")).toBe(false);
  });
  it("uses the last x-forwarded-for entry, not one the caller wrote", async () => {
    const a = await call({ "x-forwarded-for": "6.6.6.6, 203.0.113.9" });
    const b = await call({ "x-forwarded-for": "7.7.7.7, 203.0.113.9" });
    const c = await call({ "x-forwarded-for": "6.6.6.6, 203.0.113.10" });
    expect(a.hash).toBeTruthy();
    expect(a.hash).toBe(b.hash);
    expect(c.hash).not.toBe(a.hash);
  });
  it("keys an IPv6 caller by its /64", async () => {
    const a = await call({ "cf-connecting-ip": "2001:db8:abcd:12::1" });
    const b = await call({ "cf-connecting-ip": "2001:db8:abcd:12:aaaa:bbbb:cccc:dddd" });
    const c = await call({ "cf-connecting-ip": "2001:db8:abcd:99::1" });
    expect(a.hash).toBe(b.hash);
    expect(c.hash).not.toBe(a.hash);
  });
  it("refuses a localhost origin unless ALLOWED_ORIGINS lists it", async () => {
    const r = await call({ "cf-connecting-ip": "203.0.113.9", origin: "http://localhost:5173" });
    expect(r.res.status).toBe(403);
  });
  it("allows the new address by default, next to github.io", async () => {
    vi.resetModules();
    (globalThis as { Deno?: unknown }).Deno = { env: { get: (k: string) => ({ SUPABASE_URL: "https://x.example", SUPABASE_SERVICE_ROLE_KEY: "svc", POST_IP_SALT: "salt" } as Record<string, string>)[k] }, serve: () => undefined };
    const { handle } = await import("../../supabase/functions/post-grant/index");
    for (const o of ["https://grantmatcher.solutionsbyrich.com", "https://rendellrich.github.io"]) {
      const pre = await handle(new Request("https://x.example/functions/v1/post-grant", { method: "OPTIONS", headers: { origin: o } }));
      expect(pre.headers.get("access-control-allow-origin")).toBe(o);
    }
    const unknown = await handle(new Request("https://x.example/functions/v1/post-grant", { method: "OPTIONS", headers: { origin: "https://evil.example" } }));
    expect(unknown.headers.get("access-control-allow-origin")).toBe("https://grantmatcher.solutionsbyrich.com"); // the first allowed one
    const refused = await handle(new Request("https://x.example/functions/v1/post-grant", { method: "POST", headers: { origin: "https://evil.example" }, body: "{}" }));
    expect(refused.status).toBe(403);
  });
  it("stores a removal request through its own locked function and table, with its own site cap", async () => {
    const r = await call({ "cf-connecting-ip": "203.0.113.9" }, { kind: "removal", program_name: "Youth Reading Grants", contact_email: "team@fund.example.org", reason: "Closed", agree: true });
    expect(r.res.status).toBe(200);
    expect(r.seen.some((s) => s.url.includes("/rpc/insert_removal_request") && s.method === "POST")).toBe(true);
    expect(r.seen.some((s) => s.url.includes("/rest/v1/removal_requests?"))).toBe(true);
    expect(RATE.removalSiteDay).toBeGreaterThanOrEqual(RATE.siteDay); // postings can't crowd out a takedown request
  });
});

describe("the second round of audit fixes", () => {
  it("exports the validator's cleaned fields, and holds back a row with entries the validator would drop", () => {
    const dirty = row({ id: "d", funds: "Tutoring and literacy programs for children‮ in grades K to 5.​", support_kind: " grant " as never, states: ["oh" as never] });
    const out = exportApproved([dirty], NOW);
    expect(out).toHaveLength(1);
    expect(out[0].funds).not.toMatch(/[‮​]/);
    expect(out[0]).toMatchObject({ support_kind: "grant", states: ["OH"] });
    expect(exportApproved([row({ id: "j", org_types: ["501(c)(3) nonprofit", "<img src=x onerror=alert(1)>"] })], NOW)).toEqual([]);
    expect(exportApproved([row({ id: "k", states: ["FL", "ZZ"] })], NOW)).toEqual([]);
  });
  it("returns no key, and does not throw, for an over-long IPv6 address with ::", () => {
    expect(ipKey("1:2:3:4:5:6:7::8:9")).toBeNull();
    expect(ipKey("1:2:3:4:5:6:7::")).toBe("0001:0002:0003:0004::/64");
  });
  it("keeps a removed posting: the note, the dup check and prune", () => {
    expect(DECISIONS.remove.notePrefix).toBe("removed: ");
    const sql = readFileSync(new URL("../../supabase/migrations/20261201120000_submissions.sql", import.meta.url), "utf8").replace(/\s+/g, " ").toLowerCase();
    expect(sql).toContain("status = 'rejected' and reviewer_note like 'removed:%'");
    const cli = readFileSync(new URL("../scripts/review-submissions.ts", import.meta.url), "utf8");
    expect(cli).toContain("reviewer_note.not.like.removed:*");
    expect(cli).toContain("email domain does not match the site");
    expect(cli).toContain('["removal_requests", `status=eq.pending&created_at=lt.');
  });
});

describe("static checks on the migration's SQL", () => {
  const raw = readFileSync(new URL("../../supabase/migrations/20261201120000_submissions.sql", import.meta.url), "utf8").replace(/--.*$/gm, "");
  const sql = raw.replace(/\s+/g, " ").toLowerCase();
  const bodies = [...sql.matchAll(/create function public\.(\w+)\(.*?\$\$(.*?)\$\$;/g)].map((m) => ({ name: m[1], text: m[2], head: m[0] }));
  it("defines both insert functions", () => expect(bodies.map((b) => b.name).sort()).toEqual(["insert_removal_request", "insert_submission"]));
  for (const name of ["insert_submission", "insert_removal_request"]) {
    const f = () => bodies.find((b) => b.name === name)!;
    it(`${name} is security definer with an empty search_path`, () => {
      expect(f().head).toContain("security definer");
      expect(f().head).toContain("set search_path = ''");
    });
    it(`${name} takes its lock before the first count`, () => {
      const lock = f().text.indexOf("pg_advisory_xact_lock"), first = f().text.indexOf("count(*)");
      expect(lock).toBeGreaterThanOrEqual(0);
      expect(lock).toBeLessThan(first);
    });
    it(`${name} is not granted to anon or authenticated, only to the service role`, () => {
      expect(sql).toContain(`revoke execute on function public.${name}(jsonb, text) from public, anon, authenticated`);
      expect(sql).toContain(`grant execute on function public.${name}(jsonb, text) to service_role`);
      expect(sql).not.toMatch(new RegExp(`grant execute on function public\\.${name}[^;]* to [^;]*(anon|authenticated|public)`));
    });
  }
  it("names every table with its schema", () => {
    const code = sql.split(";").filter((st) => !/^\s*(revoke|grant)\b/.test(st)).join(";");
    expect(code.match(/\b(?:from|into|join|update|table|on)\s+(?!public\.|\(|delete\b|each\b|conflict\b)[a-z_]+/g) ?? []).toEqual([]);
  });
  it("turns row level security on for both tables and revokes browser access", () => {
    for (const t of ["submissions", "removal_requests"]) {
      expect(sql).toContain(`alter table public.${t} enable row level security`);
      expect(sql).toContain(`revoke all on public.${t} from public, anon, authenticated`);
    }
  });
});

describe("the export's second gate", () => {
  it("holds back an approved row that no longer passes the public-field rules, and ignores the cleared private fields", () => {
    const bad = row({ id: "bad", funds: "Tutoring for children. Email jane@fund.example.org to learn more about us." });
    const old = row({ id: "old", contact_email: "cleared", ip_hash: "" });
    expect(exportApproved([bad, old], NOW).map((r) => r.id)).toEqual(["old"]);
  });
});

describe("more scrub rules", () => {
  it("refuses a phone number spelled out, and a web address on a newer ending", () => {
    expect(errorsOf({ funds: "Tutoring for children. Call 9 4 1 5 5 5 0 1 4 2 for details on the program." })).toHaveProperty("funds");
    expect(errorsOf({ funds: "Tutoring for children. Details at rivertown.foundation for everyone who asks." })).toHaveProperty("funds");
    expect(errorsOf({ funds: "Tutoring for children in grades 1 2 and 3, with awards from $5,000 to $25,000 each year." })).toBeNull();
  });
});

describe("the tab note", () => {
  it("says the funders posted these, and leaves the label to the cards", () => {
    const note = JSON.stringify(PostedView({ list: [] }));
    expect(note).toContain("posted these themselves");
    expect(note).not.toContain(POSTED_LABEL);
  });
});
