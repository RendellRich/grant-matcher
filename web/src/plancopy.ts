// The one place every plan, quota, meter, renewal and status sentence lives. Pages build their text from here, so the
// lock card, the sign-in note, the payment step and the Plans view can't disagree. web/test/copy.test.ts fails when
// a sentence is typed out elsewhere. Plain words, grade 6 to 8, no em dashes.

/** How many matches each kind of visitor sees in a list. server/preview.ts holds the numbers the server uses; the
 *  copy test checks these agree. */
export const FREE_SHOWN = 10;
export const VISITOR_SHOWN = 3;
/** Full grants a free account can open each month (the meter, M4). */
export const METER_SIZE = 5;

export type PaidPlan = "pro" | "consultant";
export type Interval = "month" | "year";
export const PLAN_NAME: Record<string, string> = { free: "Free", pro: "Pro", consultant: "Consultant" };

/** Ren's flag for the founding prices. Off: the Plans view doesn't mention the codes. */
export const SHOW_FOUNDING = false;

// ---------- the two sentences every payment step and every paid Plans row carries ----------
export const RENEWAL = "Renews automatically until you cancel.";
export const CANCEL = "Cancel any time in Manage plan.";
export const END_OF_PLAN = "When a paid plan ends, your saved profile and shortlist stay for one year, and you go back to Free.";

// ---------- prices ----------
export interface PriceOption { plan: PaidPlan; interval: Interval; cents: number }
/** Yearly first: the yearly total is the number to see before the monthly one. Consultant has no yearly price yet. */
export const PRICES: PriceOption[] = [
  { plan: "pro", interval: "year", cents: 39000 },
  { plan: "pro", interval: "month", cents: 3900 },
  { plan: "consultant", interval: "month", cents: 8900 },
];
export const priceOf = (plan: PaidPlan, interval: Interval) => PRICES.find((p) => p.plan === plan && p.interval === interval) ?? null;
/** The interval a plan is really sold at: the one asked for if it has a price, else monthly. The payment step shows it and the
 *  request sends it, so the price on screen is the price asked for (Consultant has no yearly price). */
