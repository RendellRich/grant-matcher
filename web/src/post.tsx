// "Post your grant": the funder's form, the posting rules, and the "Posted by funders" tab. Reached from the footer by
// #/post-grant and #/posting-rules; the matcher stays mounted underneath, so nobody loses a profile by looking.
import { useEffect, useRef, useState } from "preact/hooks";
import { SUPABASE_KEY, SUPABASE_URL } from "./access";
import { awardText, httpsHost, LIMITS, ORG_TYPES, POSTED_LABEL, POSTED_TITLE, SUPPORT_KINDS, validateRemoval, validateSubmission, type PostedRec } from "./posting";
import { POST_PRIVACY } from "./plancopy";
import { STATES, STATE_NAMES } from "./profile";
import { busyBtn, ScoreRule } from "./ui";
import type { FloridaRec, Scored } from "./score";

// Each page is its own hash route (#/plans), so a reload or a shared link lands on it, and the matcher stays mounted underneath.
const PAGES = ["post-grant", "posting-rules", "remove-posting", "plans", "privacy", "terms", "correct"] as const;
export type Page = (typeof PAGES)[number] | "";
/** Each view's own document title (WCAG 2.4.2): the page's heading, then the product's name. */
const TITLES: Record<(typeof PAGES)[number], string> = {
  "post-grant": "Post your grant", "posting-rules": "Posting rules", "remove-posting": "Request removal of a posting",
  plans: "Plans and prices", privacy: "Privacy", terms: "Terms", correct: "Ask for a correction or removal",
};
export const HOME_TITLE = "Grant Matcher for small nonprofits"; // as index.html has it
export const titleFor = (page: Page): string => (page ? `${TITLES[page]} | Grant Matcher` : HOME_TITLE);
const pageOf = (hash: string): Page => PAGES.find((p) => hash.split("?")[0] === `#/${p}`) ?? ""; // #/correct carries the card's name and EIN

