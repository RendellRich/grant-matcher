// What the Stripe webhook writes to an account (supabase/functions/_shared/billing-core.ts).
import { describe, expect, it } from "vitest";
import { accountPatch, checkoutExtras, HANDLED_EVENTS, intervalOf, isPaidPlan, lookupKeyFor, planForLookupKey, promoCodesAllowed, type SubscriptionView } from "../../supabase/functions/_shared/billing-core";
import { parseUpgrade } from "../src/access";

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
    expect(lookupKeyFor("pro", intervalOf(undefined))).toBe("gm_pro_monthly");
    expect(intervalOf("weekly")).toBe("month");
    expect(accountPatch(sub({ items: [{ price: { lookup_key: "gm_pro_yearly" } }] })).plan).toBe("pro");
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
  it("asks for the Terms checkbox only when its switch is on", () => {
    expect("consent_collection" in checkoutExtras("https://x.test/", "lock", false)).toBe(false);
    expect(checkoutExtras("https://x.test/", "lock", true).consent_collection).toEqual({ terms_of_service: "required" });
  });
});
