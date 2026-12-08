// Accounts and the search gate. A visitor sees a preview (the counts and three results), a free account the counts
// and the ten best in each source; a Pro or Consultant account gets short-lived links to its state's data files and
// ranks them here, as before. Sign-in
// is by a code sent to the person's email, so it works inside ETO's page too, where a link would open a tab
// that can't see the framed page's sign-in. ETO's Owner/Admin page signs its person in itself (etoSignIn).
import { createClient, type Session } from "@supabase/supabase-js";
import type { Entry, SourceKey } from "./entries";
import { NOTICE_HIDDEN } from "./lanes";
import type { ProfileForm } from "./profile";
import type { Counts } from "./server/preview";
import type { FreeProspects } from "./server/prospects-preview";
import type { PlanView } from "../../supabase/functions/_shared/billing-core";
import { CODE_BAD, COOLDOWN } from "./plancopy";

// Both are public by design: the publishable key only lets the page call what row level security allows.
export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL || "https://lthfecwgvpekrjjqszof.supabase.co";
export const SUPABASE_KEY: string = import.meta.env.VITE_SUPABASE_KEY || "sb_publishable_S2pcGw5_agbrzxP5u-JKvQ_8xcHBIqz";
/** Where the plans and the waitlist are. */
export const PLANS_URL = "https://solutionsbyrich.com/grant-matcher/";

export const supabase = SUPABASE_KEY
  // PKCE, and reading the session from the address bar, so Sign in with Google can come back to the page.
  ? createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "pkce", storageKey: "gm-auth" } })
  : null;

export interface FileLink { name: string; json: string; f16: string; version: string }
export type Gate =
  | { state: "idle" }
  | { state: "checking" }
  | { state: "full"; files: Partial<Record<SourceKey, FileLink | null>>; plan: string | null }
  | { state: "preview"; reason: "visitor" | "free"; counts: Partial<Record<SourceKey, Counts>>; source: SourceKey | null;
      lists: Partial<Record<SourceKey, Entry[]>>; plan: string | null; meter?: Meter; notice?: string; noticeHidden?: boolean; prospects?: FreeProspects }
  | { state: "error"; message: string };

/** A free account's meter, only while the server has it switched on: full grants left, and the day more arrive. */
export interface Meter { left: number; resets: string }

export async function currentSession(): Promise<Session | null> {
  if (!supabase) return null;
  try { return (await supabase.auth.getSession()).data.session; } catch { return null; }
}

const tracked = new Set<string>();
/** Counts a funnel event (supabase/functions/_shared/funnel.ts): the event's name only, never who or what. Once per
 *  `once` on each page load. */
export function track(event: string, once: string = event): void {
  if (typeof window === "undefined" || !SUPABASE_KEY || tracked.has(once)) return;
  tracked.add(once);
  void fetch(`${SUPABASE_URL}/functions/v1/search`, {
    method: "POST", keepalive: true, headers: { Authorization: `Bearer ${SUPABASE_KEY}`, apikey: SUPABASE_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ event }),
  }).catch(() => { /* a count that doesn't arrive is only a count */ });
}

