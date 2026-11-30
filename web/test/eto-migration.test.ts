// Guards the ETO sign-in migration's access rules by reading its SQL text. It does not run on Postgres: it can't prove
// what the database does, only that the statements that lock the tables and the function down are still written.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const sql = readFileSync(new URL("../../supabase/migrations/20261129120000_eto_signin.sql", import.meta.url), "utf8");

// Comments out, a function body kept whole (it holds semicolons), whitespace and case normalized.
const norm = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();
const body = (sql.match(/\$\$([\s\S]*?)\$\$/) ?? [])[1] ?? "";
const statements = sql
  .replace(/--.*$/gm, "")
  .replace(/\$\$[\s\S]*?\$\$/, "$$BODY$$")
  .split(";")
  .map(norm)
  .filter(Boolean);
const has = (re: RegExp) => statements.some((s) => re.test(s));
// "from anon, authenticated" or "to authenticated": the roles named after from/to, as a list.
const roles = (s: string, word: "from" | "to") => (s.match(new RegExp(`\\b${word} ([a-z_, ]+)$`))?.[1] ?? "").split(",").map((r) => r.trim());

describe.each(["eto_jti", "eto_access"])("table %s", (table) => {
  const t = `public.${table}`;
  it("is created, with row level security on", () => {
    expect(has(new RegExp(`^create table ${t} \\(`))).toBe(true);
    expect(has(new RegExp(`^alter table ${t} enable row level security$`))).toBe(true);
  });
  it("has no policy, so the browser roles can read and write nothing", () => {
    expect(statements.filter((s) => /\bpolicy\b/.test(s))).toEqual([]);
  });
  it("has every privilege revoked from anon and authenticated, and none granted", () => {
    const revoke = statements.find((s) => s.startsWith("revoke") && new RegExp(`\\bon ${t} from\\b`).test(s));
    expect(revoke).toMatch(/^revoke all on /);
    expect(roles(revoke ?? "", "from").sort()).toEqual(["anon", "authenticated"]);
    expect(statements.filter((s) => s.startsWith("grant") && s.includes(t))).toEqual([]);
  });
});

describe("record_search", () => {
  const header = statements.find((s) => s.startsWith("create or replace function public.record_search(")) ?? "";
  it("stays a security definer with an empty search path", () => {
    expect(header).toContain("returns jsonb");
    expect(header).toMatch(/\bsecurity definer\b/);
    expect(header).toContain("set search_path = ''");
  });
  it("is callable by signed-in people only", () => {
    const revoke = statements.find((s) => s.startsWith("revoke execute on function public.record_search(text)")) ?? "";
    expect(roles(revoke, "from").sort()).toEqual(["anon", "public"]);
    const grants = statements.filter((s) => s.startsWith("grant execute on function public.record_search(text)"));
    expect(grants).toHaveLength(1);
    expect(roles(grants[0]!, "to")).toEqual(["authenticated"]);
  });
  it("says full for a paid plan or an unexpired ETO row, and nothing else", () => {
    const b = norm(body);
    expect(b).toMatch(/paid := acct\.plan in \('pro', 'consultant'\) and acct\.status in \('active', 'trialing', 'past_due'\);/);
    expect(b).toMatch(/eto := exists \(select 1 from public\.eto_access where owner = acct\.owner and expires_at > now\(\)\);/);
    expect(b).toContain("'full', paid or eto");
    expect(b.match(/'full'/g)).toHaveLength(2); // the signed-out answer says false; the real one says paid or eto
    expect(b).toContain("jsonb_build_object('full', false, 'reason', 'signed_out')");
  });
  it("never writes to accounts, so the plan is unchanged", () => {
    expect(norm(body)).not.toMatch(/\b(update|delete from)\b|insert into public\.accounts/);
  });
});
