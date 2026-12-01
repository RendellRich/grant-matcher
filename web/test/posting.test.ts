// "Post your grant" (src/posting.ts, supabase/functions/post-grant, supabase/migrations/20261201120000_submissions.sql):
// validation, the honeypot, the rate limit, personal data, the host match, row level security, the approved-only export
// and the expired drop-off. Every funder and address here is invented.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PostedItem } from "../src/post";
import {
  exportApproved, hostsMatch, httpsHost, isLive, LIMITS, MAX_BODY, POSTED_LABEL, postedFor, RATE, rateVerdict, toScorerRec,
  validateSubmission, type SubmissionRow,
} from "../src/posting";
import { BLANK } from "../src/profile";
import { toProfile } from "../src/rank";
import { scoreFlorida } from "../src/score";

const NOW = new Date("2026-12-01T12:00:00");
const good = () => ({
  org_name: "Rivertown Community Fund", org_website: "https://www.rivertownfund.example.org", program_name: "Youth Reading Grants",
  funds: "Tutoring and literacy programs for children in grades K to 5 run by small nonprofits.", who_can_apply: "Small nonprofits with a budget under 1 million dollars.",
  org_types: ["501(c)(3) nonprofit"], states: ["FL"], counties: "Manatee, Sarasota", award_min: "5,000", award_max: "$25000", deadline: "2027-03-01", rolling: false,
  apply_url: "https://apply.rivertownfund.example.org/youth", support_kind: "grant", contact_email: "Grants.Team@Rivertownfund.example.org", agree: true, url_confirm: "",
});
const errorsOf = (over: Record<string, unknown>) => {
  const v = validateSubmission({ ...good(), ...over }, NOW);
  return v.ok || v.honeypot ? null : v.errors;
};
const row = (over: Partial<SubmissionRow> = {}): SubmissionRow => {
  const v = validateSubmission(good(), NOW);
  if (!v.ok) throw new Error("fixture");
  return { ...v.clean, id: "11111111-1111-4111-8111-111111111111", status: "approved", created_at: "2026-11-30T00:00:00Z", ip_hash: "abc", flags: ["host_mismatch"], reviewer_note: "ok", ...over };
};

describe("validation", () => {
  it("accepts a complete submission and cleans it", () => {
    const v = validateSubmission(good(), NOW);
    expect(v.ok).toBe(true);
    if (!v.ok || v.honeypot) return;
    expect(v.clean).toMatchObject({ award_min: 5000, award_max: 25000, deadline: "2027-03-01", rolling: false, contact_email: "grants.team@rivertownfund.example.org" });
    expect(v.flags).toEqual([]);
  });
  it("requires each public field and applies the length limits", () => {
    for (const k of ["org_name", "org_website", "program_name", "funds", "who_can_apply", "apply_url", "contact_email"]) expect(errorsOf({ [k]: "" })).toHaveProperty(k);
    expect(errorsOf({ funds: "Tutoring ".repeat(200) })).toHaveProperty("funds");
    expect(errorsOf({ org_name: "A".repeat(LIMITS.org_name[1] + 1) })).toHaveProperty("org_name");
    expect(errorsOf({ org_types: [] })).toHaveProperty("org_types");
    expect(errorsOf({ states: ["ZZ"] })).toHaveProperty("states");
    expect(errorsOf({ support_kind: "loan" })).toHaveProperty("support_kind");
    expect(errorsOf({ agree: false })).toHaveProperty("agree");
    expect(MAX_BODY).toBeLessThan(20_000);
  });
  it("needs a real deadline in the future, or rolling", () => {
    expect(errorsOf({ deadline: "" })).toHaveProperty("deadline");
    expect(errorsOf({ deadline: "2026-11-30" })).toHaveProperty("deadline");
    expect(errorsOf({ deadline: "2027-02-30" })).toHaveProperty("deadline");
    expect(errorsOf({ deadline: "" , rolling: true })).toBeNull();
    expect(errorsOf({ deadline: "2026-12-01" })).toBeNull();
  });
  it("checks award amounts", () => {
    expect(errorsOf({ award_min: "lots" })).toHaveProperty("award");
    expect(errorsOf({ award_min: "9000", award_max: "100" })).toHaveProperty("award");
    expect(errorsOf({ award_min: "", award_max: "" })).toBeNull();
  });
  it("strips control and direction-override characters", () => {
    const v = validateSubmission({ ...good(), program_name: "Youth‮ Reading\u0000 Grants" }, NOW);
    expect(v.ok && !v.honeypot && v.clean.program_name).toBe("Youth Reading Grants");
  });
});

