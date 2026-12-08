// "Your plan": how a paid plan is billed, what it costs and when it renews or ends (billing function, action
// "status"). Changes happen in Stripe's portal, behind Manage plan. A free account sees the heading too, right after a
// payment is cancelled or late, so focus has somewhere to land and the message sits under it. Every sentence comes
// from plancopy.ts.
import type { Ref } from "preact";
import { useEffect, useState } from "preact/hooks";
import { planStatus, type PlanStatus } from "./access";
import { endsLine, FREE_PLAN_LINE, noChargeLine, PAST_DUE, PLAN_NAME, planLine, renewsLine, trialLine } from "./plancopy";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

/** The plan line's sentences. */
export function planLines(s: PlanStatus): { text: string; warn?: boolean }[] {
  const name = PLAN_NAME[s.plan] ?? s.plan;
  const b = s.billing;
  if (!b) return [{ text: noChargeLine(name) }];
  const out: { text: string; warn?: boolean }[] = [{ text: planLine(name, b.interval, b.amount, b.currency, b.founding) }];
  if (s.status === "past_due") out.push({ text: PAST_DUE, warn: true });
  if (b.endsAt) out.push({ text: endsLine(day(b.endsAt)) });
  else if (b.trialEnd) out.push({ text: trialLine(day(b.trialEnd), name) });
  else if (b.renewsAt) out.push({ text: renewsLine(day(b.renewsAt), b.changeBooked) });
  return out;
}

export interface Note { ok: boolean; text: string }

export function PlanNote({ email, paid, note, headingRef, headingId = "your-plan-h" }: { email: string; paid: boolean; note: Note | null; headingRef?: Ref<HTMLHeadingElement>; headingId?: string }) {
  const [s, setS] = useState<PlanStatus | null>(null);
  useEffect(() => {
    if (!paid) { setS(null); return; }
    let live = true;
    void planStatus().then((r) => { if (live) setS(r); });
    return () => { live = false; };
  }, [email, paid]);
  const lines = paid && s && s.plan in PLAN_NAME ? planLines(s) : paid ? [] : [{ text: FREE_PLAN_LINE }];
  if (paid && !lines.length && !note) return null;
  return (
    <section class="note weekly" aria-labelledby={headingId}>
      <h2 class="weekly-h" id={headingId} tabIndex={-1} ref={headingRef}>Your plan</h2>
      {note ? <p class={note.ok ? undefined : "warn-text"}>{note.text}</p> : null}
      {lines.map((l) => <p class={l.warn ? "warn-text" : undefined}>{l.text}</p>)}
      {paid ? null : <p><a class="link-btn" href="#/plans">Compare plans</a></p>}
    </section>
  );
}