async function askSearch(body: unknown, signal?: AbortSignal): Promise<Response> {
  const session = await currentSession();
  return fetch(`${SUPABASE_URL}/functions/v1/search`, {
    method: "POST", signal,
    headers: { Authorization: `Bearer ${session?.access_token ?? SUPABASE_KEY}`, apikey: SUPABASE_KEY, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export interface Opened { opened: "ok" | "full" | "gone"; entry?: Entry; meter: Meter }
/** Opens one closed card (the meter). A Gate comes back when the server answered with a plain search instead (the meter
 *  couldn't be reached or is switched off, signed out, or now paid): show that. null: it didn't get through. */
export async function openGrant(form: ProfileForm, vector: number[] | null, open: string): Promise<Opened | Gate | null> {
  try {
    const res = await askSearch({ form, vector, open });
    if (!res.ok) return null;
    const body = await res.json();
    return body?.opened && body.meter ? (body as Opened) : toGate(body);
  } catch { return null; }
}

/** How long the one retry waits. */
export const RETRY_MS = 1000;

/** Asks the gate for this profile. A dropped connection or a server error (Supabase answers 546 at its compute limit)
 *  is asked once more before it counts as a failure. `own`: the profile is the person's,
 *  not an example, so a free account may claim its one funder-to-approach sample on it. */
export async function search(form: ProfileForm, vector: number[] | null, signal?: AbortSignal, own = false): Promise<Gate> {
  if (!SUPABASE_KEY) return { state: "error", message: "Search isn't set up on this copy of the site." };
  const ask = () => askSearch({ form, vector, ...(own ? { own } : {}) }, signal);
  let res = await ask().catch(() => null);
  if (!res || res.status >= 500) {
    console.log(`Search ${res ? `answered ${res.status}` : "didn't connect"}; asking once more.`);
    await new Promise((r) => setTimeout(r, RETRY_MS));
    signal?.throwIfAborted(); // a newer search took over while this one waited
    res = await ask().catch((e) => { if (signal?.aborted) throw e; return null; });
    if (!res) {
      console.log("Search didn't connect again.");
      return { state: "error", message: "Search is unavailable right now. Check your connection and try again." };
    }
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.log(`Search answered ${res.status}.`);
    return { state: "error", message: body.error ?? "Search is unavailable right now. Try again in a minute." };
  }
  return toGate(body);
}

function toGate(body: any): Gate {
  if (body.access === "full") return { state: "full", files: body.files ?? {}, plan: body.plan ?? null };
  const lists = body.lists && typeof body.lists === "object" ? body.lists : {};
  return {
    state: "preview", reason: body.reason === "free" ? "free" : "visitor", counts: body.counts ?? {}, source: body.source ?? null,
    lists: Object.fromEntries(Object.entries(lists).filter(([, v]) => Array.isArray(v))), plan: body.plan ?? null,
    ...(body.meter ? { meter: body.meter as Meter } : {}),
    // Absent from an older search function: the page then draws no section and promises nothing.
    ...(Array.isArray(body.prospects?.rows) ? { prospects: body.prospects as FreeProspects } : {}),
    ...(typeof body.notice === "string" ? { notice: body.notice, noticeHidden: body.noticeHidden === true } : {}),
  };
}

/** A sign-in code with everything but its digits taken out: "123-456" and " 123 456 " both read 123456. */
export const cleanCode = (code: string): string => code.replace(/\D/g, "");

/** Sends a sign-in code. New emails get an account. */
export async function sendCode(email: string): Promise<string | null> {
  if (!supabase) return "Sign-in isn't set up on this copy of the site.";
  const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
  if (!error) { track("signup_started"); return null; }
  return /rate|too many|seconds/i.test(error.message) ? COOLDOWN : "That code couldn't be sent. Check the email address and try again.";
}

export async function verifyCode(email: string, code: string): Promise<string | null> {
  if (!supabase) return "Sign-in isn't set up on this copy of the site.";
  const { error } = await supabase.auth.verifyOtp({ email, token: cleanCode(code), type: "email" });
  if (!error) track("code_verified");
  return error ? CODE_BAD : null;
}

/** ETO's signed handoff (supabase/functions/eto-signin), only ever called from inside ETO's page. The function checks
 *  the assertion and, for ETO's email, opens full search results for 12 hours and returns a one-time token, which
 *  signs this page in unless it already is that email. True when the page is signed in as ETO's email, false to
 *  carry on with the normal sign-in. */
export async function etoSignIn(assertion: string): Promise<boolean> {
  if (!supabase || !SUPABASE_KEY) return false;
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/eto-signin`, {
      method: "POST",
      headers: { Authorization: `Bearer ${SUPABASE_KEY}`, apikey: SUPABASE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ assertion }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || typeof body.email !== "string" || typeof body.token_hash !== "string") return false;
    if ((await currentSession())?.user.email?.toLowerCase() === body.email.toLowerCase()) return true;
    const { error } = await supabase.auth.verifyOtp({ token_hash: body.token_hash, type: "magiclink" });
    return !error;
  } catch { return false; }
}

/** True when Sign in with Google is switched on for the project (Supabase's public auth settings). */
export async function googleEnabled(): Promise<boolean> {
  if (!SUPABASE_KEY) return false;
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_KEY } });
    return res.ok && (await res.json())?.external?.google === true;
  } catch { return false; }
}

/** Goes to Google to sign in, and comes back to this page. An account that signed in by email code before is the
 *  same account when the Google email matches. Returns an error to show, or nothing while the page leaves. */
export async function signInWithGoogle(): Promise<string | null> {
  if (!supabase) return "Sign-in isn't set up on this copy of the site.";
  const back = `${window.location.origin}${window.location.pathname}`;
  const { error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: back } });
  return error ? "Google sign-in isn't available right now. Use the email code instead." : null;
}

/** What Google or Supabase said when a sign-in came back with an error (?error_description=), taken out of the
 *  address bar. A successful return's ?code= is left for the sign-in library, and cleared once signed in. */
export function takeSignInReturn(): string | null {
  try {
    const url = new URL(window.location.href);
    const problem = url.searchParams.get("error_description") ?? url.searchParams.get("error");
    let changed = false;
    for (const k of ["error", "error_code", "error_description"]) if (url.searchParams.has(k)) { url.searchParams.delete(k); changed = true; }
    if (changed) history.replaceState(null, "", url.toString());
    return problem ? "Google sign-in didn't finish. Try again, or use the email code." : null;
  } catch { return null; }
}

/** Takes a used ?code= (from Sign in with Google) out of the address bar. */
function clearCodeParam(): void {
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("code")) return;
    url.searchParams.delete("code");
    history.replaceState(null, "", url.toString());
  } catch { /* */ }
}

/** Remembers on the account that this person hid the meter notice for this start day, so it stays hidden on any device.
 *  A save that fails only means the notice shows again on a later visit. */
export function hideMeterNotice(start: string): void {
  void supabase?.auth.updateUser({ data: { [NOTICE_HIDDEN]: start } }).catch(() => { /* */ });
}

export async function signOut(): Promise<void> {
  await supabase?.auth.signOut();
}

export const DELETE_FAILED = "Couldn't delete your account right now. Try again in a minute.";

/** Deletes the signed-in account (supabase/functions/delete-account), then forgets the sign-in in this browser.
 *  Returns an error to show, or null once the account is gone. */
export async function deleteAccount(): Promise<string | null> {
  const session = await currentSession();
  if (!session) return "Sign in first.";
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/delete-account`, {
      method: "POST",
      headers: { Authorization: `Bearer ${session.access_token}`, apikey: SUPABASE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ confirm: true }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || body.deleted !== true) return DELETE_FAILED;
  } catch {
    return DELETE_FAILED;
  }
  await supabase?.auth.signOut({ scope: "local" }); // the sign-in no longer exists on the server
  return null;
}

/** Fires with the signed-in email (or null) now and whenever it changes. */
export function watchSession(on: (email: string | null) => void): () => void {
  if (!supabase) { on(null); return () => undefined; }
  void currentSession().then((s) => on(s?.user.email ?? null));
  const { data } = supabase.auth.onAuthStateChange((_event, s) => {
    if (s) clearCodeParam();
    on(s?.user.email ?? null);
  });
  return () => data.subscription.unsubscribe();
}

/** Starts a Pro or Consultant checkout, or opens the billing portal, and goes there. Returns an error to show. */
export async function billing(action: "checkout" | "portal", plan?: "pro" | "consultant", interval: Interval = "month", from?: string): Promise<string | null> {
  const session = await currentSession();
  if (!session) return "Sign in first.";
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/billing`, {
      method: "POST",
      headers: { Authorization: `Bearer ${session.access_token}`, apikey: SUPABASE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ action, plan, interval, from }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !body.url) return body.error ?? "Billing is unavailable right now. Try again in a minute.";
    window.location.assign(body.url);
    return null;
  } catch {
    return "Billing is unavailable right now. Check your connection and try again.";
  }
}

export const isPaid = (plan: string | null | undefined) => plan === "pro" || plan === "consultant";

export type Interval = "month" | "year";
export interface Upgrade { plan: "pro" | "consultant"; interval: Interval }

/** "pro" or "pro:year", as kept in sessionStorage. */
export function parseUpgrade(v: string | null): Upgrade | null {
  const [plan, interval] = (v ?? "").split(":");
  if (plan !== "pro" && plan !== "consultant") return null;
  return { plan, interval: interval === "year" ? "year" : "month" };
}
export const saveUpgrade = (u: Upgrade): void => {
  try { sessionStorage.setItem("gm-upgrade", u.interval === "year" ? `${u.plan}:year` : u.plan); } catch { /* */ }
};

/** A plan the person picked on the pricing page (?upgrade=pro, &interval=year for yearly), kept through sign-in. */
export function takeUpgradeParam(): Upgrade | null {
  try {
    const url = new URL(window.location.href);
    const picked = parseUpgrade(url.searchParams.get("upgrade"));
    if (picked) {
      if (url.searchParams.get("interval") === "year") picked.interval = "year";
      saveUpgrade(picked);
      url.searchParams.delete("upgrade");
      url.searchParams.delete("interval");
      history.replaceState(null, "", url.toString());
    }
    return parseUpgrade(sessionStorage.getItem("gm-upgrade"));
  } catch { return null; }
}
export function clearUpgrade(): void { try { sessionStorage.removeItem("gm-upgrade"); } catch { /* */ } }

/** True once, right after Stripe sends someone back from a payment they backed out of (?checkout=cancelled). */
export function takeCancelledParam(): boolean {
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.get("checkout") !== "cancelled") return false;
    url.searchParams.delete("checkout");
    history.replaceState(null, "", url.toString());
    return true;
  } catch { return false; }
}

/** True once, right after Stripe sends someone back from a finished checkout (?upgraded=1). */
export function takeUpgradedParam(): boolean {
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.get("upgraded") !== "1") return false;
    url.searchParams.delete("upgraded");
    history.replaceState(null, "", url.toString());
    return true;
  } catch { return false; }
}

/** The account's weekly email of new strong matches (paid plans). */
export interface DigestInfo {
  on: boolean; sent_at?: string | null; profile?: unknown; reminders?: boolean; reminder_count?: number;
  /** Whether the plan is paid, and a free account's reminder cap (null on a paid plan). The monthly note is for free accounts. */
  paid?: boolean; reminder_cap?: number | null; monthly?: boolean; monthly_profile?: unknown;
  /** Consultant: one email per client or one combined, and each client's weekly email. */
  plan?: string; mode?: "each" | "combined"; clients?: { id: string; label: string; on: boolean; ready: boolean }[];
}

export async function myDigest(): Promise<DigestInfo | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("my_digest");
  return error ? null : (data as DigestInfo);
}

/** Turns the weekly email on for this profile, or off (which deletes the saved profile). */
export async function saveDigest(form: unknown, vector: number[] | null, on: boolean): Promise<{ info?: DigestInfo; error?: string }> {
  if (!supabase) return { error: "Sign in first." };
  const { data, error } = await supabase.rpc("save_digest", { p_profile: on ? form : null, p_vector: on ? vector : null, p_on: on });
  if (error) return { error: error.message.includes("Pro") ? "The weekly email comes with Pro." : "Couldn't save that. Try again in a minute." };
  if (on) track("email_optin");
  return { info: data as DigestInfo };
}

/** Turns the free monthly note on for this profile, or off (which deletes the saved profile). */
export async function saveMonthly(form: unknown, vector: number[] | null, on: boolean): Promise<{ info?: DigestInfo; error?: string }> {
  if (!supabase) return { error: "Sign in first." };
  const { data, error } = await supabase.rpc("set_monthly", { p_profile: on ? form : null, p_vector: on ? vector : null, p_on: on });
  if (error) return { error: error.message.includes("weekly email") ? "Your plan has the weekly email instead of the monthly note." : "Couldn't save that. Try again in a minute." };
  if (on) track("email_optin");
  return { info: data as DigestInfo };
}

/** Which email a "Turn it off" link was for, and its token (?weekly-off=, ?reminders-off= or ?monthly-off=), taken out of the
 *  address bar. */
export type EmailKind = "weekly" | "reminders" | "monthly";
export function takeEmailOffParam(): { kind: EmailKind; token: string } | null {
  try {
    const url = new URL(window.location.href);
    for (const kind of ["weekly", "reminders", "monthly"] as const) {
      const t = url.searchParams.get(`${kind}-off`);
      if (!t) continue;
      url.searchParams.delete(`${kind}-off`);
      history.replaceState(null, "", url.toString());
      return /^[0-9a-f-]{36}$/i.test(t) ? { kind, token: t } : null;
    }
    return null;
  } catch { return null; }
}

/** Turns one email off for the address the link was sent to. */
export async function emailOff(kind: EmailKind, token: string): Promise<boolean> {
  const fn = kind === "reminders" ? "deadline-reminders" : "weekly-email";
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/${fn}?off=${encodeURIComponent(token)}${kind === "monthly" ? "&kind=monthly" : ""}`, { method: "POST" });
    return res.ok;
  } catch { return false; }
}

/** Turns deadline reminders on with these shortlisted grants (replacing the last set), or off. */
/** Reminders for the shortlist; on Consultant, `client` says whose shortlist it is (that client's set is replaced). */
export async function saveReminders(on: boolean, items: unknown[], client: string | null = null): Promise<{ info?: DigestInfo; error?: string }> {
  if (!supabase) return { error: "Sign in first." };
  const { data, error } = await supabase.rpc("set_reminders", { p_on: on, p_items: on ? items : [], p_id: client });
  if (error) return { error: error.message.includes("Consultant") ? "Reminders for a client come with Consultant." : "Couldn't save that. Try again in a minute." };
  if (on) track("email_optin");
  return { info: data as DigestInfo };
}

// ---------- profile and shortlist on any device (sync.ts) ----------

/** The account's saved profile and shortlist (for client `id` on Consultant), or null when signed out or unreachable. */
export async function myWorkspace(id: string | null = null): Promise<unknown | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("my_workspace", { p_id: id });
  return error ? null : data;
}

