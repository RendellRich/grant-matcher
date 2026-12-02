// What every email we send has in common (M3): the one place a message goes to Resend, the one-click unsubscribe headers
// (RFC 8058), the 44px unsubscribe link, and dates in words. The weekly email, the deadline reminders and the monthly note all
// send through sendMail, so a test of this file covers every sender, and EMAIL_DRY_RUN=1 turns all three into a rehearsal
// that never reaches Resend. (A dry run is not free of side effects: the weekly and monthly jobs' take_* calls still run.)
export interface Mail { subject: string; html: string; text: string }

/** The value RFC 8058 asks for in List-Unsubscribe-Post: a mail app POSTs this to the List-Unsubscribe address. */
export const ONE_CLICK = "List-Unsubscribe=One-Click";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** "2027-01-20" as "January 20, 2027": dates in our own words are never numbers alone. */
export const dayWords = (ymd: string) => { const [y, m, d] = ymd.split("-").map(Number); return `${MONTHS[m - 1]} ${d}, ${y}`; };

/** The turn-off link at the foot of an email. A block 44px high, so a thumb finds it. */
export const unsubscribeLink = (url: string, label: string) =>
  `<a href="${esc(url)}" style="display:inline-block;min-height:44px;line-height:44px;padding:0 8px;color:#5a5e53;text-decoration:underline">${esc(label)}</a>`;

/** The request body Resend gets. `unsubscribe` is the job's own POST address (?off=<token>), the one a mail app's one-click
 *  button calls; the plain text part is always sent. */
export function resendBody(from: string, to: string, mail: Mail, unsubscribe: string) {
  return {
    from, to: [to], reply_to: "ren@solutionsbyrich.com", subject: mail.subject, html: mail.html, text: mail.text,
    headers: { "List-Unsubscribe": `<${unsubscribe}>`, "List-Unsubscribe-Post": ONE_CLICK },
  };
}

/** Sends one email. With `dry` it builds the request and stops: nothing leaves this process. */
export async function sendMail(o: { key: string; from: string; to: string; mail: Mail; unsubscribe: string; dry?: boolean }): Promise<"sent" | "dry"> {
  const body = resendBody(o.from, o.to, o.mail, o.unsubscribe);
  if (o.dry) return "dry";
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { Authorization: `Bearer ${o.key}`, "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`resend ${res.status} ${(await res.text()).slice(0, 200)}`);
  return "sent";
}
