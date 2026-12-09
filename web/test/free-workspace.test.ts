// Free accounts save one profile and shortlist (supabase/migrations/20261208120000_free_workspace.sql). The migration is read
// as text, never run, like the other migration tests here: what each function says, and that it replaces the latest definition.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const DIR = new URL("../../supabase/migrations/", import.meta.url);
const ALL = readdirSync(DIR).filter((f) => f.endsWith(".sql")).sort();
const NEW = "20261208120000_free_workspace.sql";
const MONTHLY = "20261209120000_clean_lapsed_monthly.sql"; // redefines clean_lapsed after NEW; the only later migration
const sql = (f: string) => readFileSync(new URL(f, DIR), "utf8");
const text = sql(NEW);

/** A function's definition in one file, from its signature to the end of its body. */
function fn(src: string, name: string): string {
  const at = src.search(new RegExp(`create (?:or replace )?function ${name.replace(".", "\\.")}\\(`));
  if (at < 0) return "";
  return src.slice(at, src.indexOf("\n$$;", at) + 4);
}
/** The files that define a function, in the order they run. */
const definers = (name: string) => ALL.filter((f) => fn(sql(f), name));
/** The signature line: the name and its arguments. */
const signature = (def: string) => /function [\w.]+\([^)]*\)/.exec(def)?.[0];