describe("the honeypot", () => {
  it("drops a submission whose hidden field is filled, whatever else it says", () => {
    expect(validateSubmission({ ...good(), url_confirm: "https://spam.example" }, NOW)).toEqual({ ok: false, honeypot: true });
    expect(validateSubmission({ url_confirm: "x" }, NOW)).toEqual({ ok: false, honeypot: true });
  });
});

describe("the rate limit", () => {
  it("allows a few an hour and a day per caller, and a cap for the site", () => {
    expect(rateVerdict({ ipHour: 0, ipDay: 0, siteDay: 0 })).toBe("ok");
    expect(rateVerdict({ ipHour: RATE.perIpHour - 1, ipDay: 1, siteDay: 1 })).toBe("ok");
    expect(rateVerdict({ ipHour: RATE.perIpHour, ipDay: 2, siteDay: 2 })).toBe("ip");
    expect(rateVerdict({ ipHour: 0, ipDay: RATE.perIpDay, siteDay: 2 })).toBe("ip");
    expect(rateVerdict({ ipHour: 0, ipDay: 0, siteDay: RATE.siteDay })).toBe("site");
  });
  it("is enforced in the function before anything is stored, and never sends email", () => {
    const fn = readFileSync(new URL("../../supabase/functions/post-grant/index.ts", import.meta.url), "utf8");
    expect(fn.indexOf("rateVerdict(")).toBeGreaterThan(0);
    expect(fn.indexOf("rateVerdict(")).toBeLessThan(fn.indexOf('"insert_submission"'));
    expect(fn).toMatch(/429/);
    for (const f of ["../../supabase/functions/post-grant/index.ts", "../scripts/review-submissions.ts", "../src/posting.ts", "../src/post.tsx"]) {
      expect(readFileSync(new URL(f, import.meta.url), "utf8")).not.toMatch(/smtp|sendgrid|resend|mailgun|postmark|nodemailer|auth\/v1\/(otp|magiclink|invite|recover|admin)|mailto:/i);
    }
  });
});

describe("personal data in public fields", () => {
  it("refuses emails, phone numbers, named contacts, street addresses and web addresses", () => {
    expect(errorsOf({ funds: "Tutoring for children. Email jane@rivertownfund.example.org to learn more." })).toHaveProperty("funds");
    expect(errorsOf({ funds: "Tutoring for children. Call 941-555-0142 for details on the program." })).toHaveProperty("funds");
    expect(errorsOf({ who_can_apply: "Small nonprofits. Contact Janet Whitfield for the form." })).toHaveProperty("who_can_apply");
    expect(errorsOf({ funds: "Tutoring for children, mailed to 123 Main Street in town for everyone." })).toHaveProperty("funds");
    expect(errorsOf({ funds: "Tutoring for children. Details at www.rivertownfund.example.org today." })).toHaveProperty("funds");
    expect(errorsOf({ org_name: "Reach us: info@rivertownfund.example.org" })).toHaveProperty("org_name");
  });
  it("catches an address written out, and a link in the organization name", () => {
    expect(errorsOf({ funds: "Tutoring for children. Write to jane (at) fund (dot) org for details." })).toHaveProperty("funds");
    expect(errorsOf({ funds: "Tutoring for children. Details at fund dot org for everyone." })).toHaveProperty("funds");
    expect(errorsOf({ org_name: "Best loans spam.com visit now" })).toHaveProperty("org_name");
  });
  it("lets ordinary text through, and keeps the contact email out of every public field", () => {
    expect(errorsOf({ funds: "Funds tutoring and literacy programs. Contact us through our website for questions about the program." })).toBeNull();
    expect(errorsOf({ contact_email: "not an email" })).toHaveProperty("contact_email");
  });
});

