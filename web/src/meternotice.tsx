// The notice that the free plan's monthly limit is coming (docs/billing.md). The search function decides who sees it and
// sends the start day; this only draws it, hides it and passes the day to the Plans view. Sentences are in plancopy.ts.
import { useEffect, useState } from "preact/hooks";
import { hideMeterNotice, track } from "./access";
import { COMPARE_PLANS, NOTICE_FREE, NOTICE_HIDE, NOTICE_STAYS, noticeHeading, noticeLead, resetDay } from "./plancopy";

// The Plans view sits beside the matcher, not inside it, so the start day reaches it from here. Hiding the notice does
// not take it back: only the server, a sign-out or a plan with full results does.
let coming = "";
const watchers = new Set<(start: string) => void>();
function publish(start: string) { coming = start; watchers.forEach((w) => w(start)); }
export function useComingLimit(): string {
  const [start, setStart] = useState(coming);
  useEffect(() => { watchers.add(setStart); setStart(coming); return () => { watchers.delete(setStart); }; }, []);
  return start;
}

export function MeterNotice({ email, start, saved }: { email: string; start?: string; saved?: boolean }) {
  // Which account hid which start day, so another sign-in on this page, or a moved date, still sees it.
  const [hidden, setHidden] = useState("");
  const id = `${email} ${start}`;
  useEffect(() => { publish(start ?? ""); return () => publish(""); }, [start]);
  if (!start || saved || hidden === id) return null;
  const day = resetDay(start);
  function hide() {
    document.getElementById("results")?.focus(); // the button is about to go away
    setHidden(id);
    hideMeterNotice(start!);
  }
  return (
    <section class="note pay-step" aria-labelledby="meter-notice-h">
      <h2 class="weekly-h" id="meter-notice-h">{noticeHeading(day)}</h2>
      <p>{noticeLead(day)}</p>
      <p>{NOTICE_STAYS}</p>
      <ul class="pay-lines">{NOTICE_FREE.map((l) => <li key={l}>{l}</li>)}</ul>
      <div class="lock-actions">
        <a class="link-btn" href="#/plans" onClick={() => track("plans_view")}>{COMPARE_PLANS}</a>
        <button type="button" class="btn" onClick={hide}>{NOTICE_HIDE}</button>
      </div>
    </section>
  );
}