export const sellableInterval = (plan: PaidPlan, interval: Interval): Interval => (priceOf(plan, interval) ? interval : "month");
export const money = (cents: number) => `$${(cents / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
export const period = (i: Interval) => (i === "year" ? "a year" : "a month");
export const priceLine = (o: PriceOption) => `${money(o.cents)} ${period(o.interval)}`;
export const billedLine = (i: Interval) => (i === "year" ? "Billed once a year." : "Billed every month.");
export const FOUNDING: Record<PaidPlan, { code: string; cents: number }> = {
  pro: { code: "FOUNDING29", cents: 2900 },
  consultant: { code: "FOUNDING69", cents: 6900 },
};
export const foundingLine = (plan: PaidPlan) =>
  `Founding price: enter code ${FOUNDING[plan].code} at checkout for ${money(FOUNDING[plan].cents)} a month. First-time customers only, monthly plan only, while the first 50 last.`;

// ---------- Funders to approach, Pro's anchor (M6). Every plan and meter sentence below says the same two things ----------
export const FREE_CHECKS = `the "Can we apply?" checks on every funder to approach`;
export const FREE_PROSPECTS = `${FREE_CHECKS}, and 1 of them in full`;
export const PRO_PROSPECTS = "every funder to approach in full, with proof and peers";
export const PROSPECTS_NO_SLOT = "Funders to approach never use a full grant.";
export const PROSPECTS_INTRO = "Foundations with no open call that likely give to groups like yours, from their latest IRS returns. Most never post a call, so these are for a letter of inquiry or an introduction, not an application deadline.";
const anchor = (free: string) => `Your free account shows ${free}. Pro shows ${PRO_PROSPECTS}.`;
export const PROSPECTS_ANCHOR = anchor(FREE_PROSPECTS);
/** While the page has no sample to show: it doesn't promise one in full. */
export const PROSPECTS_ANCHOR_CHECKS = anchor(FREE_CHECKS);
/** On a match card whose funder is also one to approach (server/prospects-preview.ts withholdNames). */
export const NAMES_WITHHELD = "Grantee names are left out here. This funder is also one to approach, and who it funded comes with Pro.";
export const SAMPLE_TAG = "Your free sample, in full. It doesn't use a full grant.";
export const SAMPLE_OWN = "Search with your own work to get your free sample.";
export const sampleElsewhere = (state: string) => `Your free sample is a funder from a search in ${state}. Search ${state} again to see it.`;
export const SAMPLE_GONE = "Your free sample isn't on this list.";
export const SAMPLE_NONE = "No funder on this list can be shown as a sample yet.";
export const SAMPLE_UNAVAILABLE = "The free sample isn't available right now.";
export const SAMPLE_REST = "The checks on the others";
export const HIDE_CANNOT = "Hide ones we can't apply for";

// ---------- what each plan shows (the lock card, the sign-in note, the meta description) ----------
export const FREE_SHOWS = `the ${FREE_SHOWN} best matches in each list, plus community foundation cycles and your county's programs`;
export const VISITOR_SHOWS = `the ${VISITOR_SHOWN} best matches`;
export const PRO_SHOWS = `every match and ${PRO_PROSPECTS}, plus the filters, the downloads and the deadline calendar, and emails you new strong matches each week`;
export const SIGNIN_NOTE = `We'll email you a sign-in code. There's no password. A new email address gets a free account, which shows ${FREE_SHOWS}.`;
export const META_DESCRIPTION = `Grant search for small nonprofits. Ranks federal, foundation and state grants against your mission, with reasons. See ${VISITOR_SHOWS} with no account.`;
export const VISITOR_LOCK = `A free account shows ${FREE_SHOWS}. No password: we email you a code.`;
const freeLock = (prospects: string) => `Free accounts see ${FREE_SHOWS}. They also see ${prospects}. Pro shows ${PRO_SHOWS}.`;
export const FREE_LOCK = freeLock(FREE_PROSPECTS);
/** The lock card's text while this page shows no sample. */
export const FREE_LOCK_CHECKS = freeLock(FREE_CHECKS);
export const FREE_PLAN_LINE = `Free plan: ${FREE_SHOWS}.`;

// ---------- numbers: Strong first, then what else is worth a look ----------
export const STRONG_WORD = "strong";
export const MORE_WORD = "more worth a look";
export const count = (n: number) => n.toLocaleString("en-US");
/** "12 strong, 31 more worth a look" for one list. */
export const tierLine = (strong: number, more: number) => `${count(strong)} ${STRONG_WORD}, ${count(more)} ${MORE_WORD}`;
/** The lock card's heading: the strong count first, then the rest, then how many this list shows. `noun`: [one, many]. */
export const lockHeading = (strong: number, more: number, [one, many]: readonly [string, string], shown: number) =>
  `${count(strong)} strong ${strong === 1 ? one : many}, ${count(more)} ${MORE_WORD}.${shown ? ` This list shows ${count(shown)}.` : ""}`;

/** What Update matches says once its results are in, and only then: `resultsFor` is the profile the results on screen
 *  were found for, `current` the profile on screen and `pressed` the one Update matches was pressed for. So a count left
 *  from the last results is never said, nor one for a later filter change. null: nothing to say. */
export const updatedLine = (status: string, ready: boolean, resultsFor: unknown, current: unknown, pressed: unknown, strong: number, keyWordsOnly = false) =>
  status === "updated" && ready && resultsFor === current && current === pressed
    // With the model down the count isn't the answer (the band says why), so it is never "Updated: 0 strong matches."
    ? keyWordsOnly ? `Updated. ${NO_MODEL}` : `Updated: ${count(strong)} strong ${strong === 1 ? "match" : "matches"}.` : null;

// ---------- a search that failed ----------
export const SEARCH_FAILED_NOTE = "Your matches didn't load.";
export const TRY_AGAIN = "Try again";
export const TRYING_AGAIN = "Trying again";

