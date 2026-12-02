// Every email template we send, checked for its OWN text: the words and layout we wrote, not the grant data put into
// them. Real amounts ("Up to $50,000") and titles ("Program", "Proposal") are data and never fail it. Stripe's own mail
// (receipts, renewal reminders) is not ours and is outside this test.
//
// The same output, from scrubbed records, is kept in tests/fixtures/email-output.json for tests/test_email_pii.py,
// which scans it for names, emails, phone numbers and addresses. Rebuild it with UPDATE_FIXTURES=1.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { federalEntry, floridaEntry, foundationEntry, type Entry } from "../src/entries";
import { BLANK } from "../src/profile";
import type { Change } from "../src/server/changes";
import { combinedEmail, digestEmail } from "../src/server/digest";
import { monthlyEmail } from "../src/server/monthly";
import { reminderEmail, type ReminderAccount } from "../src/server/reminder-email";
import { guardReminders, lookupFrom } from "../src/server/stale-guard";

type Mail = { subject: string; html: string; text: string };

const SITE = "https://site.example/grant-matcher/";
const OFF = "https://site.example/grant-matcher/?weekly-off=0000";
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** What a template may not say. Whole words are case-sensitive; a price is a dollar figure or a per-period rate. */
const BANNED_WORDS = /\b(?:Pro|Upgrade|offer|trial)\b/;
const PRICE = /\$\s?\d[\d,.]*|\/\s?(?:month|mo|year|yr)\b|\bper (?:month|year)\b/;
const banned = (s: string) => [BANNED_WORDS.exec(s)?.[0], PRICE.exec(s)?.[0]].filter(Boolean);

/** A message's own text: the data put into it (titles, amounts, reasons, names, links) is taken out, and so are tags. */
function ownText(mail: Mail, data: string[]): string {
  const cut = (s: string) => [...new Set(data)].filter(Boolean).sort((a, b) => b.length - a.length)
    .reduce((t, d) => t.split(esc(d)).join(" ").split(d).join(" "), s);
  return [cut(mail.subject), cut(mail.html).replace(/<[^>]*>/g, " "), cut(mail.text)].join("\n");
}

// ---------- fixtures: grants with dollar amounts and "Program" in their titles ----------
const grant = (i: number, over: Partial<Entry> = {}): Entry => ({
  key: `fed:${i}`, source: "fed", title: `Community Literacy Program ${i}`, url: `https://example.gov/grant/${i}`, catalog: `N-${i}`, facts: [],
  side: "Due Jan 20, 2027", score: 90 - i, tier: "Strong", fits: [`Mentions reading. Funds the Proposal stage up to $${i}0,000`], cautions: [], also: [], status: [], ...over,
});
const entries = [
  grant(1, { side: "Up to $50,000" }),
  grant(2, { source: "fdn", key: "fdn:222222222", title: "Reading Is Pro Bono Foundation Program", side: "Typical $5,000" }),
  grant(3, { source: "fl", key: "fl:ca-3", title: "State Proposal Program", side: "Due Feb 01, 2027" }),
  // keys with a notice (src/disclaimers.json) so its text is checked too
  ...Object.keys(JSON.parse(readFileSync(new URL("../src/disclaimers.json", import.meta.url), "utf8"))).slice(0, 1)
    .map((code) => grant(4, { key: `fl:${code.toLowerCase()}-4`, title: "Program with a notice" })),
];
const f = { ...BLANK, mission: "After-school Program for reading and a $20,000 Proposal" };
const dataOf = (...es: Entry[][]) => es.flat().flatMap((e) => [e.title, e.side, e.url, ...e.fits]);
const items: ReminderAccount["items"] = [
  { key: "fed:1", title: "Community Literacy Program 1", url: "https://example.gov/grant/1", source: "fed", stage: "applying", due: "2027-01-20", days: 14 },
  { key: "fdn:222222222", client: "c1", client_label: "Harbor Program Client", title: "Reading Is Pro Bono Foundation Program", url: "", source: "fdn", stage: "saved", due: "2027-01-10", days: 3 },
  { key: "fed:9", title: "Moved Proposal Program", url: "https://example.gov/grant/9", source: "fed", stage: "saved", due: "2027-01-30", days: 14 },
];
const when = new Date("2027-01-06T15:00:00Z");
const moved = guardReminders({ account_id: "a", email: "reader@invalid", token: "t", items },
  lookupFrom({ fed: [{ id: "1", status: "posted", close_date: "2027-01-20", _checked: "2027-01-05" }, { id: "9", status: "posted", close_date: "2027-01-23", _checked: "2027-01-05" }], fdn: [{ ein: "222222222", _checked: "2026-12-30" }] }, when), when).account;