describe("the apply link's host", () => {
  it("matches the organization's own site, www or subdomain aside", () => {
    expect(hostsMatch("https://www.fund.example.org", "https://fund.example.org/apply")).toBe(true);
    expect(hostsMatch("https://fund.example.org", "https://apply.fund.example.org/x")).toBe(true);
    expect(hostsMatch("https://fund.example.org", "https://forms.other.example.com/x")).toBe(false);
    expect(hostsMatch("https://fund.example.org", "https://notfund.example.org/x")).toBe(false);
  });
  it("flags a mismatch for review instead of refusing it", () => {
    const v = validateSubmission({ ...good(), apply_url: "https://forms.thirdparty.example.com/x" }, NOW);
    expect(v.ok && !v.honeypot && v.flags).toEqual(["host_mismatch"]);
  });
  it("does not trust a shared host: only an identical host matches there", () => {
    expect(hostsMatch("https://github.io", "https://evil.github.io/x")).toBe(false);
    expect(hostsMatch("https://com.au", "https://x.com.au/")).toBe(false);
    expect(hostsMatch("https://fund.github.io", "https://fund.github.io/apply")).toBe(true);
  });
  it("refuses links that are not plain https web addresses", () => {
    for (const u of ["javascript:alert(1)", "http://fund.example.org/a", "https://user:pw@fund.example.org/", "https://localhost/a", "https://10.0.0.1/a", "https://fund.example.org:8443/a", "data:text/html,hi", "ftp://fund.example.org"]) {
      expect(httpsHost(u)).toBeNull();
      expect(errorsOf({ apply_url: u })).toHaveProperty("apply_url");
    }
    expect(httpsHost("https://Fund.Example.org./x")).toBe("fund.example.org");
  });
});

describe("row level security", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20261201120000_submissions.sql", import.meta.url), "utf8")
    .replace(/--.*$/gm, "").replace(/\s+/g, " ").toLowerCase();
  it("turns it on and takes every privilege from the browser roles", () => {
    expect(sql).toContain("alter table public.submissions enable row level security");
    expect(sql).toMatch(/revoke all on public\.submissions from public, anon, authenticated/);
    expect(sql).toMatch(/revoke execute on function public\.insert_submission\(jsonb, text\) from public, anon, authenticated/);
    expect(sql).toContain("to service_role");
    expect(sql).toContain("pg_advisory_xact_lock");
  });
  it("adds no policy and grants nothing, so there is no anon or authenticated select or insert", () => {
    expect(sql).not.toMatch(/create policy/);
    expect(sql).not.toMatch(/\bgrant\s+(all|select|insert|update|delete|usage)/);
    expect(sql.match(/\bgrant\s+execute[^;]*;/g)).toEqual(["grant execute on function public.insert_submission(jsonb, text) to service_role;", "grant execute on function public.insert_removal_request(jsonb, text) to service_role;"]);
    expect(sql).not.toMatch(/disable row level security/);
  });
  it("keeps the status values, the review columns and the private columns", () => {
    expect(sql).toContain("check (status in ('pending', 'approved', 'rejected'))");
    for (const c of ["reviewed_at timestamptz", "reviewer_note text", "contact_email text", "ip_hash text"]) expect(sql).toContain(c);
    expect(sql).toMatch(/status text not null default 'pending'/);
  });
});

describe("the approved list", () => {
  it("exports approved rows only, with no private field", () => {
    const out = exportApproved([row({ id: "a" }), row({ id: "b", status: "pending" }), row({ id: "c", status: "rejected" })], NOW);
    expect(out.map((r) => r.id)).toEqual(["a"]);
    const text = JSON.stringify(out);
    for (const secret of ["contact_email", "grants.team@", "ip_hash", "abc", "flags", "host_mismatch", "reviewer_note", "status"]) expect(text).not.toContain(secret);
  });
  it("drops a posting the day after its deadline, and keeps rolling ones", () => {
    const rows = [row({ id: "past", deadline: "2026-11-30" }), row({ id: "today", deadline: "2026-12-01" }), row({ id: "later", deadline: "2027-01-05" }), row({ id: "roll", deadline: null, rolling: true })];
    expect(exportApproved(rows, NOW).map((r) => r.id).sort()).toEqual(["later", "roll", "today"]);
    expect(isLive({ deadline: "2026-12-01", rolling: false }, new Date("2026-12-02T08:00:00"))).toBe(false);
    // The page filters again when it loads, so a stale file can't show an expired posting.
    const posted = exportApproved(rows, NOW);
    expect(postedFor(posted, "FL", new Date("2027-01-06T08:00:00")).map((r) => r.id)).toEqual(["roll"]);
    expect(postedFor(posted, "NY", NOW)).toEqual([]);
  });
});