// ---------- no matching model ----------
export const NO_MODEL = "Matched by key words only.";
export const MODEL_SIZE = "67 MB";
export const GET_MODEL = `Strong matches need the full match (${MODEL_SIZE}, once)`;
export const MODEL_FAILED = "The matching model could not load. Check your connection, then press the button to try again.";
/** Under Find grants, until the model is in this browser. */
export const FIRST_DOWNLOAD = `The first search downloads about ${MODEL_SIZE}, once.`;
export const FIRST_TIME = "This happens only the first time.";

// ---------- the band on a phone, where the full lede doesn't fit ----------
export const PHONE_LEDE = "Ranks grants against your mission and says why each fits. Free to try, no account needed.";
// The line under "Which grants fit your work?" on the first-run prompt: who it is for, nationwide.
export const ASK_LEDE = "Free to try for small nonprofits in every state. No account needed.";

// ---------- the meter (M4; the strings ship with the copy so they can't drift) ----------
export const showFull = (left: number) => (left === 1 ? "Uses your last full grant this month" : `Show full grant (uses 1 of ${METER_SIZE})`);
export const meterLeft = (left: number, resets: string) => `${left} of ${METER_SIZE} full grants left this month. More on ${resets}.`;
/** The server's reset day (yyyy-mm-dd) in words: "January 1". */
export const resetDay = (iso: string) =>
  new Date(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)).toLocaleDateString("en-US", { month: "long", day: "numeric" });
/** Why opening a card uses no full grant (lanes.ts noCharge). */
const NO_CHARGE_WHY = { link: "its link didn't open", passed: "its date has passed", invite: "by invitation", closed: "not taking requests", round: "no round open now", undated: "no dates listed", noapply: "no way to apply listed" };
export const showNotCounted = (why: keyof typeof NO_CHARGE_WHY) => `Show full grant (not counted: ${NO_CHARGE_WHY[why]})`;
export const OPENING_GRANT = "Opening the grant";
export const OPEN_FAILED = "That didn't open. Check your connection and try again. A grant you already opened is never counted twice.";
export const OPEN_GONE = "This listing changed since your search, so nothing was used. Reload the page to see the latest.";
export const METER_FULL_HEADING = `You've used this month's ${METER_SIZE} full grants`;
export const meterFullText = (resets: string) =>
  `You get ${METER_SIZE} more on ${resets}. Until then, the ${METER_SIZE} grants you used them on stay open, and every listing keeps its title, deadline and cautions. ${PROSPECTS_NO_SLOT} Pro opens every match, with no monthly limit.`;
/** The lock card's text for a free account while the meter is on. */
const meterLock = (prospects: string) => `Free accounts see the ${FREE_SHOWN} best matches in each list and open ${METER_SIZE} in full each month. They also see ${prospects}. ${PROSPECTS_NO_SLOT} Pro shows ${PRO_SHOWS}.`;
export const METER_LOCK = meterLock(FREE_PROSPECTS);
export const METER_LOCK_CHECKS = meterLock(FREE_CHECKS);

// ---------- the notice before the meter starts (shown only while the server sends the start day) ----------
export const noticeHeading = (day: string) => `A monthly limit on full grants starts ${day}`;
/** Also the one line on the Plans view while the notice is switched on. */
export const noticeLimit = (day: string) => `From ${day}, free accounts can open ${METER_SIZE} full grants each month.`;
export const noticeLead = (day: string) => `${noticeLimit(day)} A full grant adds why it fits, how to apply, full eligibility and past grants.`;
export const NOTICE_STAYS = "What stays free:";
export const NOTICE_FREE = [
  `Searching, and the ${FREE_SHOWN} best matches in each list with their deadlines, "Can we apply?" checks, cautions and source links.`,
  "Community foundation cycles, your county's programs and calls posted by funders, in full.",
  `Funders to approach: ${FREE_PROSPECTS}. None of that counts toward the ${METER_SIZE}.`,
  `These never count toward the ${METER_SIZE}: a grant whose link didn't open or date has passed, that is by invitation only or not taking requests, that has no round open, or that lists no dates or no way to apply.`,
];
export const NOTICE_HIDE = "Hide this notice";

