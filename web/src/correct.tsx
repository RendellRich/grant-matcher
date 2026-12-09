// "Is this your organization?": the link every funder card carries, and the page it opens (#/correct). The request
// goes to the post-grant function and changes nothing until a person has checked it (docs/corrections.md).
import { useEffect, useRef, useState } from "preact/hooks";
import { SUPABASE_KEY, SUPABASE_URL } from "./access";
import type { Entry } from "./entries";
import { LISTING_ASKS, validateListing } from "./posting";
import { busyBtn } from "./ui";

export const CORRECT_LINK = "Is this your organization? Ask for a correction or removal";
export const REVIEW_TIME = "within 10 business days";
const EMAIL = "ren@solutionsbyrich.com";
/** Said whenever the request didn't get through, so the route still works while the server can't take it. */
export const NOT_TAKEN = `Please email ${EMAIL} with the organization's name, its EIN and what you want changed.`;

export const correctHref = (name: string, ein = "") => `#/correct?${new URLSearchParams({ ein: ein.replace(/\D/g, ""), name })}`;

/** A foundation card, or a hand-kept program of a community foundation, regional funder or United Way: the funder to
 *  name on its link. Null for government and federal cards. */
export function funderOf(e: Pick<Entry, "source" | "key" | "title" | "agency" | "entryKind" | "catalog">): { name: string; ein?: string } | null {
  if (e.source === "fdn") return { name: e.title, ein: e.key.match(/^fdn:(\d{9})$/)?.[1] };
  if (e.entryKind === "cf_cycle" || /^(Community foundation|Regional funder|United Way) program$/.test(e.catalog)) return { name: e.agency || e.title };
  return null;
}

export const CorrectLink = ({ name, ein, cls = "" }: { name: string; ein?: string; cls?: string }) => (
  <p class={`correct ${cls}`.trim()}><a href={correctHref(name, ein)}>{CORRECT_LINK}<span class="sr-only"> ({name})</span></a></p>
);

const FIELDS = ["request_type", "org_name", "ein", "contact_email", "reason", "agree"];

