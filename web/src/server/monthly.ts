// The monthly note (M3): one counts-only email a month to a free account that turned it on, "You have N new Strong matches",
// with a link. No titles, no price, no word about another plan. Sent by supabase/functions/weekly-email (?job=monthly),
// after the M2 guard, so N counts only matches that passed it. Pro has the weekly email instead.
import { easternDay } from "./stale-guard";
import { esc, unsubscribeLink, type Mail } from "./mailer";

/** Ren's ruling (Dec 2, 2026): the first note goes out in early January, and nothing before. Compared with the Eastern day. */
export const MONTHLY_FIRST_SEND = "2027-01-02";

/** True once the first-send day has come, in US Eastern time (the job's clock is UTC). */
export const monthlyOpen = (now: Date) => easternDay(now) >= MONTHLY_FIRST_SEND;

/** The calendar month, as "2027-01": a note is sent once for each. */
export const monthKey = (now: Date) => easternDay(now).slice(0, 7);

const strong = (n: number) => (n === 1 ? "1 new Strong match" : `${n} new Strong matches`);

export function monthlyEmail(n: number, site: string, unsubscribe: string): Mail {
  const line = `You have ${strong(n)} for your saved profile.`;
  const subject = `You have ${strong(n)}`;
  const html = `<!DOCTYPE html><html lang="en"><body style="margin:0;background:#fcfcfa">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;font:16px/1.5 Arial,Helvetica,sans-serif;color:#23261f">
<tr><td style="padding-bottom:4px"><h1 style="margin:0;font-size:20px;line-height:1.3;font-weight:700">Grant Matcher</h1></td></tr>
<tr><td style="padding:6px 0 4px"><h2 style="margin:0;font-size:18px;line-height:1.3;font-weight:700">Your monthly note</h2></td></tr>
<tr><td style="padding-bottom:12px">${esc(line)}</td></tr>
<tr><td style="padding:18px 0;border-top:1px solid #e0e2d9"><a href="${esc(site)}" style="display:inline-block;background:#55642a;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none;font-weight:600">See your matches</a></td></tr>
<tr><td style="font-size:13px;color:#5a5e53">Always check each funder's own guidelines and deadlines before you apply.<br>
You get this once a month because you turned on the monthly note in Grant Matcher. ${unsubscribeLink(unsubscribe, "Turn off the monthly note")}<br>
Grant Matcher by Solutions by Rich LLC &middot; ren@solutionsbyrich.com</td></tr>
</table></td></tr></table></body></html>`;
  const text = [
    "Grant Matcher",
    "",
    "== Your monthly note ==",
    "",
    line,
    "",
    `See your matches: ${site}`,
    "",
    "Always check each funder's own guidelines and deadlines before you apply.",
    `Turn off the monthly note: ${unsubscribe}`,
  ].join("\n");
  return { subject, html, text };
}
