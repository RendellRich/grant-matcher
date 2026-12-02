// The deadline reminder email: the shortlisted grants due in about two weeks or three days, in one message. The date is the
// grant's earliest required step (web/src/steps.ts), and `step` says which one when it is not the final deadline.
// Used by supabase/functions/deadline-reminders.
import { noticeLines } from "../disclaimers";
import { dayWords as day, unsubscribeLink } from "./mailer";
import type { Moved } from "./stale-guard";

/** One account's reminders that are due to go out, from public.due_reminders(). */
export interface ReminderAccount {
  account_id: string;
  email: string;
  token: string;
  // client and client_label: which Consultant client the grant is on the shortlist of ('' on Pro).
  // own: the person set the date, or it is a required step's date rather than the source's close date, so the guard never
  // reads it as a moved deadline. step: which step the date is ("Letter of intent"), empty for the deadline itself.
  // moved: set by the stale-data guard (stale-guard.ts).
  items: { key: string; client?: string; client_label?: string; title: string; url: string; source: string; stage: string; due: string; days: number; own?: boolean; step?: string; moved?: Moved }[];
  /** Whether the plan is paid; a free account's reminders are held to FREE_REMINDER_CAP. Not part of the email. */
  paid?: boolean;
}

const LABEL: Record<string, string> = { fed: "Federal grant", fdn: "Foundation", fl: "State program" };
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const movedLine = (m: Moved) => `Deadline moved from ${day(m.from)} to ${day(m.to)} (${m.source}, checked ${day(m.checked)})`;
const stepOf = (x: { step?: string }) => (x.step ? `${x.step}: ` : "");
const when = (days: number) => (days === 0 ? "due today" : days === 1 ? "due tomorrow" : `due in ${days} days`);

export function reminderEmail(a: ReminderAccount, site: string, turnOff: string): { subject: string; html: string; text: string } {
  const items = [...a.items].sort((x, y) => x.days - y.days);
  const first = items[0];
  const subject = items.length === 1
    ? `Grant deadline ${when(first.days)}: ${first.title.length > 70 ? `${first.title.slice(0, 69).trimEnd()}…` : first.title}`
    : `${items.length} grant deadlines coming up, the first ${when(first.days)}`;
  // Consultant: say which client each grant is for.
  const forWho = (x: (typeof items)[number]) => (x.client_label ? ` &middot; ${esc(x.client_label)}` : "");
  const rows = items.map((x) => `
    <tr><td style="padding:14px 0;border-top:1px solid #e0e2d9">
      <div style="font-size:12px;color:#5a5e53;text-transform:uppercase;letter-spacing:.04em">${esc(LABEL[x.source] ?? "Grant")} &middot; ${esc(x.stage === "applying" ? "Applying" : "Saved")}${forWho(x)}</div>
      <a href="${esc(x.url || site)}" style="font-size:17px;font-weight:600;color:#355025">${esc(x.title)}</a>
      <div style="margin-top:4px;color:#23261f">${esc(stepOf(x))}<strong>${esc(day(x.due))}</strong>, ${esc(when(x.days))}</div>${x.moved ? `
      <div style="margin-top:4px;color:#23261f">${esc(movedLine(x.moved))}</div>` : ""}
    </td></tr>`).join("");
  const notes = noticeLines(items.map((x) => x.key));
  const noteRows = notes.map((n) => `<tr><td style="padding:12px 0;border-top:1px solid #e0e2d9;font-size:13px;color:#23261f">${esc(n)}</td></tr>`).join("");
  const html = `<!DOCTYPE html><html lang="en"><body style="margin:0;background:#fcfcfa">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;font:16px/1.5 Arial,Helvetica,sans-serif;color:#23261f">
<tr><td style="padding-bottom:4px"><h1 style="margin:0;font-size:20px;line-height:1.3;font-weight:700">Grant Matcher</h1></td></tr>
<tr><td style="padding-bottom:12px">${items.length === 1 ? "A deadline on your shortlist is coming up." : "Deadlines on your shortlist are coming up."}</td></tr>
<tr><td style="padding:6px 0 4px"><h2 style="margin:0;font-size:18px;line-height:1.3;font-weight:700">${items.length === 1 ? "Coming up" : "Coming up on your shortlist"}</h2></td></tr>
${rows}
${noteRows}
<tr><td style="padding:18px 0;border-top:1px solid #e0e2d9"><a href="${esc(site)}" style="display:inline-block;background:#55642a;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none;font-weight:600">Open your shortlist</a></td></tr>
<tr><td style="font-size:13px;color:#5a5e53">Dates are the ones you set, or the earliest step the listing names (the deadline if it names none). Always confirm with the funder.<br>
Mark a grant Submitted on your shortlist and its reminders stop. You get these because you turned on deadline reminders in Grant Matcher. ${unsubscribeLink(turnOff, "Turn off deadline reminders")}<br>
Grant Matcher by Solutions by Rich LLC &middot; ren@solutionsbyrich.com</td></tr>
</table></td></tr></table></body></html>`;
  const text = [
    items.length === 1 ? "Grant Matcher: a deadline on your shortlist is coming up." : "Grant Matcher: deadlines on your shortlist are coming up.",
    "",
    "== Coming up ==",
    "",
    ...items.flatMap((x) => [x.title, `${stepOf(x)}${day(x.due)}, ${when(x.days)}${x.client_label ? ` | for ${x.client_label}` : ""}`, ...(x.moved ? [movedLine(x.moved)] : []), x.url || site, ""]),
    ...notes.flatMap((n) => [n, ""]),
    `Open your shortlist: ${site}`,
    "",
    "Mark a grant Submitted on your shortlist and its reminders stop.",
    `Turn off deadline reminders: ${turnOff}`,
  ].join("\n");
  return { subject, html, text };
}
