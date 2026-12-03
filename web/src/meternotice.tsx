// The notice that the free plan's monthly limit is coming (docs/billing.md). The search function decides who sees it and
// sends the start day; this only draws it and hides it. Every sentence comes from plancopy.ts.
import { useState } from "preact/hooks";
import { hideMeterNotice, track } from "./access";
import { COMPARE_PLANS, NOTICE_FREE, NOTICE_HIDE, NOTICE_STAYS, noticeHeading, noticeLead, resetDay } from "./plancopy";

export function MeterNotice({ email, start }: { email: string; start?: string }) {
  // Which account hid which start day, so another sign-in on this page, or a moved date, still sees it.
  const [hidden, setHidden] = useState("");
  const id = `${email} ${start}`;
  if (!start || hidden === id) return null;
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
