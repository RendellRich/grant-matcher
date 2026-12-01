// Funnel counts (supabase/functions/_shared/funnel.ts), the table behind them and the search function's page events.
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { bump, checkoutEvent, PAGE_EVENTS, stripeFunnelEvent } from "../../supabase/functions/_shared/funnel";

afterEach(() => vi.unstubAllGlobals());

const sql = readFileSync(new URL("../../supabase/migrations/20261202120000_funnel_retention.sql", import.meta.url), "utf8");

describe("the funnel table", () => {
  it("holds a day, an event and a count, nothing else, closed to the browser", () => {
    const table = sql.slice(sql.indexOf("create table public.funnel_daily"), sql.indexOf("alter table public.funnel_daily"));
    expect([...table.matchAll(/^  (\w+) (date|text|bigint)/gm)].map((m) => m[1])).toEqual(["day", "event", "count"]);
    expect(sql).toContain("alter table public.funnel_daily enable row level security");
    expect(sql).toContain("grant execute on function public.bump_funnel(text) to service_role");
  });
  it("deletes rejected and never-reviewed postings nightly, as the posting rules say", () => {
    const job = sql.slice(sql.indexOf("create function private.apply_retention"), sql.indexOf("revoke execute on function private.apply_retention"));
    expect(job).toContain("delete from public.submissions where status = 'pending' and created_at < now() - interval '60 days';");
    expect(job).toContain("delete from public.submissions where status = 'rejected' and coalesce(reviewer_note, '') not like 'removed:%';");
    const page = readFileSync(new URL("../src/post.tsx", import.meta.url), "utf8");
    expect(page).toContain("Rejected postings are deleted, and so are ones nobody reviewed within 60 days.");
  });
  it("caps the search log at 13 months", () => {
    expect(sql).toContain("delete from public.search_log where ran_at < now() - interval '13 months'");
    expect(sql).toContain("cron.schedule('apply-retention'");
  });
});

describe("funnel events", () => {
  it("sends only the event's name", async () => {
    const fetch = vi.fn(async () => new Response("null"));
    vi.stubGlobal("fetch", fetch);
    await bump("https://gm.test", "service", "card_opened");
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://gm.test/rest/v1/rpc/bump_funnel");
    expect(JSON.parse(String(init.body))).toEqual({ p_event: "card_opened" });
  });
  it("never fails the request it rides on", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("down"); }));
    await expect(bump("https://gm.test", "service", "paid")).resolves.toBeUndefined();
  });
  it("names a checkout's trigger from a fixed list", () => {
    expect(checkoutEvent("lock")).toBe("checkout_started:lock");
    expect(checkoutEvent("someone@example.org")).toBe("checkout_started:other");
    expect(checkoutEvent(undefined)).toBe("checkout_started:other");
  });
  it("reads paid, trial and cancelled from Stripe's events", () => {
    expect(stripeFunnelEvent("checkout.session.completed", "pro active")).toBe("paid");
    expect(stripeFunnelEvent("checkout.session.completed", "pro trialing")).toBe("trial_started");
    expect(stripeFunnelEvent("checkout.session.completed", "not a subscription")).toBeNull();
    expect(stripeFunnelEvent("customer.subscription.updated", "pro active", "trialing")).toBe("paid");
    expect(stripeFunnelEvent("customer.subscription.updated", "pro active")).toBeNull();
    expect(stripeFunnelEvent("customer.subscription.deleted", "free canceled")).toBe("cancelled");
  });
  it("lets the page count only its own events, never a payment", () => {
    for (const e of ["meter_full", "report_printed", "paid", "cancelled", "search_run:model", "preview_shown", "checkout_started:lock"]) expect(PAGE_EVENTS).not.toContain(e);
  });
});

describe("the search function's page events", () => {
  it("counts a listed event and refuses any other", async () => {
    const calls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => { calls.push(`${url} ${String(init?.body)}`); return new Response("null"); }));
    vi.stubGlobal("Deno", { env: { get: () => undefined } });
    const { handle } = await import("../../supabase/functions/search/index");
    const send = (event: string) => handle(new Request("https://gm.test/functions/v1/search", { method: "POST", body: JSON.stringify({ event }) }));
    expect((await send("plans_view")).status).toBe(200);
    expect((await send("paid")).status).toBe(400);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain('{"p_event":"plans_view"}');
  });
});