describe("scoring and the card", () => {
  const rec = exportApproved([row({ id: "a" })], NOW)[0];
  const profile = (mission: string) => toProfile({ ...BLANK, mission, keywords: "literacy, tutoring", state: "FL", cities: "Manatee" }, NOW);
  it("uses the open-call scorer, so a matching mission ranks above an unrelated one", () => {
    const fit = scoreFlorida([toScorerRec(rec)], profile("Free literacy tutoring for children"), null, false, ["manatee"])[0];
    const off = scoreFlorida([toScorerRec(rec)], toProfile({ ...BLANK, mission: "Rescue and rehome senior dogs", keywords: "dogs, rescue", state: "FL" }, NOW), null)[0];
    expect(fit.score).toBeGreaterThan(off.score);
    expect(fit.matched.length).toBeGreaterThan(0);
  });
  it("labels every card as posted by the funder and escapes what the funder wrote", () => {
    const evil = { ...rec, funds: "<script>alert(1)</script> Tutoring and literacy for children in town.", apply_url: "javascript:alert(1)", org_website: "https://fund.example.org" };
    const scored = scoreFlorida([toScorerRec(evil)], profile("literacy"), null)[0];
    const json = JSON.stringify(PostedItem({ rec: evil, scored }));
    expect(json).toContain(POSTED_LABEL);
    expect(json).not.toContain("javascript:");
    expect(json).toContain("https://fund.example.org");
    expect(json).not.toContain("dangerouslySetInnerHTML");
    expect(json).toContain("nofollow");
  });
  it("uses no em dash in anything a visitor reads", () => {
    for (const f of ["../src/post.tsx", "../src/posting.ts"]) {
      const body = readFileSync(new URL(f, import.meta.url), "utf8").split("\n").filter((l) => !l.trim().startsWith("//") && !l.trim().startsWith("*") && !l.trim().startsWith("/**"));
      expect(body.join("\n")).not.toContain("—");
    }
  });
});

describe("the post-grant function", () => {
  const body = (over: Record<string, unknown> = {}) => JSON.stringify({ ...good(), deadline: new Date(Date.now() + 60 * 864e5).toISOString().slice(0, 10), ...over });
  async function run(over: Record<string, unknown>, counts: number[], origin = "http://localhost:5173") {
    (globalThis as { Deno?: unknown }).Deno = { env: { get: (k: string) => ({ SUPABASE_URL: "https://x.example", SUPABASE_SERVICE_ROLE_KEY: "svc", ALLOWED_ORIGINS: "http://localhost:5173", POST_IP_SALT: "salt" } as Record<string, string>)[k] }, serve: () => undefined };
    const calls: { url: string; method?: string }[] = [];
    const insertVerdict = over.__verdict ?? "ok"; delete over.__verdict;
    let n = 0;
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      calls.push({ url: String(url), method: init?.method });
      if (init?.method === "POST") return new Response(JSON.stringify(insertVerdict), { status: 200 });
      return new Response("[]", { status: 206, headers: { "content-range": `0-0/${counts[n++] ?? 0}` } });
    }) as typeof fetch;
    const { handle } = await import("../../supabase/functions/post-grant/index");
    const res = await handle(new Request("https://x.example/functions/v1/post-grant", { method: "POST", headers: { origin, "x-forwarded-for": "203.0.113.9" }, body: body(over) }));
    return { res, inserted: calls.some((c) => c.method === "POST") };
  }
  it("stores a good submission once, as pending by default", async () => {
    const { res, inserted } = await run({}, [0, 0, 0]);
    expect(res.status).toBe(200);
    expect(inserted).toBe(true);
  });
  it("answers a bot's honeypot with success and stores nothing", async () => {
    const { res, inserted } = await run({ url_confirm: "x" }, [0, 0, 0]);
    expect(res.status).toBe(200);
    expect(inserted).toBe(false);
  });
  it("refuses with 429 when the caller or the site is over the limit, and stores nothing", async () => {
    for (const counts of [[RATE.perIpHour, 0, 0], [0, RATE.perIpDay, 0], [0, 0, RATE.siteDay]]) {
      const { res, inserted } = await run({}, counts);
      expect(res.status).toBe(429);
      expect(inserted).toBe(false);
    }
  });
  it("refuses with 429 when the locked insert says the caller or site is over the limit (a burst past the early counts)", async () => {
    for (const v of ["ip", "site"]) expect((await run({ __verdict: v }, [0, 0, 0])).res.status).toBe(429);
    expect((await run({ __verdict: "dup" }, [0, 0, 0])).res.status).toBe(200);
  });
  it("refuses personal data with 400 and a message, and an unknown origin with 403", async () => {
    const bad = await run({ funds: "Tutoring for children. Email jane@rivertownfund.example.org to learn more." }, [0, 0, 0]);
    expect(bad.res.status).toBe(400);
    expect(bad.inserted).toBe(false);
    expect(((await bad.res.json()) as { errors: Record<string, string> }).errors).toHaveProperty("funds");
    expect((await run({}, [0, 0, 0], "https://evil.example")).res.status).toBe(403);
  });
});