describe("the free workspace migration", () => {
  it("is a new file, after every migration it changes, and leaves the applied ones alone", () => {
    expect(ALL.slice(-2)).toEqual([NEW, MONTHLY]);
    expect(sql("20261120140000_saved_workspace.sql")).toContain("Saving to your account comes with Pro."); // the original, untouched
    expect(sql("20261120180000_client_profiles.sql")).toContain("Saving to your account comes with Pro.");
  });

  it("replaces the latest definition of each function it changes, with the same arguments", () => {
    for (const name of ["private.workspace_profile", "public.my_workspace", "public.set_sync", "public.rename_client", "public.delete_client", "private.clean_lapsed"]) {
      const files = definers(name);
      // clean_lapsed is replaced once more, by MONTHLY; every other function's latest definition is still NEW.
      expect(files[files.length - 1], name).toBe(name === "private.clean_lapsed" ? MONTHLY : NEW);
      const before = files[files.indexOf(NEW) - 1];
      expect(signature(fn(text, name)), name).toBe(signature(fn(sql(before), name)));
      expect(fn(text, name), name).toMatch(/^create or replace function/);
    }
  });

  it("lets any account save, with no Pro check left in the path a save takes", () => {
    const wp = fn(text, "private.workspace_profile");
    expect(wp).not.toMatch(/comes with Pro/);
    expect(wp).toContain("if not private.saving_on(acct) then return null; end if;");
    for (const name of ["public.save_profile", "public.save_shortlist"]) {
      const files = definers(name);
      const latest = fn(sql(files[files.length - 1]), name);
      expect(latest, name).toContain("private.workspace_profile((select auth.uid()), p_id)");
      expect(latest, name).not.toMatch(/private\.paid|comes with Pro/);
    }
  });

  it("keeps saving off for free accounts until they turn it on, and paid accounts as they were", () => {
    expect(text).toContain("add column if not exists free_sync_on boolean not null default false;");
    expect(text).not.toMatch(/alter column sync_on|\bsync_on boolean/); // the paid default (true) is untouched
    expect(fn(text, "private.saving_on")).toContain("case when private.paid(a.plan, a.status) then a.sync_on else a.free_sync_on end");
    expect(fn(text, "public.my_workspace")).toContain("'on', private.saving_on(a)");
    expect(fn(text, "public.set_sync")).toContain("set sync_on = p_on, free_sync_on = p_on");
    expect(fn(text, "public.my_workspace")).toContain("'free_saving', true"); // the page's sign that this is applied
  });

  it("turns saving off without deleting clients an account without clients can't see", () => {
    const off = fn(text, "public.set_sync");
    expect(off).toContain("acct := private.my_account();");
    // Every profile goes only with clients, or when there is just one.
    expect(off).toMatch(/if private\.has_clients\(acct\) or \(select count\(\*\) from public\.profiles where account_id = acct\.id\) <= 1 then\s+delete from public\.profiles where account_id = acct\.id;\s+else/);
    expect(off.match(/delete from public\.profiles/g)).toHaveLength(1);
    // Otherwise the first profile (by created_at, id, as everywhere) is emptied in place, so it stays first and no unseen
    // client becomes the one a re-enabled save opens.
    const rest = off.slice(off.indexOf("else"));
    expect(rest).toContain("select id into first_pid from public.profiles where account_id = acct.id order by created_at, id limit 1;");
    expect(rest).toContain("delete from public.shortlist_items where profile_id = first_pid;");
    expect(rest).toContain("delete from public.match_runs where profile_id = first_pid;");
    expect(rest).toMatch(/update public\.profiles set profile = '\{\}'::jsonb, vector = null, updated_at = now\(\),\s+shortlist_version = shortlist_version \+ 1, digest_on = false, digest_seen = null where id = first_pid;/);
    expect(rest).not.toMatch(/delete from public\.profiles/);
  });

  it("picks the first profile the same way everywhere, and empties only columns the earlier migrations made", () => {
    // Every live definition that picks "the first profile" orders by created_at, id (never updated_at, which emptying bumps).
    for (const name of ["private.workspace_profile", "public.my_workspace", "public.set_sync", "private.clean_lapsed"]) {
      const def = fn(text, name);
      expect(def, name).not.toMatch(/order by [\w.]*updated_at/);
      expect(def, name).toMatch(/order by (?:\(private\.has_clients\(a\) and x\.id = p_id\) desc, )?\w?\.?created_at, \w?\.?id/);
    }
    const all = ALL.map(sql).join("\n");
    for (const col of ["digest_on boolean", "digest_seen text[]", "shortlist_version bigint", "vector real[]", "created_at timestamptz"]) {
      expect(all, col).toMatch(new RegExp(`alter table public\\.profiles[^;]*add column ${col.replace(/[[\]]/g, "\\$&")}`));
    }
    expect(all).toMatch(/create table public\.match_runs \(\s*profile_id uuid/);
  });

  it("keeps more than one profile Consultant-only", () => {
    expect(fn(text, "private.has_clients")).toContain("private.paid(a.plan, a.status) and a.plan = 'consultant'");
    const wp = fn(text, "private.workspace_profile");
    expect(wp).toContain("if pid <> first_pid and not private.has_clients(acct) then raise exception 'Client profiles come with Consultant.'");
    const ws = fn(text, "public.my_workspace");
    expect(ws).toContain("limit case when private.has_clients(a) then null else 1 end"); // free and Pro list only the first
    expect(ws).toContain("order by (private.has_clients(a) and x.id = p_id) desc"); // and p_id opens another only with clients
    for (const name of ["public.rename_client", "public.delete_client"]) {
      expect(fn(text, name), name).toContain("if not private.has_clients(acct) then raise exception 'Client profiles come with Consultant.'");
    }
    // add_client is not redefined, so its latest definition still asks for a paid Consultant plan.
    const add = definers("public.add_client");
    expect(add).toEqual(["20261120180000_client_profiles.sql"]);
    expect(fn(sql(add[0]), "public.add_client")).toContain("if acct.plan <> 'consultant' then raise exception 'Client profiles come with Consultant.'");
    // The per-plan profile limit (one for free and Pro) stays as the accounts migration made it.
    expect(definers("private.profile_limit")).toEqual(["20261119120000_accounts.sql"]);
  });

  it("widens no email: the weekly email, reminders and the monthly note are not touched", () => {
    for (const name of ["public.set_reminders", "public.due_reminders", "public.take_digest", "public.save_digest", "public.my_digest",
      "public.set_monthly", "public.take_monthly", "public.save_client_digest", "private.free_reminder_cap"]) {
      expect(fn(text, name), name).toBe("");
    }
    expect(text).not.toMatch(/digest_on\s*=\s*true|remind_on\s*=\s*true|monthly_on\s*=\s*true/);
  });

  it("still clears what a lapsed account saved after a year, but keeps the one profile a free account chose to save", () => {
    const clean = fn(text, "private.clean_lapsed");
    expect(clean).toContain("a.plan = 'free' and a.plan_ended_at < now() - interval '1 year'");
    expect(clean).toContain("not (a.free_sync_on and p.id = (select f.id from public.profiles f where f.account_id = a.id order by f.created_at, f.id limit 1))");
    expect(clean).toContain("delete from public.reminders where account_id = any (ids);");
    expect(clean).toContain("digest_changed = null, remind_on = false");
    expect(text).toContain("revoke execute on function private.clean_lapsed() from public, anon, authenticated;");
  });

  it("the monthly clean-up migration is the latest clean_lapsed, with the same arguments, adding only the monthly note's data", () => {
    const m = sql(MONTHLY);
    const now = fn(m, "private.clean_lapsed");
    const was = fn(text, "private.clean_lapsed");
    expect(now).toMatch(/^create or replace function/);
    expect(signature(now)).toBe(signature(was));
    expect(definers("private.clean_lapsed").slice(-2)).toEqual([NEW, MONTHLY]);
    // Taking the two monthly additions out gives the Dec 8 body back, so nothing else changed.
    const norm = (s: string) => s.replace(/--[^\n]*/g, "").replace(/\s+/g, " ").replace(/ \)/g, ")").trim();
    const without = norm(now)
      .replace(" or a.monthly_on or a.monthly_profile is not null)", ")")
      .replace(", monthly_on = false, monthly_profile = null, monthly_vector = null, monthly_seen = null where", " where");
    expect(without).toBe(norm(was));
    expect(now).toContain("or a.monthly_on or a.monthly_profile is not null");
    expect(now).toContain("monthly_on = false, monthly_profile = null, monthly_vector = null, monthly_seen = null");
    expect(m).toContain("revoke execute on function private.clean_lapsed() from public, anon, authenticated;");
    expect(m).not.toMatch(/cron\.schedule|net\.http_post|create extension|create table|alter table/i); // the schedule stays out of migrations
  });

  it("keeps the helpers private and schedules nothing", () => {
    expect(text).toContain("revoke execute on function private.saving_on(public.accounts) from public, anon, authenticated;");
    expect(text).toContain("revoke execute on function private.has_clients(public.accounts) from public, anon, authenticated;");
    expect(text).toContain("revoke execute on function private.workspace_profile(uuid, uuid) from public, anon, authenticated;");
    expect(text).not.toMatch(/cron\.schedule|net\.http_post|create extension/i);
  });

  it("leaves the functions as the only way in: direct table grants on profiles and shortlists are revoked", () => {
    expect(text).toContain("revoke select, insert, update, delete on public.profiles, public.shortlist_items from anon, authenticated;");
    // The revoke comes after every function in the file, and no later migration grants the tables back (the accounts migration
    // granted them; this one takes them away).
    expect(text.lastIndexOf("revoke select, insert, update, delete")).toBeGreaterThan(text.lastIndexOf("$$;"));
    for (const name of ALL.filter((f) => f > NEW)) {
      expect(sql(name), name).not.toMatch(/grant[^;]*\bon\s+(table\s+)?public\.(profiles|shortlist_items)\b[^;]*\bto\b[^;]*\b(anon|authenticated)\b/i);
    }
    // The comment above the client functions says why, instead of the old claim that RLS alone kept clients out.
    expect(text).toContain("these functions\n-- are the only way a signed-in person reaches a profile");
  });
});