const made: Record<string, { mail: Mail; own: string }> = {};
function add(name: string, mail: Mail, data: string[]) { made[name] = { mail, own: ownText(mail, [...data, SITE, OFF]) }; }
add("digest", digestEmail(f, entries, SITE, OFF), [...dataOf(entries), f.mission]);
add("digest-one", digestEmail(f, entries.slice(0, 1), SITE, OFF), [...dataOf(entries), f.mission]);
add("digest-client", digestEmail(f, entries, SITE, OFF, "Harbor Program Client"), [...dataOf(entries), f.mission, "Harbor Program Client"]);
add("combined", combinedEmail([{ client: "Harbor Program Client", fresh: entries.slice(0, 2) }, { client: "Second Client", fresh: entries.slice(2) }], SITE, OFF),
  [...dataOf(entries), "Harbor Program Client", "Second Client"]);
add("reminder", reminderEmail(moved, SITE, OFF), [...items.map((x) => x.title), ...items.map((x) => x.url), "Harbor Program Client"]);
add("reminder-one", reminderEmail({ ...moved, items: moved.items.slice(0, 1) }, SITE, OFF), [items[0].title, items[0].url]);
// M3: Pro's "Changed on your shortlist" (with and without new matches), the free reminders (a required step's date) and the monthly note.
const changes: Change[] = [
  { title: "Moved Proposal Program", url: "https://example.gov/grant/9", line: "Deadline moved from January 30, 2027 to January 23, 2027 (Grants.gov, checked January 5, 2027)" },
  { title: "Reading Is Pro Bono Foundation Program", url: "", line: "Its link no longer works" },
];
const changeData = changes.flatMap((c) => [c.title, c.url]);
const stepAccount: ReminderAccount = { account_id: "a", email: "reader@invalid", token: "t", paid: false, items: [
  { key: "fed:1", title: "Community Literacy Program 1", url: "https://example.gov/grant/1", source: "fed", stage: "saved", due: "2027-01-05", days: 14, own: true, step: "Letter of intent" }] };
add("digest-changes", digestEmail(f, entries.slice(0, 1), SITE, OFF, undefined, changes), [...dataOf(entries), f.mission, ...changeData]);
add("digest-changes-only", digestEmail(f, [], SITE, OFF, undefined, changes), [...changeData, f.mission]);
add("reminder-step", reminderEmail(stepAccount, SITE, OFF), [stepAccount.items[0].title, stepAccount.items[0].url]);
add("monthly", monthlyEmail(7, SITE, OFF), []);
add("monthly-one", monthlyEmail(1, SITE, OFF), []);

