// Funnel counts: one number per day per event (public.funnel_daily). Nothing about who or what is sent or kept: no
// account, IP address, URL, state or source, only the event's name from the lists below.

/** What the page itself may count. report_printed (M7) is added here with the feature that sends it. meter_full is not
 *  one of these: only the search function counts it, when an account uses its last full grant of the month. */
export const PAGE_EVENTS = ["save_first", "signup_started", "code_verified", "card_opened", "upgrade_shown:lock", "plans_view",
  "email_optin", "client_added"];

/** Where a checkout was started from; anything else counts as "other". */
export const TRIGGERS = ["lock", "header", "plans", "link"];
export const triggerOf = (from: unknown): string => (typeof from === "string" && TRIGGERS.includes(from) ? from : "other");
export const checkoutEvent = (from: unknown) => `checkout_started:${triggerOf(from)}`;

/** Adds one. A failed or slow count never fails the request it rides on.
 *  shortcut: the page's events need no sign-in, so someone could inflate them; add a rate limit if the numbers look wrong. */
export async function bump(base: string, serviceKey: string, event: string): Promise<void> {
  try {
    await fetch(`${base}/rest/v1/rpc/bump_funnel`, {
      method: "POST", headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_event: event }), signal: AbortSignal.timeout(1500),
    });
  } catch { /* counting is never worth an error */ }
}

/** The funnel event a Stripe event stands for, or null. `note` is what the webhook set ("pro active"). */
export function stripeFunnelEvent(type: string, note: string, was?: string): string | null {
  if (type === "customer.subscription.deleted") return "cancelled";
  const [plan, status] = note.split(" ");
  if (plan !== "pro" && plan !== "consultant") return null;
  if (type === "checkout.session.completed") return status === "trialing" ? "trial_started" : "paid";
  return type === "customer.subscription.updated" && was === "trialing" && status === "active" ? "paid" : null;
}