// ---------- email, all of it off until a person turns it on (M3) ----------
/** A free account's deadline reminders cover this many grants at a time. The database holds the same number (set_reminders,
 *  due_reminders in 20261204120000_opt_in_email.sql), and the reminder job checks it again. */
export const FREE_REMINDER_CAP = 3;
/** The first day the monthly note may go out (server/monthly.ts MONTHLY_FIRST_SEND), in words for the page. */
export const MONTHLY_FIRST_WORDS = "January 2, 2027";
export const FREE_EMAIL = `Up to ${FREE_REMINDER_CAP} deadline reminders, and a monthly note`;
export const EMAIL_HEADING = "Email";
export const EMAIL_OFF_NOTE = "Every email is off until you turn it on, and each one has a link to turn it off.";
export const REMIND_OFF = `Get an email 14 days and 3 days before the first date on up to ${FREE_REMINDER_CAP} grants on your shortlist. That date is the deadline, or an earlier required step such as a letter of intent when the listing gives its date. A grant with no date gets no reminder.`;
export const remindOn = (email: string, count: number) =>
  `On. We email ${email} 14 days and 3 days before the first date on ${count ? `each of ${count === 1 ? "the 1 grant" : `the ${count} grants`}` : `up to ${FREE_REMINDER_CAP} grants`} on your shortlist. Mark a grant Submitted and its reminders stop.`;
export const REMIND_CAPPED = `Reminders cover ${FREE_REMINDER_CAP} grants at a time, the ones with the earliest dates.`;
export const MONTHLY_HEADING = "Monthly note";
export const MONTHLY_OFF = "Get one email a month that counts your new Strong matches, with a link to see them. It never lists the grants.";
export const monthlyOn = (email: string) => `On. Once a month we email ${email} how many new Strong matches your saved profile has. The first note comes ${MONTHLY_FIRST_WORDS} or later.`;
/** Under a free account's email box in the Account panel: what stays with the paid plans. */
export const PRO_EMAIL_LINE = "The weekly email of new matches, and reminders for every deadline on your shortlist, come with Pro.";

// ---------- the Account panel (accountpanel.tsx, accountsync.tsx) ----------
/** What "Save to my account" does, in one line. */
export const SAVE_LINE = "Keeps your profile and shortlist on any device you sign in on.";
export const ACCOUNT_DELETE_ASK = "Delete your account for good?";
export const accountDeleteWhat = (paid: boolean) =>
  `This deletes your account and sign-in, your saved ${paid ? "profiles and shortlists" : "profile and shortlist"}, and your email and reminder settings.${paid ? " Your paid plan is cancelled now and won't renew." : ""} Payment records stay with Stripe, as the law requires. This can't be undone.`;
export const ACCOUNT_DELETED = "Your account is deleted. This browser still keeps its own shortlist until you clear it.";

// ---------- buttons that start a plan ----------
export const GET_PRO_MONTH = `Get Pro, ${priceLine(priceOf("pro", "month")!)}`;
export const GET_PRO_YEAR = `Or ${priceLine(priceOf("pro", "year")!)} (2 months free)`;
export const COMPARE_PLANS = "Compare plans";