export async function saveProfileRemote(form: ProfileForm, vector: number[] | null, id: string | null = null): Promise<boolean> {
  if (!supabase) return false;
  const { data, error } = await supabase.rpc("save_profile", { p_profile: form, p_vector: vector, p_id: id });
  return !error && (data as { ok?: boolean })?.ok === true;
}

/** Saves the shortlist over version `base`. A conflict brings back the account's newer copy. */
export type ShortlistSave = { ok: true; version: number } | { ok: false; version?: number; shortlist?: unknown; off?: boolean; failed?: boolean };
export async function saveShortlistRemote(items: unknown[], base: number, id: string | null = null): Promise<ShortlistSave> {
  if (!supabase) return { ok: false, failed: true };
  const { data, error } = await supabase.rpc("save_shortlist", { p_items: items, p_base: base, p_id: id });
  if (error || !data) return { ok: false, failed: true };
  return data as ShortlistSave;
}

/** Consultant client profiles: add, rename, delete. Each returns an error to show, or the new id. */
export async function addClient(label: string): Promise<{ id?: string; error?: string }> {
  if (!supabase) return { error: "Sign in first." };
  const { data, error } = await supabase.rpc("add_client", { p_label: label });
  if (error) return { error: /keeps 10/.test(error.message) ? "You have 10 clients, the most this plan keeps." : /Name the client|Consultant|Turn on saving/.test(error.message) ? error.message : "Couldn't add that client. Try again in a minute." };
  track("client_added", `client:${(data as { id?: string })?.id}`);
  return { id: (data as { id?: string })?.id };
}
export async function renameClient(id: string, label: string): Promise<string | null> {
  if (!supabase) return "Sign in first.";
  const { error } = await supabase.rpc("rename_client", { p_id: id, p_label: label });
  return error ? (/Name the client/.test(error.message) ? error.message : "Couldn't rename that client. Try again in a minute.") : null;
}
export async function deleteClient(id: string): Promise<string | null> {
  if (!supabase) return "Sign in first.";
  const { error } = await supabase.rpc("delete_client", { p_id: id });
  return error ? (/at least one/.test(error.message) ? error.message : "Couldn't delete that client. Try again in a minute.") : null;
}

