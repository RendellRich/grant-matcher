// The Account button in the band, and the panel it opens: a modal dialog like Sign in, so focus moves into it, Escape closes
// it and focus goes back to the button. It holds the email, the plan, Manage plan or Upgrade, saving to the account, the email
// box, Delete my account and Sign out. app.tsx makes the plan, saving and email parts, which stay mounted while the panel is
// closed (the email box keeps reminders in step with the shortlist).
// Inside ETO's page only the email and Sign out show: ETO's handoff signs in by itself, so a deleted account would come back
// at the next handoff, and billing never shows there.
import type { ComponentChildren } from "preact";
import { useRef, useState } from "preact/hooks";
import { deleteAccount, signOut } from "./access";
import { ACCOUNT_DELETE_ASK, accountDeleteWhat } from "./plancopy";
import { busyBtn, IconUser } from "./ui";

export interface AccountPanelProps {
  email: string;
  embedded: boolean;
  paid: boolean;
  billBusy: boolean;
  /** "Your plan", shown above Manage plan or Upgrade. */
  plan: ComponentChildren;
  /** Saving to the account and the email box. */
  children: ComponentChildren;
  onManage: () => void;
  onUpgrade: () => void;
  onDeleted: () => void;
}

export function AccountPanel(p: AccountPanelProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const keep = useRef<HTMLButtonElement>(null);
  const ask = useRef<HTMLButtonElement>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const open = () => { setConfirm(false); setError(""); dialog.current?.showModal?.(); };
  /** After a close, focus goes back to the Account button, unless something outside the panel already took it. */
  const closed = () => {
    setConfirm(false);
    const a = document.activeElement;
    if (!a || a === document.body || dialog.current?.contains(a)) button.current?.focus();
  };
  /** Closes the panel first, so focus is on the Account button before the next step takes it. */
  const leave = (next: () => void) => { dialog.current?.close(); button.current?.focus(); next(); };

  async function remove() {
    setBusy(true); setError("");
    const problem = await deleteAccount();
    setBusy(false);
    if (problem) { setError(problem); return; }
    dialog.current?.close();
    p.onDeleted();
  }

  return (
    <>
      <button type="button" class="band-btn sign-in" ref={button} aria-haspopup="dialog" onClick={open}><IconUser />Account</button>
      <dialog ref={dialog} class="signin account-panel" aria-labelledby="account-title" onClose={closed}
              onClick={(e) => { if ((e.target as Element).closest?.("a[href^='#']")) dialog.current?.close(); }}>
        <div class="signin-head">
          <h2 id="account-title">Account</h2>
          <button type="button" class="link-btn" onClick={() => dialog.current?.close()}>Close</button>
        </div>
        <p>Signed in as <strong class="account-who">{p.email}</strong></p>
        {p.embedded ? null : (
          <>
            {p.plan}
            <div class="weekly-actions">
              {p.paid
                ? <button type="button" class="btn" {...busyBtn(p.billBusy, () => leave(p.onManage))}>Manage plan</button>
                : <button type="button" class="btn" {...busyBtn(p.billBusy, () => leave(p.onUpgrade))}>Upgrade</button>}
            </div>
            {p.children}
            <section class="note weekly" aria-labelledby="delete-account-h">
              <h2 class="weekly-h" id="delete-account-h">Delete my account</h2>
              {!confirm ? (
                <div class="weekly-actions">
                  <button type="button" class="btn" ref={ask} onClick={() => { setConfirm(true); setError(""); window.requestAnimationFrame(() => keep.current?.focus()); }}>Delete my account</button>
                </div>
              ) : (
                <div class="guard" role="group" aria-labelledby="delete-ask" aria-describedby="delete-what">
                  <p id="delete-ask"><strong>{ACCOUNT_DELETE_ASK}</strong></p>
                  <p id="delete-what">{accountDeleteWhat(p.paid)}</p>
                  <div class="guard-actions">
                    <button type="button" class="btn" ref={keep} {...busyBtn(busy, () => { setConfirm(false); window.requestAnimationFrame(() => ask.current?.focus()); })}>Keep my account</button>
                    <button type="button" class="btn" {...busyBtn(busy, () => void remove())}>{busy ? "Deleting" : "Delete my account for good"}</button>
                  </div>
                </div>
              )}
              {error ? <p class="warn-text" role="alert">{error}</p> : null}
            </section>
          </>
        )}
        <div class="weekly-actions">
          <button type="button" class="btn" onClick={() => leave(() => void signOut())}>Sign out</button>
        </div>
      </dialog>
    </>
  );
}
