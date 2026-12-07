// What the Stripe webhook writes to an account (supabase/functions/_shared/billing-core.ts).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { accountPatch, checkoutExtras, HANDLED_EVENTS, intervalOf, isPaidPlan, lookupKeyFor, planForLookupKey, planView, promoCodesAllowed, shouldIgnoreEnded, siteFor, trialParams, trialSessionExpiry, type PlanSource, type SubscriptionView } from "../../supabase/functions/_shared/billing-core";
import { parseUpgrade } from "../src/access";
import { planLines } from "../src/plannote";
import { trialLine } from "../src/plancopy";

/** A function's ORIGINS default, read from its source (billing imports npm:stripe, which the tests can't load). */
const defaultOrigins = (fn: string): string[] =>
  /ALLOWED_ORIGINS"\) \?\? "([^"]+)"/.exec(readFileSync(new URL(`../../supabase/functions/${fn}/index.ts`, import.meta.url), "utf8"))![1].split(",");

const sub = (over: Partial<SubscriptionView> = {}): SubscriptionView => ({
  id: "sub_synthetic1", customer: "cus_synthetic1", status: "active",
  items: [{ price: { lookup_key: "gm_pro_monthly" } }], coupons: [], ...over,
});

describe("billing", () => {
  it("knows the two paid plans by their price lookup keys", () => {
    expect(planForLookupKey("gm_pro_monthly")).toBe("pro");
    expect(planForLookupKey("gm_consultant_monthly")).toBe("consultant");
    expect(planForLookupKey("something_else")).toBeNull();
    expect(planForLookupKey(null)).toBeNull();
    expect(isPaidPlan("pro")).toBe(true);
    expect(isPaidPlan("free")).toBe(false);
  });
  it("knows the yearly prices, and checks out monthly unless asked for yearly", () => {
    expect(planForLookupKey("gm_pro_yearly")).toBe("pro");
    expect(planForLookupKey("gm_consultant_yearly")).toBe("consultant");
    expect(lookupKeyFor("pro", "year")).toBe("gm_pro_yearly");
    expect(lookupKeyFor("consultant", "year")).toBe("gm_consultant_yearly");
    expect(lookupKeyFor("consultant", "month")).toBe("gm_consultant_monthly");
    expect(lookupKeyFor("pro", intervalOf(undefined))).toBe("gm_pro_monthly");
    expect(intervalOf("weekly")).toBe("month");
    expect(accountPatch(sub({ items: [{ price: { lookup_key: "gm_pro_yearly" } }] })).plan).toBe("pro");
    expect(accountPatch(sub({ items: [{ price: { lookup_key: "gm_consultant_yearly" } }] }))).toMatchObject({ plan: "consultant", status: "active" });
  });
  it("keeps the founding code to monthly checkouts", () => {
    expect(promoCodesAllowed("month")).toBe(true);
    expect(promoCodesAllowed("year")).toBe(false);
  });
  it("reads a saved upgrade choice", () => {
    expect(parseUpgrade("pro")).toEqual({ plan: "pro", interval: "month" });
    expect(parseUpgrade("pro:year")).toEqual({ plan: "pro", interval: "year" });
    expect(parseUpgrade("free")).toBeNull();
    expect(parseUpgrade(null)).toBeNull();
  });
  it("sets the plan and status from an active subscription", () => {
    expect(accountPatch(sub())).toEqual({ plan: "pro", status: "active", stripe_subscription_id: "sub_synthetic1", founding: false });
    expect(accountPatch(sub({ items: [{ price: { lookup_key: "gm_consultant_monthly" } }] })).plan).toBe("consultant");
  });
  it("marks a founding price from its coupon", () => {
    expect(accountPatch(sub({ coupons: ["FOUNDING_PRO"] })).founding).toBe(true);
    expect(accountPatch(sub({ coupons: ["SOMEOTHER"] })).founding).toBe(false);
  });
  it("keeps the plan while a renewal is being retried, and drops to free when it ends", () => {
    expect(accountPatch(sub({ status: "past_due" }))).toMatchObject({ plan: "pro", status: "past_due" });
    expect(accountPatch(sub({ status: "canceled" }))).toEqual({ plan: "free", status: "canceled", stripe_subscription_id: null, founding: false });
    expect(accountPatch(sub({ status: "incomplete_expired" })).plan).toBe("free");
  });
  it("never grants a plan for a price it doesn't know", () => {
    expect(accountPatch(sub({ items: [{ price: { lookup_key: "other_product" } }] })).plan).toBe("free");
  });
  it("handles the lifecycle and risk events, and nothing else", () => {
    for (const t of ["checkout.session.completed", "customer.subscription.updated", "customer.subscription.deleted", "invoice.paid",
      "invoice.payment_failed", "charge.dispute.created", "charge.refunded", "radar.early_fraud_warning.created"]) expect(HANDLED_EVENTS).toContain(t);
    expect(HANDLED_EVENTS).not.toContain("customer.created");
  });
  it("sends a cancelled payment back with a note, and records which button started the checkout", () => {
    const x = checkoutExtras("https://rendellrich.github.io/grant-matcher/", "plans", false);
    expect(x.cancel_url).toBe("https://rendellrich.github.io/grant-matcher/?checkout=cancelled");
    expect(x.success_url).toBe("https://rendellrich.github.io/grant-matcher/?upgraded=1");
    expect(x.metadata).toEqual({ from: "plans" });
    expect(checkoutExtras("https://x.test/", "<script>", false).metadata).toEqual({ from: "other" });
  });
  it("sends people back to the page's root on the new address, and under /grant-matcher/ on GitHub Pages and local copies", () => {
    // The github.io cases go when the old origin leaves the lists (docs/hosting-move.md, end of the overlap).
    const allowed = defaultOrigins("billing"); // the list the billing function uses with no ALLOWED_ORIGINS secret
    expect(siteFor("https://grantmatcher.solutionsbyrich.com", allowed)).toBe("https://grantmatcher.solutionsbyrich.com/");
    expect(siteFor("https://rendellrich.github.io", allowed)).toBe("https://rendellrich.github.io/grant-matcher/");
    expect(siteFor("http://localhost:5173", allowed)).toBe("http://localhost:5173/grant-matcher/");
    expect(siteFor("https://evil.example", allowed)).toBe("https://grantmatcher.solutionsbyrich.com/"); // unknown origin: the first allowed one
    expect(siteFor(null, allowed)).toBe("https://grantmatcher.solutionsbyrich.com/");
    const x = checkoutExtras(siteFor("https://grantmatcher.solutionsbyrich.com", allowed), "plans", false);
    expect(x.success_url).toBe("https://grantmatcher.solutionsbyrich.com/?upgraded=1");
    expect(x.cancel_url).toBe("https://grantmatcher.solutionsbyrich.com/?checkout=cancelled");
  });
  it("puts the new address first in every function's default origins, and still allows github.io", () => {
    for (const fn of ["billing", "eto-signin", "post-grant", "search"]) {
      const o = defaultOrigins(fn);
      expect(o[0], fn).toBe("https://grantmatcher.solutionsbyrich.com");
      expect(o, fn).toContain("https://rendellrich.github.io");
    }
  });
  it("asks for the Terms checkbox only when its switch is on", () => {
    expect("consent_collection" in checkoutExtras("https://x.test/", "lock", false)).toBe(false);
    expect(checkoutExtras("https://x.test/", "lock", true).consent_collection).toEqual({ terms_of_service: "required" });
  });

  describe("free trial", () => {
    const TRIAL = {
      payment_method_collection: "if_required",
      subscription_data: { trial_period_days: 14, trial_settings: { end_behavior: { missing_payment_method: "cancel" } }, metadata: { account_id: "acct_1" } },
    };
    it("adds the trial to Checkout only when the switch is on and the account has not had one", () => {
      expect(trialParams(true, false, "acct_1")).toEqual(TRIAL);
      expect(trialParams(true, undefined, "acct_1")).toEqual(TRIAL);
      expect(trialParams(false, false, "acct_1")).toEqual({});
      expect(trialParams(true, true, "acct_1")).toEqual({});
      expect(trialParams(false, true, "acct_1")).toEqual({});
    });
    it("marks the trial as used the first time a subscription is trialing, and never unmarks it", () => {
      expect(accountPatch(sub({ status: "trialing", trial_end: 1_800_000_000 }))).toEqual({
        plan: "pro", status: "trialing", stripe_subscription_id: "sub_synthetic1", founding: false, trial_used: true,
      });
      expect(accountPatch(sub({ status: "trialing" })).trial_used).toBe(true);
      expect(accountPatch(sub({ status: "trialing", items: [{ price: { lookup_key: "gm_consultant_yearly" } }] }))).toMatchObject({ plan: "consultant", trial_used: true });
      expect("trial_used" in accountPatch(sub())).toBe(false); // an ordinary subscription leaves the flag alone
    });
    it("goes back to Free when the trial ends with no card, changing only the plan fields", () => {
      const ended = accountPatch(sub({ status: "canceled", trial_end: 1_800_000_000 }));
      expect(ended).toEqual({ plan: "free", status: "canceled", stripe_subscription_id: null, founding: false, trial_used: true });
      // Nothing here can reach the saved profile or shortlist, or the customer: only the plan fields and the trial flag.
      expect(Object.keys(ended).sort()).toEqual(["founding", "plan", "status", "stripe_subscription_id", "trial_used"]);
      expect(Object.keys(accountPatch(sub({ status: "canceled" }))).sort()).toEqual(["founding", "plan", "status", "stripe_subscription_id"]);
    });
    it("gives a trial session a life just over Stripe's 30 minute minimum", () => {
      expect(trialSessionExpiry(1_800_000_000)).toBe(1_800_000_000 + 31 * 60);
    });
    it("ignores an ended subscription that is not the account's current one, and applies everything else", () => {
      expect(shouldIgnoreEnded(sub({ id: "sub_b", status: "canceled" }), "sub_a")).toBe(true);
      expect(shouldIgnoreEnded(sub({ id: "sub_b", status: "incomplete_expired" }), "sub_a")).toBe(true);
      expect(shouldIgnoreEnded(sub({ id: "sub_a", status: "canceled" }), "sub_a")).toBe(false); // the current one ending goes to Free
      expect(shouldIgnoreEnded(sub({ id: "sub_b", status: "active" }), "sub_a")).toBe(false); // as today
      expect(shouldIgnoreEnded(sub({ id: "sub_b", status: "trialing" }), "sub_a")).toBe(false);
      expect(shouldIgnoreEnded(sub({ id: "sub_b", status: "canceled" }), null)).toBe(false); // no current id
      expect(shouldIgnoreEnded(sub({ id: "sub_b", status: "canceled" }), undefined)).toBe(false);
    });
    const end = Date.UTC(2027, 0, 16, 15) / 1000;
    const trialing = (over: Partial<PlanSource> = {}): PlanSource => ({
      status: "trialing", cancel_at_period_end: false, cancel_at: null, schedule: null, coupons: [], trial_end: end,
      items: [{ current_period_end: end, price: { lookup_key: "gm_pro_monthly", unit_amount: 3900, currency: "usd", recurring: { interval: "month" } } }],
      ...over,
    });
    it("shows the trial end date in the plan view only while trialing", () => {
      expect(planView(trialing()).trialEnd?.slice(0, 10)).toBe("2027-01-16");
      expect(planView(trialing({ status: "active" })).trialEnd).toBeNull();
      expect(planView(trialing({ trial_end: null })).trialEnd).toBeNull();
    });
    it("words the trial plainly on Your plan, and leaves a plan with no trial as it was", () => {
      expect(trialLine("January 16, 2027", "Pro")).toBe("Free trial: until January 16, 2027. Add a card in Manage plan before then to keep Pro.");
      const lines = planLines({ plan: "pro", status: "trialing", billing: planView(trialing()) }).map((l) => l.text);
      expect(lines).toEqual(["Plan: Pro, billed monthly: $39 a month.", "Free trial: until January 16, 2027. Add a card in Manage plan before then to keep Pro."]);
      const active = planLines({ plan: "pro", status: "active", billing: planView(trialing({ status: "active" })) }).map((l) => l.text);
      expect(active[1]).toMatch(/^Next renewal: /);
      const ending = planLines({ plan: "pro", status: "trialing", billing: planView(trialing({ cancel_at_period_end: true })) }).map((l) => l.text);
      expect(ending[1]).toMatch(/^Plan ending: /);
    });
  });
});