export function usePage(): Page {
  const [page, setPage] = useState<Page>(() => pageOf(location.hash));
  useEffect(() => {
    const on = () => { setPage(pageOf(location.hash)); if (pageOf(location.hash)) window.scrollTo(0, 0); };
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  return page;
}

/** The way back to the matcher. The link goes away with the page, so focus is put on the results first. */
export const Back = () => (
  <a class="post-back" href="#" onClick={() => { window.setTimeout(() => document.getElementById("results")?.focus(), 80); }}>Back to Grant Matcher</a>
);

/** The footer's two links. */
export const PostLinks = () => (
  <p><a href="#/post-grant">Funders: post your grant</a> <span aria-hidden="true">·</span> <a href="#/posting-rules">Posting rules</a></p>
);

/** What a funder can count on, said on the form and on the rules page. */
const Promises = () => (
  <>
    <h2>Our promises to funders</h2>
    <ul class="rules">
      <li>Posting is free.</li>
      <li>Posted calls are free to every nonprofit, with or without an account.</li>
      <li>No paid placement. Ranking is by fit only.</li>
      <li>We never sell funder data.</li>
      <li>No outreach: we will not contact you to sell you anything.</li>
      <li>To remove a listing, use <a href="#/remove-posting">Request removal of a posting</a>. To correct one, ask for its removal, then post it again.</li>
    </ul>
  </>
);

export function RulesPage() {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <main class="post-page" aria-labelledby="rules-h">
      <Back />
      <h1 id="rules-h" tabIndex={-1} ref={ref}>Posting rules</h1>
      <p>Funders and companies can post the grants and support they offer on Grant Matcher. Posting is free. These rules keep the list useful to small nonprofits.</p>
      <ul class="rules">
        <li><strong>Real opportunities only.</strong> Post a program that exists and that a nonprofit can apply to now or soon. No ads, no tests, no lead collection.</li>
        <li><strong>Free to post.</strong> We never charge a funder to list a program.</li>
        <li><strong>No fees for applicants.</strong> A posting that charges applicants to apply, to be considered or to be listed is rejected.</li>
        <li><strong>No personal data.</strong> Do not put names of people, personal email addresses, phone numbers or street addresses in any public field. The apply link goes to your own site, which can say whom to contact.</li>
        <li><strong>Your own site.</strong> The apply link should be on your organization's website. If it is not, a person looks at it twice before it is listed.</li>
        <li><strong>We may edit or reject.</strong> We may shorten text for length, or reject a posting without a reason. A posting is not listed until a person approves it.</li>
        <li><strong>Posted by the funder.</strong> Each listing says so, and says Grant Matcher has not verified every detail. Listings drop off the site when their deadline passes. Rolling programs stay until we remove them.</li>
        <li><strong>Your contact email stays private.</strong> It is for the Grant Matcher team only. It is never shown on the site, and posting a grant sends no email: we do not send confirmations, and we will not email you about your posting. (Grant Matcher accounts can opt in to their own reminder emails. They go only to the account's own sign-in address and never use a posting's contact email.) We also keep a one-way hash of your network address, only to limit how many postings one place can send. The hash is cleared 90 days after you send it, and your email 90 days after we approve or reject the posting. Rejected postings are deleted, and so are ones nobody reviewed within 60 days.</li>
        <li><strong>Taking a posting down.</strong> The funder can ask at any time with <a href="#/remove-posting">Request removal of a posting</a>. A person reads it and removes the posting. There is no email either way.</li>
      </ul>
      <Promises />
      <p><a class="btn" href="#/post-grant">Post your grant</a> <a class="btn" href="#/remove-posting">Request removal of a posting</a></p>
    </main>
  );
}

type Form = Record<string, string | boolean | string[]>;
const EMPTY: Form = {
  org_name: "", org_website: "", program_name: "", funds: "", who_can_apply: "", org_types: [], states: [], counties: "",
  award_min: "", award_max: "", deadline: "", rolling: false, apply_url: "", support_kind: "grant", contact_email: "", agree: false, url_confirm: "",
};

function Field(p: { id: string; label: string; hint?: string; error?: string; optional?: boolean; children: preact.ComponentChildren }) {
  return (
    <div class="field">
      <label for={p.id}>{p.label}{p.optional ? <span class="quiet"> (optional)</span> : null}</label>
      {p.hint ? <p class="hint" id={`${p.id}-hint`}>{p.hint}</p> : null}
      {p.children}
      {p.error ? <p class="error" id={`${p.id}-err`}>{p.error}</p> : null}
    </div>
  );
}

export function PostGrantPage() {
  const [f, setF] = useState<Form>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [state, setState] = useState<"idle" | "sending" | "done" | "failed">("idle");
  const [message, setMessage] = useState("");
  const h1 = useRef<HTMLHeadingElement>(null);
  const summary = useRef<HTMLDivElement>(null);
  useEffect(() => h1.current?.focus(), []);
  const set = (k: string, v: string | boolean | string[]) => setF((x) => ({ ...x, [k]: v }));
  const text = (k: string) => (e: Event) => set(k, (e.target as HTMLInputElement).value);
  const toggle = (k: "org_types" | "states", v: string) => { const cur = f[k] as string[]; set(k, cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v]); };
  const allStates = (f.states as string[]).length === STATES.length;
  const props = (id: string, key = id) => ({
    id, "aria-invalid": errors[key] ? ("true" as const) : undefined,
    "aria-describedby": [errors[key] ? `${id}-err` : "", `${id}-hint`].filter(Boolean).join(" ") || undefined,
  });

  async function submit(e: Event) {
    e.preventDefault();
    if (state === "sending") return;
    const v = validateSubmission(f);
    if (!v.ok && !v.honeypot) {
      setErrors(v.errors); setState("idle");
      window.requestAnimationFrame(() => summary.current?.focus());
      return;
    }
    setErrors({}); setState("sending"); setMessage("");
    try {
      const res = await fetch(`${SUPABASE_URL}/functions/v1/post-grant`, {
        method: "POST", headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` }, body: JSON.stringify(f),
      });
      const body = (await res.json().catch(() => ({}))) as { errors?: Record<string, string>; error?: string };
      if (res.ok) { setState("done"); window.requestAnimationFrame(() => h1.current?.focus()); return; }
      if (body.errors) { setErrors(body.errors); setState("idle"); window.requestAnimationFrame(() => summary.current?.focus()); return; }
      setState("failed"); setMessage(body.error ?? "Posting is unavailable right now. Please try again later.");
    } catch {
      setState("failed"); setMessage("We could not reach the server. Check your connection and try again.");
    }
  }

  if (state === "done") {
    return (
      <main class="post-page" aria-labelledby="post-h">
        <Back />
        <h1 id="post-h" tabIndex={-1} ref={h1}>Thank you</h1>
        <p role="status" class="note">We received your posting. A person at Grant Matcher reads each one, so it is not listed yet. Posting sends no email, so you will not hear from us by email. Check back on the Posted by funders tab in a few days.</p>
        <p><a class="btn" href="#">Back to Grant Matcher</a></p>
      </main>
    );
  }
  const list = Object.entries(errors);
  return (
    <main class="post-page" aria-labelledby="post-h">
      <Back />
      <h1 id="post-h" tabIndex={-1} ref={h1}>Funders: post your grant</h1>
      <p>Offer a grant, sponsorship or in-kind support to small nonprofits. Posting is free. Read the <a href="#/posting-rules">posting rules</a> first. Everything here except your contact email is public once a person approves it. To take a posting down, use <a href="#/remove-posting">Request removal of a posting</a>.</p>
      <p class="quiet" id="post-privacy">{POST_PRIVACY}</p>
      <Promises />
      <form class="post-form" onSubmit={submit} noValidate>
        {list.length ? (
          <div class="error-summary" role="alert" tabIndex={-1} ref={summary}>
            <p><strong>Fix {list.length === 1 ? "this" : `these ${list.length}`} before sending:</strong></p>
            <ul>{list.map(([k, m]) => <li key={k}>{m}</li>)}</ul>
          </div>
        ) : null}
        <fieldset class="field"><legend class="label">Your organization</legend>
          <Field id="org_name" label="Organization name" error={errors.org_name}>
            <input type="text" {...props("org_name")} maxLength={LIMITS.org_name[1]} value={f.org_name as string} onInput={text("org_name")} autoComplete="organization" />
          </Field>
          <Field id="org_website" label="Organization website" hint="Start with https://" error={errors.org_website}>
            <input type="text" inputMode="url" {...props("org_website")} maxLength={LIMITS.org_website[1]} value={f.org_website as string} onInput={text("org_website")} placeholder="https://www.example.org" autoComplete="url" />
          </Field>
        </fieldset>
        <fieldset class="field"><legend class="label">The program</legend>
          <Field id="program_name" label="Program name" error={errors.program_name}>
            <input type="text" {...props("program_name")} maxLength={LIMITS.program_name[1]} value={f.program_name as string} onInput={text("program_name")} />
          </Field>
          <Field id="support_kind" label="Kind of support" error={errors.support_kind}>
            <select {...props("support_kind")} value={f.support_kind as string} onChange={text("support_kind")}>
              {Object.entries(SUPPORT_KINDS).map(([k, label]) => <option value={k} key={k}>{label}</option>)}
            </select>
          </Field>
          <Field id="funds" label="What it funds" hint="Public. No names, email addresses, phone numbers or web addresses." error={errors.funds}>
            <textarea rows={4} {...props("funds")} maxLength={LIMITS.funds[1]} value={f.funds as string} onInput={text("funds")} />
          </Field>
          <Field id="who_can_apply" label="Who can apply" hint="For example: small youth-serving nonprofits with a budget under $1 million." error={errors.who_can_apply}>
            <textarea rows={3} {...props("who_can_apply")} maxLength={LIMITS.who_can_apply[1]} value={f.who_can_apply as string} onInput={text("who_can_apply")} />
          </Field>
        </fieldset>
        <fieldset class={`field check-group${errors.org_types ? " has-error" : ""}`} aria-describedby={errors.org_types ? "org_types-err" : undefined}>
          <legend class="label">Types of organization that can apply</legend>
          <div class="checks">
            {ORG_TYPES.map((t) => (
              <label class="check" key={t}><input type="checkbox" checked={(f.org_types as string[]).includes(t)} onChange={() => toggle("org_types", t)} />{t}</label>
            ))}
          </div>
          {errors.org_types ? <p class="error" id="org_types-err">{errors.org_types}</p> : null}
        </fieldset>
        <fieldset class="field check-group" aria-describedby={errors.states ? "states-err" : "states-hint"}>
          <legend class="label">States where applicants can be based</legend>
          <p class="hint" id="states-hint">Choose every state, or only the ones you serve.</p>
          <label class="check"><input type="checkbox" checked={allStates} onChange={() => set("states", allStates ? [] : [...STATES])} />All states</label>
          <div class="checks states">
            {STATES.map((s) => (
              <label class="check" key={s}><input type="checkbox" checked={(f.states as string[]).includes(s)} onChange={() => toggle("states", s)} />{STATE_NAMES[s]}</label>
            ))}
          </div>
          {errors.states ? <p class="error" id="states-err">{errors.states}</p> : null}
        </fieldset>
        <Field id="counties" label="Counties served" optional hint="Leave blank if the whole state is served." error={errors.counties}>
          <input type="text" {...props("counties")} maxLength={LIMITS.counties[1]} value={f.counties as string} onInput={text("counties")} />
        </Field>
        <fieldset class="field"><legend class="label">Award size and timing</legend>
          <div class="pair">
            <Field id="award_min" label="Smallest award, dollars" optional>
              <input type="text" inputMode="numeric" {...props("award_min", "award")} value={f.award_min as string} onInput={text("award_min")} />
            </Field>
            <Field id="award_max" label="Largest award, dollars" optional>
              <input type="text" inputMode="numeric" {...props("award_max", "award")} value={f.award_max as string} onInput={text("award_max")} />
            </Field>
          </div>
          {errors.award ? <p class="error" id="award-err">{errors.award}</p> : null}
          <label class="check"><input type="checkbox" checked={f.rolling as boolean} onChange={(e) => set("rolling", (e.target as HTMLInputElement).checked)} />Rolling: no set deadline</label>
          {f.rolling ? null : (
            <Field id="deadline" label="Deadline" error={errors.deadline}>
              <input type="date" {...props("deadline")} value={f.deadline as string} onInput={text("deadline")} />
            </Field>
          )}
        </fieldset>
        <Field id="apply_url" label="How to apply: link on your own site" hint="Start with https://" error={errors.apply_url}>
          <input type="text" inputMode="url" {...props("apply_url")} maxLength={LIMITS.apply_url[1]} value={f.apply_url as string} onInput={text("apply_url")} />
        </Field>
        <Field id="contact_email" label="Contact email for the Grant Matcher team" hint="Private. Never shown on the site. Posting sends no email, so we will not write to it." error={errors.contact_email}>
          <input type="email" {...props("contact_email")} maxLength={LIMITS.contact_email[1]} value={f.contact_email as string} onInput={text("contact_email")} autoComplete="email" />
        </Field>
        <div class="hp" aria-hidden="true">
          <label>Leave this empty<input type="text" name="url_confirm" tabIndex={-1} autoComplete="off" value={f.url_confirm as string} onInput={text("url_confirm")} /></label>
        </div>
        <div class="field">
          <label class="check agree"><input type="checkbox" id="agree" aria-invalid={errors.agree ? "true" : undefined} aria-describedby={errors.agree ? "agree-err" : undefined}
            checked={f.agree as boolean} onChange={(e) => set("agree", (e.target as HTMLInputElement).checked)} />
            <span>I am allowed to share this on behalf of my organization, and I agree to the <a href="#/posting-rules">posting rules</a>.</span></label>
          {errors.agree ? <p class="error" id="agree-err">{errors.agree}</p> : null}
        </div>
        {state === "failed" ? <p class="error" role="alert">{message}</p> : null}
        <button type="submit" class="btn primary" {...busyBtn(state === "sending")}>{state === "sending" ? "Sending" : "Send for review"}</button>
        <p class="quiet" role="status">{state === "sending" ? "Sending your posting." : ""}</p>
      </form>
    </main>
  );
}

// ---------- the "Posted by funders" tab ----------

/** One card. Every field is a text child (escaped by Preact); links are rendered only when they pass the https host check. */
export function PostedItem({ rec, scored }: { rec: PostedRec; scored: Scored<FloridaRec> }) {
  const safe = (u: string) => (httpsHost(u) ? u : undefined);
  const apply = safe(rec.apply_url), site = safe(rec.org_website);
  const places = rec.states.length >= STATES.length ? "All states" : rec.states.map((s) => STATE_NAMES[s] ?? s).join(", ");
  const facts = [SUPPORT_KINDS[rec.support_kind], awardText(rec), rec.rolling ? "Rolling" : `Deadline ${rec.deadline}`, places + (rec.counties ? `: ${rec.counties}` : "")].filter(Boolean);
  return (
    <div class="funder posted-card">
      <p><ScoreRule score={scored.score} tier={scored.tier} /></p>
      <h3>{rec.program_name}</h3>
      <p class="facts"><span>{rec.org_name}</span>{facts.map((x) => <span key={x}><span class="sep" aria-hidden="true"> · </span><span class="sr-only">, </span>{x}</span>)}</p>
      <p>{rec.funds}</p>
      <p class="quiet">Who can apply: {rec.who_can_apply}</p>
      {scored.reasons.length ? <p class="quiet">Why it may fit: {scored.reasons.join(". ")}.</p> : null}
      {scored.cautions.length ? <p class="caution">Check: {scored.cautions.join(". ")}.</p> : null}
      <p class="posted-label">{POSTED_LABEL} <strong>Free for everyone.</strong></p>
      <p>
        {apply ? <a class="funder-site" href={apply} target="_blank" rel="noopener noreferrer nofollow ugc">How to apply<span class="sr-only"> for {rec.program_name} (opens in a new tab)</span></a> : null}
        {site ? <> <a class="funder-site" href={site} target="_blank" rel="noopener noreferrer nofollow ugc">Funder website<span class="sr-only"> for {rec.org_name} (opens in a new tab)</span></a></> : null}
      </p>
    </div>
  );
}

export function PostedView({ list }: { list: { rec: PostedRec; scored: Scored<FloridaRec> }[] }) {
  return (
    <>
      <p class="note"><strong>{POSTED_TITLE}.</strong> Funders and companies posted these themselves, and each card says so. They are scored the same way as other open calls and are counted apart from your grant matches. <a href="#/post-grant">Funders: post your grant</a>.</p>
      {list.length ? (
        <ul class="entries">{list.map((x) => <li key={x.rec.id}><PostedItem rec={x.rec} scored={x.scored} /></li>)}</ul>
      ) : <p class="quiet">Nothing is posted for your state right now.</p>}
    </>
  );
}

/** The funder's request to take a posting down: a moderated request through the same function. Nothing is emailed. */
export function RemovalPage() {
  const [f, setF] = useState<Record<string, string | boolean>>({ program_name: "", org_website: "", apply_url: "", contact_email: "", reason: "", agree: false, url_confirm: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [state, setState] = useState<"idle" | "sending" | "done" | "failed">("idle");
  const [message, setMessage] = useState("");
  const h1 = useRef<HTMLHeadingElement>(null);
  const summary = useRef<HTMLDivElement>(null);
  useEffect(() => h1.current?.focus(), []);
  const text = (k: string) => (e: Event) => setF((x) => ({ ...x, [k]: (e.target as HTMLInputElement).value }));
  const props = (id: string) => ({ id, "aria-invalid": errors[id] ? ("true" as const) : undefined, "aria-describedby": [errors[id] ? `${id}-err` : "", `${id}-hint`].filter(Boolean).join(" ") || undefined });

  async function submit(e: Event) {
    e.preventDefault();
    if (state === "sending") return;
    const v = validateRemoval(f);
    if (!v.ok && !v.honeypot) { setErrors(v.errors); window.requestAnimationFrame(() => summary.current?.focus()); return; }
    setErrors({}); setState("sending"); setMessage("");
    try {
      const res = await fetch(`${SUPABASE_URL}/functions/v1/post-grant`, {
        method: "POST", headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` }, body: JSON.stringify({ ...f, kind: "removal" }),
      });
      const body = (await res.json().catch(() => ({}))) as { errors?: Record<string, string>; error?: string };
      if (res.ok) { setState("done"); window.requestAnimationFrame(() => h1.current?.focus()); return; }
      if (body.errors) { setErrors(body.errors); setState("idle"); window.requestAnimationFrame(() => summary.current?.focus()); return; }
      setState("failed"); setMessage(body.error ?? "Sending is unavailable right now. Please try again later.");
    } catch { setState("failed"); setMessage("We could not reach the server. Check your connection and try again."); }
  }

  if (state === "done") {
    return (
      <main class="post-page" aria-labelledby="rm-h">
        <Back />
        <h1 id="rm-h" tabIndex={-1} ref={h1}>Request received</h1>
        <p role="status" class="note">A person at Grant Matcher will read it and remove the posting if it matches. A removal request sends no email, so you will not hear back by email. The posting leaves the site the next time the list is published.</p>
        <p><a class="btn" href="#">Back to Grant Matcher</a></p>
      </main>
    );
  }
  const list = Object.entries(errors);
  return (
    <main class="post-page" aria-labelledby="rm-h">
      <Back />
      <h1 id="rm-h" tabIndex={-1} ref={h1}>Request removal of a posting</h1>
      <p>Funders can ask for a posting to be taken down. Tell us which one. A person reads each request. Your email is private and never used to write to you. See the <a href="#/posting-rules">posting rules</a>.</p>
      <form class="post-form" onSubmit={submit} noValidate>
        {list.length ? (
          <div class="error-summary" role="alert" tabIndex={-1} ref={summary}>
            <p><strong>Fix {list.length === 1 ? "this" : `these ${list.length}`} before sending:</strong></p>
            <ul>{list.map(([k, m]) => <li key={k}>{m}</li>)}</ul>
          </div>
        ) : null}
        <div class="field"><label for="program_name">Program name, as posted</label>
          <input type="text" {...props("program_name")} maxLength={140} value={f.program_name as string} onInput={text("program_name")} />
          {errors.program_name ? <p class="error" id="program_name-err">{errors.program_name}</p> : null}</div>
        <div class="field"><label for="org_website">Organization website</label><p class="hint" id="org_website-hint">Start with https://</p>
          <input type="text" inputMode="url" {...props("org_website")} maxLength={400} value={f.org_website as string} onInput={text("org_website")} />
          {errors.org_website ? <p class="error" id="org_website-err">{errors.org_website}</p> : null}</div>
        <div class="field"><label for="apply_url">Apply link, as posted</label><p class="hint" id="apply_url-hint">Start with https://</p>
          <input type="text" inputMode="url" {...props("apply_url")} maxLength={400} value={f.apply_url as string} onInput={text("apply_url")} />
          {errors.apply_url ? <p class="error" id="apply_url-err">{errors.apply_url}</p> : null}</div>
        <div class="field"><label for="contact_email">Contact email for the Grant Matcher team</label><p class="hint" id="contact_email-hint">Private. Never shown on the site. Posting sends no email, so we will not write to it.</p>
          <input type="email" {...props("contact_email")} maxLength={254} value={f.contact_email as string} onInput={text("contact_email")} autoComplete="email" />
          {errors.contact_email ? <p class="error" id="contact_email-err">{errors.contact_email}</p> : null}</div>
        <div class="field"><label for="reason">Reason <span class="quiet">(optional, private)</span></label>
          <textarea rows={3} {...props("reason")} maxLength={300} value={f.reason as string} onInput={text("reason")} />
          {errors.reason ? <p class="error" id="reason-err">{errors.reason}</p> : null}</div>
        <div class="hp" aria-hidden="true">
          <label>Leave this empty<input type="text" name="url_confirm" tabIndex={-1} autoComplete="off" value={f.url_confirm as string} onInput={text("url_confirm")} /></label>
        </div>
        <div class="field">
          <label class="check agree"><input type="checkbox" id="agree" aria-invalid={errors.agree ? "true" : undefined} aria-describedby={errors.agree ? "agree-err" : undefined}
            checked={f.agree as boolean} onChange={(e) => setF((x) => ({ ...x, agree: (e.target as HTMLInputElement).checked }))} />
            <span>I represent the funder that posted this.</span></label>
          {errors.agree ? <p class="error" id="agree-err">{errors.agree}</p> : null}
        </div>
        {state === "failed" ? <p class="error" role="alert">{message}</p> : null}
        <button type="submit" class="btn primary" {...busyBtn(state === "sending")}>{state === "sending" ? "Sending" : "Send request"}</button>
        <p class="quiet" role="status">{state === "sending" ? "Sending your request." : ""}</p>
      </form>
    </main>
  );
}