// ---------- who runs it, and what Pro costs where a visitor first meets the limit ----------
/** The line the emails end with (server/digest.ts), and the footer. */
export const OPERATOR = "Grant Matcher by Solutions by Rich LLC";
export const CONTACT_EMAIL = "ren@solutionsbyrich.com";
const PRO_MONTH = priceOf("pro", "month"), PRO_YEAR = priceOf("pro", "year");
/** Pro's price, from PRICES: the yearly total is named with the monthly one. */
export const PRO_PRICE = PRO_MONTH && PRO_YEAR ? `${priceLine(PRO_MONTH)} or ${priceLine(PRO_YEAR)}` : PRO_MONTH ? priceLine(PRO_MONTH) : "";
/** A visitor's lock row: what Pro shows and costs, in one short line. */
export const LOCK_PRICE = `Pro shows every match: ${PRO_PRICE}.`;
/** The plan cards on a first visit, under "Plans": name, price and one line each, from PRICES and FREE_SHOWN. */
const CONSULTANT_MONTH = priceOf("consultant", "month");
export const PLAN_CARDS: { name: string; price: string; line: string; pick?: boolean }[] = [
  { name: "Free", price: money(0), line: `The ${FREE_SHOWN} best matches in each list, with a free account.` },
  { name: "Pro", price: PRO_PRICE, line: "Every match, filters, downloads and a weekly email of new strong matches.", pick: true },
  ...(CONSULTANT_MONTH ? [{ name: "Consultant", price: priceLine(CONSULTANT_MONTH), line: "For grant writers with several clients." }] : []),
];
/** Who makes Grant Matcher, on a first visit. */
export const WHO_RUNS_IT = "Grant Matcher is made by Solutions by Rich LLC, a veteran-owned business in Tampa Bay, Florida. Ren builds it and answers every email.";

/** Three lines for the top of the Plans page on a phone, before the table (plansview.tsx). */
export const PLAN_SUMMARY = [
  `No account: ${VISITOR_SHOWS}.`,
  `Free account: the ${FREE_SHOWN} best matches in each list.`,
  `Pro: every match, ${PRO_PRICE}.`,
];

// ---------- the payment step ----------
export const PAY_HEADING = "Next: pay on Stripe's secure page.";
export const PAY_LEAD = "You'll come back here after.";
export const GO_TO_PAYMENT = "Go to payment";
export const NOT_NOW = "Not now";
export const OPENING = "Opening the payment page";
/** What the payment step says next to the button: plan, price, billing period, renewal and cancel. */
export function payLines(plan: PaidPlan, interval: Interval): string[] {
  const o = priceOf(plan, interval) ?? priceOf(plan, "month")!;
  return [`${PLAN_NAME[plan]}: ${priceLine(o)}.`, billedLine(o.interval), RENEWAL, CANCEL];
}

/** In the sign-in dialog when a plan was picked first (a Choose button or a ?upgrade= link). */
export function chosenLine(plan: PaidPlan, interval: Interval): string {
  const o = priceOf(plan, sellableInterval(plan, interval))!;
  return `You picked ${PLAN_NAME[plan]}: ${priceLine(o)}. Sign in first. You pay only on Stripe's page, after you see the plan again.`;
}

// ---------- status lines: each starts with a word label ----------
export const labelled = (label: string, text: string) => `${label}: ${text}`;
export const CANCELLED = "Payment cancelled. Nothing was charged. Your free account still works.";
/** The same note for someone who has no sign-in on this page, who has no account to speak of. */
export const CANCELLED_SIGNED_OUT = "Payment cancelled. Nothing was charged.";
export const PAID_WAIT = "Checking your plan. This can take a minute. Your full results will appear here once it is on.";
export const PLAN_ON = "Plan active. Every match is open now.";
export const PLAN_LATE = labelled("Plan not on yet", "Your plan hasn't switched on yet. If you paid, reload the page in a minute, or email ren@solutionsbyrich.com.");
export const problem = (text: string) => labelled("Payment problem", text);
export const PAST_DUE = problem("Your last payment didn't go through. Update your card under Manage plan to keep your plan.");
export const endsLine = (day: string) => labelled("Plan ending", `${day}. You can turn it back on under Manage plan before then.`);
export const renewsLine = (day: string, changeBooked: boolean) => labelled("Next renewal", `${day}.${changeBooked ? " A plan change you booked starts then." : ""}`);
export const trialLine = (day: string, name: string) => labelled("Free trial", `until ${day}. Add a card in Manage plan before then to keep ${name}.`);
export const noChargeLine = (name: string) => labelled("Plan", `${name}, at no charge.`);
export function planLine(name: string, interval: Interval | null, cents: number | null, currency: string, founding: boolean): string {
  const how = interval ? `billed ${interval === "year" ? "yearly" : "monthly"}` : "";
  const per = interval === "year" ? "a year" : "a month";
  const cost = cents !== null ? `${(cents / 100).toLocaleString("en-US", { style: "currency", currency: currency.toUpperCase(), minimumFractionDigits: cents % 100 ? 2 : 0 })} ${per}${founding ? " with your founding price" : ""}` : "";
  return labelled("Plan", `${name}${how ? `, ${how}` : ""}${cost ? `: ${cost}` : ""}.`);
}

