// The email box. Every email is off until the person turns it on; each is saved to the account only while it's on, and
// deleted when it's turned off (supabase/migrations/20261119220000_weekly_email.sql, 20261120000000_deadline_reminders.sql,
// 20261204120000_opt_in_email.sql). Paid accounts: the weekly email of new strong matches (with what changed on the shortlist)
// and deadline reminders. Free accounts: reminders for up to FREE_REMINDER_CAP grants, and a monthly note. Buttons are the
// 44px .btn, and a change is said in a polite status line so a screen reader hears it.
import { busyBtn } from "./ui";
import { useEffect, useRef, useState } from "preact/hooks";
import { emailOff, myDigest, saveClientDigest, saveDigest, saveMonthly, saveReminders, setDigestMode, type DigestInfo, type EmailKind } from "./access";
import { EMAIL_OFF_NOTE, MONTHLY_HEADING, MONTHLY_OFF, REMIND_CAPPED, REMIND_OFF, monthlyOn, remindOn } from "./plancopy";
import { isBlank } from "./rank";
import { parseProfile, type ProfileForm } from "./profile";
import { searchSignature } from "./server/preview";
import { capReminders, type ReminderItem } from "./shortlist";

function savedMatches(saved: unknown, form: ProfileForm): boolean {
  try { return searchSignature(parseProfile(JSON.stringify(saved))) === searchSignature(form); } catch { return false; }
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

export interface ClientEmailProps {
  /** The Consultant client that's open. */
  client: { id: string; label: string };
  /** Every client's open reminders, read from the account, for turning reminders on across all of them. */
  allReminders: () => Promise<{ id: string; items: ReminderItem[] }[]>;
}

export function WeeklyEmail(p: { email: string; form: ProfileForm; vector: number[] | null; reminders: ReminderItem[]; paid: boolean; clients?: ClientEmailProps | null }) {
  const [info, setInfo] = useState<DigestInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const synced = useRef<string | null>(null);
  const clientId = p.clients?.client.id ?? null;
  useEffect(() => { let live = true; void myDigest().then((d) => { if (live) setInfo(d); }); return () => { live = false; }; }, [p.email, clientId]);

  // While reminders are on, the server's copy follows the shortlist: a second after it changes, send it again.
  // On Consultant that is the open client's set; the other clients' sets stay as they are.
  const items = capReminders(p.reminders, p.paid); // a free account's reminders are the soonest few; the database holds that too
  const remindersJson = JSON.stringify([clientId, items]);
  useEffect(() => {
    if (!info?.reminders) { synced.current = null; return; }
    if (synced.current === remindersJson) return;
    const t = setTimeout(() => {
      void saveReminders(true, items, clientId).then((r) => { if (r.info) { synced.current = remindersJson; setInfo(r.info); } });
    }, 1000);
    return () => clearTimeout(t);
  }, [info?.reminders, remindersJson]);

  if (!info) return null;
  if (!p.paid) return <FreeEmail email={p.email} form={p.form} vector={p.vector} items={items} info={info} setInfo={setInfo} synced={synced} remindersJson={remindersJson} />;
  if (p.clients && info.plan === "consultant") return <ClientEmails {...p} clients={p.clients} info={info} setInfo={setInfo} synced={synced} remindersJson={remindersJson} />;
  async function run(job: () => Promise<{ info?: DigestInfo; error?: string }>, after?: () => void) {
    setBusy(true); setError(null);
    const r = await job();
    setBusy(false);
    if (r.error) setError(r.error); else if (r.info) { after?.(); setInfo(r.info); }
  }
  const blank = isBlank(p.form);
  const same = info.on && savedMatches(info.profile, p.form);
  const count = info.reminder_count ?? 0;
  return (
    <section class="note weekly" aria-label="Email">
      <h2 class="weekly-h">Weekly email</h2>
      {info.on ? (
        <p>On. Each week we email {p.email} the new strong matches for {same ? "this profile" : "the profile you saved"}, and what changed on your saved shortlist.</p>
      ) : (
        <p>Get new strong matches for this profile by email each week.</p>
      )}
      <div class="weekly-actions">
        {!info.on ? (
          <button type="button" class="btn" {...busyBtn(busy || blank, () => void run(() => saveDigest(p.form, p.vector, true)))}>{blank ? "Search first" : "Email me weekly"}</button>
        ) : (
          <>
            {!same && !blank ? <button type="button" class="btn" {...busyBtn(busy, () => void run(() => saveDigest(p.form, p.vector, true)))}>Use this profile instead</button> : null}
            <button type="button" class="btn" {...busyBtn(busy, () => void run(() => saveDigest(p.form, p.vector, false)))}>Turn off</button>
          </>
        )}
      </div>

      <h2 class="weekly-h weekly-h2">Deadline reminders</h2>
      {info.reminders ? (
        <p>On. We email {p.email} 14 days and 3 days before {count ? `each of the ${plural(count, "deadline")} on your shortlist` : "each deadline you add to your shortlist"}. Mark a grant Submitted and its reminders stop.</p>
      ) : (
        <p>Get an email 14 days and 3 days before each deadline on your shortlist.</p>
      )}
      <div class="weekly-actions">
        {!info.reminders ? (
          <button type="button" class="btn" {...busyBtn(busy, () => void run(() => saveReminders(true, items), () => { synced.current = remindersJson; }))}>Remind me of deadlines</button>
        ) : (
          <button type="button" class="btn" {...busyBtn(busy, () => void run(() => saveReminders(false, [])))}>Turn off</button>
        )}
      </div>
      {error ? <p class="warn-text" role="alert">{error}</p> : null}
    </section>
  );
}

const OFF_TEXT: Record<EmailKind, { ask: string; what: string; done: string }> = {
  monthly: {
    ask: "Turn off the monthly note?",
    what: "You'll stop getting the monthly note, and the profile saved for it is deleted.",
    done: "The monthly note is off. You can turn it back on any time from Grant Matcher.",
  },
  weekly: {
    ask: "Turn off the weekly email?",
    what: "You'll stop getting the weekly email of new matches, and the profile saved for it is deleted.",
    done: "The weekly email is off. You can turn it back on any time from Grant Matcher.",
  },
  reminders: {
    ask: "Turn off deadline reminders?",
    what: "You'll stop getting deadline reminders, and the shortlist dates saved for them are deleted.",
    done: "Deadline reminders are off. You can turn them back on any time from Grant Matcher.",
  },
};

/** Opened from an email's "Turn it off" link: one press turns that email off. */
export function EmailOff(p: { kind: EmailKind; token: string }) {
  const [state, setState] = useState<"ask" | "busy" | "done" | "failed">("ask");
  const t = OFF_TEXT[p.kind];
  if (state === "done") return <p class="note" role="status">{t.done}</p>;
  return (
    <section class="note weekly" aria-labelledby="email-off-h">
      <h2 id="email-off-h" class="weekly-h">{t.ask}</h2>
      <p>{t.what}</p>
      <div class="weekly-actions">
        <button type="button" class="btn" {...busyBtn(state === "busy", async () => { setState("busy"); setState((await emailOff(p.kind, p.token)) ? "done" : "failed"); })}>Turn it off</button>
      </div>
      {state === "failed" ? <p class="warn-text" role="alert">That didn't work. Try again, or email ren@solutionsbyrich.com.</p> : null}
    </section>
  );
}

/** A free account's email: reminders for up to FREE_REMINDER_CAP grants and a monthly note, both off until turned on. */
function FreeEmail(p: {
  email: string; form: ProfileForm; vector: number[] | null; items: ReminderItem[]; info: DigestInfo;
  setInfo: (d: DigestInfo) => void; synced: { current: string | null }; remindersJson: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const mainBtn = useRef<HTMLButtonElement>(null);
  async function run(job: () => Promise<{ info?: DigestInfo; error?: string }>, done: string, after?: () => void) {
    setBusy(true); setError(null); setSaid("");
    const r = await job();
    setBusy(false);
    if (r.error) setError(r.error); else if (r.info) { after?.(); p.setInfo(r.info); setSaid(done); }
  }
  const blank = isBlank(p.form);
  const count = p.info.reminder_count ?? 0;
  const same = Boolean(p.info.monthly) && savedMatches(p.info.monthly_profile, p.form);
  return (
    <section class="note weekly" aria-label="Email">
      <p>{EMAIL_OFF_NOTE}</p>
      <h2 class="weekly-h">Deadline reminders</h2>
      <p>{p.info.reminders ? remindOn(p.email, count) : REMIND_OFF}{p.info.reminders && count >= (p.info.reminder_cap ?? Infinity) ? ` ${REMIND_CAPPED}` : ""}</p>
      <div class="weekly-actions">
        {!p.info.reminders
          ? <button type="button" class="btn" {...busyBtn(busy, () => void run(() => saveReminders(true, p.items), "Deadline reminders are on.", () => { p.synced.current = p.remindersJson; }))}>Remind me of deadlines</button>
          : <button type="button" class="btn" {...busyBtn(busy, () => void run(() => saveReminders(false, []), "Deadline reminders are off."))}>Turn off reminders</button>}
      </div>

      <h2 class="weekly-h weekly-h2">{MONTHLY_HEADING}</h2>
      <p>{p.info.monthly ? monthlyOn(p.email) : MONTHLY_OFF}</p>
      <div class="weekly-actions">
        {/* One button is the same element whether the note is on or off (only its label and action change), so keyboard focus
            stays on it. The second button exists only while on with another profile; when it goes, focus moves to the first. */}
        <button type="button" class="btn" ref={mainBtn} {...(p.info.monthly
          ? busyBtn(busy, () => void run(() => saveMonthly(p.form, p.vector, false), "The monthly note is off."))
          : busyBtn(busy || blank, () => void run(() => saveMonthly(p.form, p.vector, true), "The monthly note is on.")))}>
          {p.info.monthly ? "Turn off the monthly note" : blank ? "Search first" : "Send me the monthly note"}
        </button>
        {p.info.monthly && !same && !blank
          ? <button type="button" class="btn" {...busyBtn(busy, () => void run(() => saveMonthly(p.form, p.vector, true), "The monthly note now uses this profile.", () => mainBtn.current?.focus()))}>Use this profile instead</button>
          : null}
      </div>
      <p class="sr-only" role="status">{said}</p>
      {error ? <p class="warn-text" role="alert">{error}</p> : null}
    </section>
  );
}

/** Consultant: the weekly email for each client (one email each, or one combined), and reminders for every client. */
function ClientEmails(p: {
  email: string; form: ProfileForm; reminders: ReminderItem[]; clients: ClientEmailProps; info: DigestInfo;
  setInfo: (d: DigestInfo) => void; synced: { current: string | null }; remindersJson: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const all = p.info.clients ?? [];
  const me = all.find((c) => c.id === p.clients.client.id);
  const onCount = all.filter((c) => c.on).length;
  const ready = Boolean(me?.ready) || !isBlank(p.form);
  const name = p.clients.client.label;
  const [mode, setMode] = useState<"each" | "combined" | null>(null); // the choice just made, until the account answers
  const shownMode = mode ?? p.info.mode ?? "each";
  async function run(job: () => Promise<{ info?: DigestInfo; error?: string }>, after?: () => void) {
    setBusy(true); setError(null);
    const r = await job();
    setBusy(false);
    if (r.error) setError(r.error); else if (r.info) { after?.(); p.setInfo(r.info); }
  }
  async function remindAll(): Promise<{ info?: DigestInfo; error?: string }> {
    const sets = await p.clients.allReminders();
    let last: { info?: DigestInfo; error?: string } = { error: "Couldn't save that. Try again in a minute." };
    for (const s of sets) {
      last = await saveReminders(true, s.items, s.id);
      if (last.error) return last;
    }
    return last;
  }
  return (
    <section class="note weekly" aria-label="Email">
      <h2 class="weekly-h">Weekly email</h2>
      {me?.on ? (
        <p>On for <strong>{name}</strong>. Each week we email {p.email} the new strong matches for this client's saved profile.</p>
      ) : (
        <p>Get new strong matches for <strong>{name}</strong> by email each week, from this client's saved profile.</p>
      )}
      <div class="weekly-actions">
        {me?.on
          ? <button type="button" class="btn" {...busyBtn(busy, () => void run(() => saveClientDigest(p.clients.client.id, false)))}>Turn off for this client</button>
          : <button type="button" class="btn" {...busyBtn(busy || !ready, () => void run(() => saveClientDigest(p.clients.client.id, true)))}>{ready ? "Email me weekly for this client" : "Search first"}</button>}
      </div>
      {all.length > 1 ? (
        <fieldset class="field email-mode">
          <legend class="label">{onCount === 1 ? "1 client gets" : `${onCount} clients get`} the weekly email</legend>
          {(["each", "combined"] as const).map((m) => (
            <label class="check" key={m}>
              <input type="radio" name="digest-mode" checked={shownMode === m} aria-disabled={busy ? "true" : undefined}
                     onChange={() => { if (busy) return; setMode(m); void run(() => setDigestMode(m), () => setMode(null)).then(() => setMode(null)); }} />
              <span>{m === "each" ? "One email per client" : "One combined email, with a section for each client"}</span>
            </label>
          ))}
        </fieldset>
      ) : null}

      <h2 class="weekly-h weekly-h2">Deadline reminders</h2>
      {p.info.reminders ? (
        <p>On for every client. We email {p.email} 14 days and 3 days before each deadline on a client's shortlist, and say which client it's for. Mark a grant Submitted and its reminders stop.</p>
      ) : (
        <p>Get an email 14 days and 3 days before each deadline on any client's shortlist.</p>
      )}
      <div class="weekly-actions">
        {!p.info.reminders
          ? <button type="button" class="btn" {...busyBtn(busy, () => void run(remindAll, () => { p.synced.current = p.remindersJson; }))}>Remind me of deadlines</button>
          : <button type="button" class="btn" {...busyBtn(busy, () => void run(() => saveReminders(false, [])))}>Turn off</button>}
      </div>
      {error ? <p class="warn-text" role="alert">{error}</p> : null}
    </section>
  );
}