describe("the templates we send", () => {
  it("send nothing that sells: no Pro, Upgrade, offer or trial, and no price", () => {
    for (const [name, { own }] of Object.entries(made)) expect(banned(own), name).toEqual([]);
  });
  it("are not fooled by the grants put into them", () => {
    const html = made.digest.mail.html + made.digest.mail.text;
    expect(PRICE.test(html)).toBe(true); // "Up to $50,000" is in the output...
    expect(/\bPro\b/.test(html)).toBe(true); // ...and so is a title with the word Pro
    expect(html).toContain("Program");
    expect(banned(made.digest.own)).toEqual([]); // ...but neither is the template's own text
  });
  it("do fail on their own text", () => {
    const bad = (text: string) => banned(ownText({ subject: "", html: text, text: "" }, []));
    expect(bad("Upgrade to Pro")).toEqual(["Upgrade"]);
    expect(bad("<p>Start your trial</p>")).toEqual(["trial"]);
    expect(bad("Only $39 a month")).toEqual(["$39"]);
    expect(bad("Pay 9/month")).toEqual(["/month"]);
    expect(bad("A special offer")).toEqual(["offer"]);
    expect(bad("Programs, Proposals and Professional help; Offered by Provenance")).toEqual([]);
  });
  it("each carry real headings, a plain-text part, dates in words and a 44px turn-off link", () => {
    const offRe = OFF.replace(/[.?]/g, "\\$&");
    for (const [name, { mail, own }] of Object.entries(made)) {
      expect(mail.html, name).toMatch(/<h1[ >]/);
      expect(mail.html, name).toMatch(/<h2[ >]/);
      expect(mail.text.trim().length, name).toBeGreaterThan(40);
      expect(mail.text, name).toContain(OFF);
      expect(mail.html, name).toMatch(new RegExp(`<a href="${offRe}" style="[^"]*min-height:44px`));
      expect(mail.html, name).toContain('lang="en"');
      expect(own, name).not.toMatch(/\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/); // a date is never digits alone
      expect(own, name).not.toMatch(/\b(?:Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\b\.?\s+\d/); // nor an abbreviated month
      expect(`${mail.subject}${mail.text}`, name).not.toMatch(/[–—]/);
    }
  });
  it("says the monthly note by its count alone: no title, no price, no other plan, one link", () => {
    const { mail } = made.monthly;
    expect(mail.subject).toBe("You have 7 new Strong matches");
    expect(made["monthly-one"].mail.subject).toBe("You have 1 new Strong match");
    expect(mail.text).toContain("You have 7 new Strong matches for your saved profile.");
    expect(mail.html.match(/href="/g)).toHaveLength(2); // the matches link and the turn-off link
    expect(mail.html + mail.text).not.toMatch(/Program|\$|\bPro\b|Upgrade|\bplan\b/i);
  });
  it("lists Pro's changes under their own heading, and says a date that moved the way the guard words it", () => {
    const { mail } = made["digest-changes"];
    expect(mail.html).toMatch(/<h2[^>]*>Changed on your shortlist<\/h2>/);
    expect(mail.text).toContain("== Changed on your shortlist ==");
    expect(mail.text).toContain("Deadline moved from January 30, 2027 to January 23, 2027 (Grants.gov, checked January 5, 2027)");
    expect(made["digest-changes-only"].mail.subject).toBe("2 changes on your shortlist this week");
    expect(made["digest-changes-only"].mail.html).not.toContain("New strong matches");
  });
  it("cover every sender: a new email sender must be added here", () => {
    const senders = ["../../supabase/functions", "../src"].flatMap((dir) => {
      const root = fileURLToPath(new URL(`${dir}/`, import.meta.url));
      return (readdirSync(root, { recursive: true }) as string[]).map((p) => p.replaceAll("\\", "/"))
        .filter((p) => /\.tsx?$/.test(p) && !p.includes("dist/") && /api\.resend\.com/.test(readFileSync(root + p, "utf8")));
    });
    // Every message goes to Resend through server/mailer.ts: the weekly digest (each, one client's, combined, with changes),
    // the deadline reminders and the monthly note. There is no funder poster or confirmation email: post-grant sends none.
    // A funder email that joins must be rendered above and listed here.
    expect(senders.sort()).toEqual(["server/mailer.ts"]);
    for (const fn of ["weekly-email", "deadline-reminders"]) {
      expect(readFileSync(new URL(`../../supabase/functions/${fn}/index.ts`, import.meta.url), "utf8"), fn).toMatch(/\bsendMail\(/);
    }
    expect(readFileSync(new URL("../../supabase/functions/post-grant/index.ts", import.meta.url), "utf8")).not.toMatch(/resend|sendMail/i);
  });
});

describe("the output kept for the PII test", () => {
  // Records from tests/fixtures/pii-scrubbed.json through the builders, then every template, as the weekly email and
  // the reminder job would send them.
  const scrubbed = JSON.parse(readFileSync(new URL("../../tests/fixtures/pii-scrubbed.json", import.meta.url), "utf8"));
  const scored = (rec: unknown) => ({ rec, score: 80, tier: "Strong" as const, reasons: [], cautions: [], matched: [] }) as never;
  const real = [
    foundationEntry(scored({ ...scrubbed["foundations-FL"][0], in_state: 3 }), "FL", true),
    floridaEntry(scored(scrubbed["programs-FL"][0]), true),
    federalEntry(scored({ ...scrubbed.federal[0], number: "N-1", agency: "An agency", url: "https://example.gov/1", status: "posted", close: new Date(2027, 0, 5) }), true),
  ];
  const account = { account_id: "a", email: "reader@invalid", token: "t", items: real.map((e) => ({
    key: e.key, title: e.title, url: e.url, source: e.source, stage: "saved", due: "2027-01-05", days: 3 })) };
  const out = {
    digest: digestEmail({ ...BLANK, mission: "Reading" }, real, SITE, OFF),
    digestClient: digestEmail({ ...BLANK, mission: "Reading" }, real, SITE, OFF, "A client"),
    combined: combinedEmail([{ client: "A client", fresh: real }], SITE, OFF),
    reminder: reminderEmail(account, SITE, OFF),
    reminderMoved: reminderEmail({ ...account, items: account.items.map((x) => ({ ...x, moved: { from: "2027-01-12", to: "2027-01-05", source: "Grants.gov", checked: "2027-01-04" } })) }, SITE, OFF),
    reminderStep: reminderEmail({ ...account, paid: false, items: account.items.map((x) => ({ ...x, own: true, step: "Letter of intent" })) }, SITE, OFF),
    digestChanges: digestEmail({ ...BLANK, mission: "Reading" }, real, SITE, OFF, undefined, [
      { title: real[0].title, url: real[0].url, line: "Deadline moved from January 12, 2027 to January 5, 2027 (Grants.gov, checked January 4, 2027)" },
      { title: real[1].title, url: real[1].url, line: "No longer listed by its source" }]),
    monthly: monthlyEmail(4, SITE, OFF),
  };
  const file = new URL("../../tests/fixtures/email-output.json", import.meta.url);
  it("is what the templates make now (UPDATE_FIXTURES=1 rewrites it)", () => {
    const text = JSON.stringify(out, null, 1) + "\n";
    if (process.env.UPDATE_FIXTURES) writeFileSync(file, text, "utf8");
    expect(JSON.parse(readFileSync(file, "utf8"))).toEqual(JSON.parse(text));
  });
  it("sells nothing there either", () => {
    for (const [name, mail] of Object.entries(out)) {
      const data = real.flatMap((e) => [e.title, e.side, e.url, ...e.fits, ...e.also, ...e.status, ...e.cautions]);
      expect(banned(ownText(mail, [...data, "Reading", "A client", SITE, OFF])), name).toEqual([]);
    }
  });
});