// ---------- sign-in code ----------
export const CODE_HELP = "It can take a minute to arrive. Check your spam folder.";
export const CODE_BAD = "That code didn't work. If the code stops working, send a new one.";
export const CODE_ENTER = "Enter the code from the email, numbers only.";
export const RESEND = "Send a new code";
export const RESEND_NOW = "You can send a new code now.";
export const RESENT = "A new code is on its way.";
export const RESEND_AFTER_MS = 60_000;
export const COOLDOWN = "Too many codes were asked for. Wait a minute, then try again.";

// ---------- small hints ----------
export const MISSION_HINT = "Don't type names or details about the people you serve.";
export const POST_PRIVACY = "Your contact email stays private. Only the Grant Matcher team sees it, and we clear it 90 days after we decide on your posting.";

/** What the Plans view's table says for each yes or no. Always words, never an icon alone. */
export const YES = "Yes";
export const NO = "Not included";

// ---------- the Plans view ----------
export const PLANS_CAPTION = "Plans and prices. Each paid plan renews until you cancel. Yearly prices are listed first.";
export const PLANS_NOTE_CONSULTANT = "Consultant is monthly only for now.";
export const POSTED_FREE = "Posted calls are shown in full to everyone, with or without an account. A free account also gets community foundation cycles and your county's programs.";

export interface PlanRow {
  id: string;
  name: string;
  plan: PaidPlan | null;
  interval: Interval | null;
  /** The price as one phrase: the yearly total comes first on a yearly row. */
  price: string;
  billed: string;
  shows: string;
  /** Yes or Not included, as words. */
  tools: string;
  email: string;
  saved: string;
  clients: string;
  /** On a paid row, the renewal sentence and the cancel sentence. A free row says nothing renews. */
  renewal: string;
  founding: string | null;
}
/** The tools column for the free rows: the shortlist's own downloads (app.tsx, the Shortlist tab) need no account. */
export const FREE_TOOLS = "Shortlist downloads only: CSV, one-page summaries (.txt) and a deadline calendar. Free, with no account.";
const yn = (b: boolean) => (b ? YES : NO);
/** The rows of the Plans table, yearly before monthly. `showFounding` is Ren's flag for the founding codes. */
export function planRows(showFounding: boolean = SHOW_FOUNDING): PlanRow[] {
  const free = (id: string, name: string, shows: string): PlanRow => ({
    id, name, plan: null, interval: null, price: "$0", billed: "No payment.", shows, tools: FREE_TOOLS, email: NO, saved: NO, clients: NO,
    renewal: "No payment, so nothing renews.", founding: null,
  });
  return [
    free("none", "No account", `The ${VISITOR_SHOWN} best matches`),
    { ...free("free", "Free account", `The ${FREE_SHOWN} best matches in each list, plus community foundation cycles and your county's programs. Also ${FREE_PROSPECTS}`), email: FREE_EMAIL, saved: YES },
    ...PRICES.map((o): PlanRow => ({
      id: `${o.plan}-${o.interval}`, name: `${PLAN_NAME[o.plan]}, ${o.interval === "year" ? "yearly" : "monthly"}`, plan: o.plan, interval: o.interval,
      price: o.interval === "year" ? `${money(o.cents)} a year in total` : priceLine(o), billed: billedLine(o.interval),
      shows: `Every match, and ${PRO_PROSPECTS}`, tools: yn(true), email: yn(true), saved: yn(true), clients: yn(o.plan === "consultant"),
      renewal: `${RENEWAL} ${CANCEL}`,
      founding: showFounding && o.interval === "month" ? foundingLine(o.plan) : null,
    })),
  ];
}
export const chooseLabel = (r: PlanRow) => `Choose ${r.name}`;