/** Turns saving to the account on, or off (which deletes the saved copies). Returns the new workspace. */
export async function setSync(on: boolean): Promise<unknown | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("set_sync", { p_on: on });
  return error ? null : data;
}

// ---------- the plan line ----------
export type { PlanView };
export interface PlanStatus { plan: string; status: string; billing: PlanView | null }

/** How a paid plan is billed and when it renews, or null when it can't be read right now. */
export async function planStatus(): Promise<PlanStatus | null> {
  const session = await currentSession();
  if (!session) return null;
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/billing`, {
      method: "POST",
      headers: { Authorization: `Bearer ${session.access_token}`, apikey: SUPABASE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ action: "status" }),
    });
    if (!res.ok) return null;
    const body = await res.json();
    return body && typeof body.plan === "string" ? (body as PlanStatus) : null;
  } catch { return null; }
}

/** Consultant: turns the weekly email on or off for one client, and picks one email per client or one combined. */
export async function saveClientDigest(id: string, on: boolean): Promise<{ info?: DigestInfo; error?: string }> {
  if (!supabase) return { error: "Sign in first." };
  const { data, error } = await supabase.rpc("save_client_digest", { p_id: id, p_on: on });
  if (error) return { error: /Search with this client/.test(error.message) ? "Search with this client's profile first, then turn the email on." : "Couldn't save that. Try again in a minute." };
  if (on) track("email_optin");
  return { info: data as DigestInfo };
}
export async function setDigestMode(mode: "each" | "combined"): Promise<{ info?: DigestInfo; error?: string }> {
  if (!supabase) return { error: "Sign in first." };
  const { data, error } = await supabase.rpc("set_digest_mode", { p_mode: mode });
  return error ? { error: "Couldn't save that. Try again in a minute." } : { info: data as DigestInfo };
}
