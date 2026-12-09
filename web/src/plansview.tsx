// The Plans view (#/plans): every plan side by side as a real table, with the price, the billing period, the renewal
// and cancel sentences on every paid row. Its sentences come from plancopy.ts and its counts from coveragegen.ts. The
// matcher stays mounted underneath, so choosing a plan goes back to it and opens the payment step there.
import { useEffect, useRef, useState } from "preact/hooks";
import { track } from "./access";
import { totalsLine } from "./coveragegen";
import { loadCoverage, loadMeta, type Coverage, type Meta } from "./data";
import { useComingLimit } from "./meternotice";
import { chooseLabel, END_OF_PLAN, noticeLimit, PLANS_CAPTION, PLANS_NOTE_CONSULTANT, PLAN_SUMMARY, planRows, POSTED_FREE, resetDay } from "./plancopy";
import { Back } from "./post";

export function PlansPage() {
  const h1 = useRef<HTMLHeadingElement>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [cov, setCov] = useState<Coverage | null>(null);
  const coming = useComingLimit();
  useEffect(() => {
    h1.current?.focus();
    track("plans_view");
    loadMeta().then(setMeta).catch(() => undefined);
    loadCoverage().then(setCov).catch(() => undefined);
  }, []);
  function choose(plan: "pro" | "consultant", interval: "month" | "year") {
    window.location.hash = ""; // back to the matcher, which opens the payment step
    window.setTimeout(() => window.dispatchEvent(new CustomEvent("gm:upgrade", { detail: { plan, interval } })), 120);
  }
  return (
    <main class="post-page plans-page" aria-labelledby="plans-h">
      <Back />
      <h1 id="plans-h" tabIndex={-1} ref={h1}>Plans</h1>
      <p>Search is free. A free account shows more, and a paid plan opens everything. {totalsLine(meta, cov)}</p>
      {coming ? <p>{noticeLimit(resetDay(coming))}</p> : null}
      <ul class="plan-summary phone-only">{PLAN_SUMMARY.map((l) => <li key={l}>{l}</li>)}</ul>
      <div class="table-wrap plans-wrap">
        <table class="plans-table" role="table">
          <caption>{PLANS_CAPTION}</caption>
          <thead role="rowgroup">
            <tr role="row">
              <th scope="col" role="columnheader">Plan</th><th scope="col" role="columnheader">Price</th><th scope="col" role="columnheader">Matches shown</th>
              <th scope="col" role="columnheader">Filters, downloads and calendar</th><th scope="col" role="columnheader">Email and reminders</th>
              <th scope="col" role="columnheader">Saved on any device</th><th scope="col" role="columnheader">Client profiles</th><th scope="col" role="columnheader">Renewal and cancelling</th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            {planRows().map((r) => (
              <tr key={r.id} role="row">
                <th scope="row" role="rowheader" data-label="Plan">{r.name}</th>
                <td role="cell" data-label="Price"><strong>{r.price}.</strong> {r.billed}{r.founding ? <span class="plan-founding"> {r.founding}</span> : null}</td>
                <td role="cell" data-label="Matches shown">{r.shows}</td>
                <td role="cell" data-label="Filters, downloads and calendar">{r.tools}</td>
                <td role="cell" data-label="Email and reminders">{r.email}</td>
                <td role="cell" data-label="Saved on any device">{r.saved}</td>
                <td role="cell" data-label="Client profiles">{r.clients}</td>
                <td role="cell" data-label="Renewal and cancelling">
                  {r.renewal}
                  {r.plan && r.interval ? (
                    <span class="plan-choose"><button type="button" class="btn" onClick={() => choose(r.plan!, r.interval!)}>{chooseLabel(r)}</button></span>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>{PLANS_NOTE_CONSULTANT} {POSTED_FREE}</p>
      <p>{END_OF_PLAN}</p>
    </main>
  );
}