export function CorrectPage() {
  const [hash] = useState(() => location.hash);
  const [f, setF] = useState<Record<string, string | boolean>>(() => {
    const q = new URLSearchParams(hash.split("?")[1] ?? "");
    const ein = (q.get("ein") ?? "").replace(/\D/g, "");
    return { request_type: "correction", org_name: (q.get("name") ?? "").slice(0, 200), ein: ein.length === 9 ? `${ein.slice(0, 2)}-${ein.slice(2)}` : "",
      contact_email: "", reason: "", agree: false, url_confirm: "" };
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [state, setState] = useState<"idle" | "sending" | "done" | "failed">("idle");
  const [message, setMessage] = useState("");
  const h1 = useRef<HTMLHeadingElement>(null);
  const summary = useRef<HTMLDivElement>(null);
  useEffect(() => h1.current?.focus(), []);
  const text = (k: string) => (e: Event) => setF((x) => ({ ...x, [k]: (e.target as HTMLInputElement).value }));
  const props = (id: string) => ({ id, "aria-invalid": errors[id] ? ("true" as const) : undefined, "aria-describedby": [errors[id] ? `${id}-err` : "", `${id}-hint`].filter(Boolean).join(" ") });
  const err = (k: string) => (errors[k] ? <p class="error" id={`${k}-err`}>{errors[k]}</p> : null);
  const showErrors = (all: Record<string, string>) => { setErrors(all); setState("idle"); window.requestAnimationFrame(() => summary.current?.focus()); };
  const fail = (why: string) => { setState("failed"); setMessage(`${why} ${NOT_TAKEN}`); };

  async function submit(e: Event) {
    e.preventDefault();
    if (state === "sending") return;
    const v = validateListing(f);
    if (!v.ok && !v.honeypot) { showErrors(v.errors); return; }
    setErrors({}); setState("sending"); setMessage("");
    try {
      const res = await fetch(`${SUPABASE_URL}/functions/v1/post-grant`, {
        method: "POST", headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` }, body: JSON.stringify({ ...f, kind: "listing" }),
      });
      const body = (await res.json().catch(() => ({}))) as { received?: string; errors?: Record<string, string>; error?: string };
      if (res.ok && body.received === "listing") { setState("done"); window.requestAnimationFrame(() => h1.current?.focus()); return; }
      // An older server reads this as a posting and answers about fields this form doesn't have.
      if (body.errors && Object.keys(body.errors).every((k) => FIELDS.includes(k))) { showErrors(body.errors); return; }
      fail(res.status === 429 && body.error ? body.error : "We couldn't take your request here right now.");
    } catch { fail("We could not reach the server."); }
  }

  /** Back to the card the link was on, not just to the top of the results. */
  const back = () => { window.setTimeout(() => (document.querySelector<HTMLElement>(`a[href="${hash}"]`) ?? document.getElementById("results"))?.focus(), 80); };
  const Back = <a class="post-back" href="#" onClick={back}>Back to Grant Matcher</a>;

  if (state === "done") {
    return (
      <main class="post-page" aria-labelledby="cx-h">
        {Back}
        <h1 id="cx-h" tabIndex={-1} ref={h1}>Request received</h1>
        <p role="status" class="note">A person at Grant Matcher checks it against the organization's public website or email domain and handles it {REVIEW_TIME}. We send no email, so you will not hear back.</p>
      </main>
    );
  }
  const list = Object.entries(errors);
  return (
    <main class="post-page" aria-labelledby="cx-h">
      {Back}
      <h1 id="cx-h" tabIndex={-1} ref={h1}>Ask for a correction or removal</h1>
      <p>For foundations and other organizations listed here. A person checks each request against the organization's public website or email domain, and handles it {REVIEW_TIME}. Nothing changes until it is checked.</p>
      <p class="quiet">On this site we can hide grantee names, proof sentences and how-to-apply text, or remove a listing. That doesn't change the IRS return or our public data files. We send no email.</p>
      <form class="post-form" onSubmit={submit} noValidate>
        {list.length ? (
          <div class="error-summary" role="alert" tabIndex={-1} ref={summary}>
            <p><strong>Fix {list.length === 1 ? "this" : `these ${list.length}`} before sending:</strong></p>
            <ul>{list.map(([k, m]) => <li key={k}>{m}</li>)}</ul>
          </div>
        ) : null}
        <fieldset class="field" aria-describedby={errors.request_type ? "request_type-err" : undefined}>
          <legend class="label">What do you want?</legend>
          {Object.entries(LISTING_ASKS).map(([k, label]) => (
            <label class="check" key={k}><input type="radio" name="request_type" value={k} checked={f.request_type === k} onChange={text("request_type")} /><span>{label}</span></label>
          ))}
          {err("request_type")}
        </fieldset>
        <div class="field"><label for="org_name">Organization name</label>
          <input type="text" {...props("org_name")} maxLength={200} value={f.org_name as string} onInput={text("org_name")} autoComplete="organization" />
          {err("org_name")}</div>
        <div class="field"><label for="ein">EIN on the listing <span class="quiet">(optional)</span></label><p class="hint" id="ein-hint">The tax ID shown with the listing. Leave it empty if there is none.</p>
          <input type="text" inputMode="numeric" {...props("ein")} maxLength={12} value={f.ein as string} onInput={text("ein")} />
          {err("ein")}</div>
        <div class="field"><label for="contact_email">Your email at the organization</label><p class="hint" id="contact_email-hint">Private. Used only to check that you speak for the organization.</p>
          <input type="email" {...props("contact_email")} maxLength={254} value={f.contact_email as string} onInput={text("contact_email")} autoComplete="email" />
          {err("contact_email")}</div>
        <div class="field"><label for="reason">What should change?</label><p class="hint" id="reason-hint">Needed for a correction. Private. Up to 300 characters. Don't name people.</p>
          <textarea rows={4} {...props("reason")} maxLength={300} value={f.reason as string} onInput={text("reason")} />
          {err("reason")}</div>
        <div class="hp" aria-hidden="true">
          <label>Leave this empty<input type="text" name="url_confirm" tabIndex={-1} autoComplete="off" value={f.url_confirm as string} onInput={text("url_confirm")} /></label>
        </div>
        <div class="field">
          <label class="check agree"><input type="checkbox" id="agree" aria-invalid={errors.agree ? "true" : undefined} aria-describedby={errors.agree ? "agree-err" : undefined}
            checked={f.agree as boolean} onChange={(e) => setF((x) => ({ ...x, agree: (e.target as HTMLInputElement).checked }))} />
            <span>I speak for this organization.</span></label>
          {err("agree")}
        </div>
        {state === "failed" ? <p class="error" role="alert">{message}</p> : null}
        <button type="submit" class="btn primary" {...busyBtn(state === "sending")}>{state === "sending" ? "Sending" : "Send request"}</button>
        <p class="quiet" role="status">{state === "sending" ? "Sending your request." : ""}</p>
      </form>
    </main>
  );
}
