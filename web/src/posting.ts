// "Post your grant": the rules a funder's submission must pass (the post-grant function and the form both run them),
// the rate limit, and how approved rows become the "Posted by funders" source. Pure functions: no network, no clock
// except the `now` passed in. Nothing here ever sends email.
import { namesAPerson, withoutContacts } from "./contact";
import { STATE_NAMES, type FloridaRec } from "./score";

export const LIMITS = {
  org_name: [2, 120], program_name: [3, 140], funds: [20, 1200], who_can_apply: [10, 600], counties: [0, 300],
  org_website: [10, 300], apply_url: [10, 400], contact_email: [6, 254],
} as const;
export const MAX_BODY = 12_000;
export const SUPPORT_KINDS = { grant: "Grant", sponsorship: "Sponsorship", in_kind: "In-kind support", other: "Other support" } as const;
export type SupportKind = keyof typeof SUPPORT_KINDS;
export const ORG_TYPES = ["501(c)(3) nonprofit", "Group with a fiscal sponsor", "Group waiting on IRS status", "School or school district", "Faith-based organization", "Local government", "Tribe"] as const;
/** The rate limit, per keyed IP hash and for the whole site, counted from the submissions table. */
export const RATE = { perIpHour: 2, perIpDay: 5, siteDay: 300, removalSiteDay: 300 } as const;
export const POSTED_LABEL = "Posted by the funder. Grant Matcher has not verified every detail.";
export const POSTED_TITLE = "Posted by funders";

export interface Clean {
  org_name: string; org_website: string; program_name: string; funds: string; who_can_apply: string;
  org_types: string[]; states: string[]; counties: string; award_min: number | null; award_max: number | null;
  deadline: string | null; rolling: boolean; apply_url: string; support_kind: SupportKind; contact_email: string;
}
export type Verdict =
  | { ok: true; clean: Clean; flags: string[]; honeypot?: undefined }
  | { ok: false; honeypot: true }
  | { ok: false; honeypot?: false; errors: Record<string, string> };

const STATE_CODES = new Set(Object.keys(STATE_NAMES));
const URL_IN_TEXT = /https?:\/\/|\bwww\.|\b[a-z0-9-]+\.(?:com|org|net|edu|gov|io|us|info|biz|foundation|fund|charity|ngo|app|dev|co|me|xyz|online|site|church|community|cc|ly|to)\b/i;
const EMAIL = /^[^\s@<>"'`,;]+@[^\s@<>"'`,;]+\.[A-Za-z]{2,}$/;
const MONEY_CAP = 1_000_000_000;
const SHARED_HOSTS = /(^|\.)(github\.io|githubusercontent\.com|blogspot\.com|wixsite\.com|herokuapp\.com|netlify\.app|vercel\.app|weebly\.com|wordpress\.com|squarespace\.com|pages\.dev|web\.app|firebaseapp\.com|azurewebsites\.net|(com|org|net|edu|gov)\.(au|uk|nz|br|mx|za)|co\.(uk|nz|za|jp|in))$/;
// An address written out to dodge the scrub: "jane (at) acme (dot) org", "acme dot org".
// Ten or more digits with only spaces, dots, dashes or brackets between them: a phone number spelled out ("5 5 5 1 2 3 ...").
const SPACED_DIGITS = /(?:\d[\s.\-()]*){10,}/;
const OBFUSCATED = /[\[({]\s*(?:at|dot)\s*[\])}]|\b\w+\s+dot\s+(?:org|com|net|edu|gov|us|io)\b/i;

const tidy = (v: unknown): string =>
  typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f​-‏‪-‮⁦-⁩]/g, "").replace(/\s+/g, " ").trim() : "";

/** The host of an https URL a funder can own: no sign-in part, no port, no address-only host, no "localhost". */
export function httpsHost(raw: string): string | null {
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== "https:" || u.username || u.password || u.port) return null;
  const h = u.hostname.toLowerCase().replace(/\.$/, "");
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(h) || /^\d+(\.\d+)*$/.test(h) || /(^|\.)(localhost|local|internal|test|invalid|example)$/.test(h)) return null;
  return h;
}

/** True when the apply link is on the organization's own site (the same host, or one is a subdomain of the other, www aside). */
export function hostsMatch(orgUrl: string, applyUrl: string): boolean {
  const a = httpsHost(orgUrl)?.replace(/^www\./, ""), b = httpsHost(applyUrl)?.replace(/^www\./, "");
  if (!a || !b) return false;
  // shortcut: a short list of shared hosts and country suffixes, not the full public suffix list; on these only an identical host matches.
  if (SHARED_HOSTS.test(a) || SHARED_HOSTS.test(b)) return a === b;
  return a === b || a.endsWith(`.${b}`) || b.endsWith(`.${a}`);
}

/** Whole dollars from a form field ("25,000", "$5000"); null when empty; NaN when it isn't a number. */
function dollars(v: unknown): number | null {
  const s = tidy(typeof v === "number" ? String(v) : v).replace(/[$,\s]/g, "");
  if (!s) return null;
  return /^\d{1,10}$/.test(s) && Number(s) <= MONEY_CAP ? Number(s) : NaN;
}

const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Everything the function and the form check. A filled honeypot is dropped without a word; `flags` hold what a person
 *  should look at before approving (an apply link on another host). Personal data in a public field is refused. */
export function validateSubmission(raw: unknown, now: Date = new Date()): Verdict {
  const b = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  if (tidy(b.url_confirm)) return { ok: false, honeypot: true };
  const errors: Record<string, string> = {};
  const text = (k: keyof typeof LIMITS) => {
    const v = tidy(b[k]);
    const [min, max] = LIMITS[k];
    if (v.length < min) errors[k] = "This is required.";
    else if (v.length > max) errors[k] = `Keep this to ${max} characters or fewer.`;
    return v;
  };
  const org_name = text("org_name"), program_name = text("program_name"), funds = text("funds"), who_can_apply = text("who_can_apply"), counties = text("counties");
  // Public free text: no email, phone, street address or named contact, and no links (the apply link has its own field).
  for (const [k, v] of Object.entries({ org_name, program_name, funds, who_can_apply, counties })) {
    if (errors[k] || !v) continue;
    if (withoutContacts(v) !== v || OBFUSCATED.test(v) || SPACED_DIGITS.test(v)) errors[k] = "Remove email addresses and phone numbers. This text is public.";
    else if (k !== "org_name" && namesAPerson(v)) errors[k] = "Remove names of people and street addresses. This text is public.";
    else if (URL_IN_TEXT.test(v)) errors[k] = "Remove web addresses here. Put the link in the apply link field.";
  }
  const org_website = tidy(b.org_website), apply_url = tidy(b.apply_url);
  for (const [k, v] of Object.entries({ org_website, apply_url })) {
    const [min, max] = LIMITS[k as "org_website"];
    if (v.length < min || v.length > max || !httpsHost(v)) errors[k] = "Enter a full web address that starts with https://";
  }
  const contact_email = tidy(b.contact_email).toLowerCase();
  if (!EMAIL.test(contact_email) || contact_email.length > LIMITS.contact_email[1]) errors.contact_email = "Enter an email address the Grant Matcher team can reach.";
  const support_kind = tidy(b.support_kind) as SupportKind;
  if (!(support_kind in SUPPORT_KINDS)) errors.support_kind = "Choose the kind of support.";
  const org_types = (Array.isArray(b.org_types) ? b.org_types : []).map(tidy).filter((t) => (ORG_TYPES as readonly string[]).includes(t));
  if (!org_types.length) errors.org_types = "Choose at least one type of organization that can apply.";
  const states = [...new Set((Array.isArray(b.states) ? b.states : []).map((s) => tidy(s).toUpperCase()))];
  if (!states.length || states.length > 60 || states.some((s) => !STATE_CODES.has(s))) errors.states = "Choose at least one state.";
  const award_min = dollars(b.award_min), award_max = dollars(b.award_max);
  if (Number.isNaN(award_min) || Number.isNaN(award_max)) errors.award = "Enter award amounts as whole dollars, such as 5000.";
  else if (award_min !== null && award_max !== null && award_min > award_max) errors.award = "The smallest award can't be more than the largest.";
  const rolling = b.rolling === true || b.rolling === "true" || b.rolling === "on";
  const deadline = tidy(b.deadline);
  if (!rolling) {
    const d = /^\d{4}-\d{2}-\d{2}$/.test(deadline) ? new Date(`${deadline}T12:00:00`) : null;
    if (!d || Number.isNaN(d.getTime()) || isoDay(d) !== deadline) errors.deadline = "Enter the deadline, or choose rolling.";
    else if (deadline < isoDay(now)) errors.deadline = "That deadline has passed.";
    else if (d.getTime() - now.getTime() > 3 * 366 * 864e5) errors.deadline = "Enter a deadline within three years.";
  }
  if (!(b.agree === true || b.agree === "true" || b.agree === "on")) errors.agree = "Confirm that you may share this and agree to the posting rules.";
  if (Object.keys(errors).length) return { ok: false, errors };
  const flags = hostsMatch(org_website, apply_url) ? [] : ["host_mismatch"];
  return {
    ok: true, flags,
    clean: {
      org_name, org_website, program_name, funds, who_can_apply, org_types, states, counties,
      award_min, award_max, deadline: rolling ? null : deadline, rolling, apply_url, support_kind, contact_email,
    },
  };
}

/** Whether another submission may be taken now, from the counts the function reads from the table. */
export function rateVerdict(c: { ipHour: number; ipDay: number; siteDay: number }, siteCap: number = RATE.siteDay): "ok" | "ip" | "site" {
  if (c.siteDay >= siteCap) return "site";
  return c.ipHour >= RATE.perIpHour || c.ipDay >= RATE.perIpDay ? "ip" : "ok";
}

// ---------- the approved list ----------

/** A stored row as the review script reads it. */
export interface SubmissionRow extends Omit<Clean, "contact_email"> {
  id: string; status: "pending" | "approved" | "rejected"; created_at: string; contact_email?: string; ip_hash?: string; flags?: string[];
  reviewed_at?: string | null; reviewer_note?: string | null;
}
/** One approved posting as the public file holds it. An explicit field list: contact_email, ip_hash, flags and notes never leave. */
export interface PostedRec {
  id: string; org_name: string; org_website: string; program_name: string; funds: string; who_can_apply: string;
  org_types: string[]; states: string[]; counties: string; award_min: number | null; award_max: number | null;
  deadline: string | null; rolling: boolean; apply_url: string; support_kind: SupportKind; vector?: number[];
}

/** Open to apply: rolling, or the deadline is today or later. */
export const isLive = (r: { deadline: string | null; rolling: boolean }, now: Date = new Date()) => r.rolling || (r.deadline !== null && r.deadline >= isoDay(now));

/** The second gate: an approved row must still pass the public-field rules (the private fields are stood in for), so a rule
 *  added after approval, or a row edited by hand in the table, can't reach the site. It returns the validator's own cleaned
 *  fields, which are what gets exported, or null. A row whose list fields had entries the validator dropped is held back. */
export function gate(r: SubmissionRow, now: Date = new Date()): Clean | null {
  const v = validateSubmission({ ...r, contact_email: "gate@check.org", agree: true, url_confirm: "", award_min: r.award_min ?? "", award_max: r.award_max ?? "", deadline: r.deadline ?? "" }, now);
  return v.ok && v.clean.org_types.length === r.org_types.length && v.clean.states.length === r.states.length ? v.clean : null;
}
export const passesGate = (r: SubmissionRow, now: Date = new Date()) => gate(r, now) !== null;

export function exportApproved(rows: SubmissionRow[], now: Date = new Date()): PostedRec[] {
  const out: PostedRec[] = [];
  for (const r of rows) {
    const c = r.status === "approved" && isLive(r, now) ? gate(r, now) : null;
    if (c) out.push({
      id: r.id, org_name: c.org_name, org_website: c.org_website, program_name: c.program_name, funds: c.funds, who_can_apply: c.who_can_apply,
      org_types: c.org_types, states: c.states, counties: c.counties, award_min: c.award_min, award_max: c.award_max,
      deadline: c.deadline, rolling: c.rolling, apply_url: c.apply_url, support_kind: c.support_kind,
    });
  }
  return out.sort((a, b) => (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999") || a.id.localeCompare(b.id));
}

export const awardText = (r: Pick<PostedRec, "award_min" | "award_max">) => {
  const m = (n: number) => `$${n.toLocaleString("en-US")}`;
  return r.award_min !== null && r.award_max !== null ? (r.award_min === r.award_max ? m(r.award_min) : `${m(r.award_min)} to ${m(r.award_max)}`)
    : r.award_max !== null ? `Up to ${m(r.award_max)}` : r.award_min !== null ? `From ${m(r.award_min)}` : "";
};

/** A posting in the shape the open-call scorer reads (scoreFlorida), so the same words, nonprofit-fit and cautions apply. */
export function toScorerRec(r: PostedRec): FloridaRec {
  return {
    id: `posted-${r.id}`, entry_kind: "posted", csfa: "", title: r.program_name, agency: r.org_name, objectives: r.funds, assistance: SUPPORT_KINDS[r.support_kind],
    applicant_types: r.who_can_apply, nonprofit_eligible: true, earmark: false, restrictions: "", application: "", award: awardText(r),
    deadlines: r.rolling ? "Rolling" : r.deadline ?? "", contact: "", web: r.org_website, subjects: r.org_types.join(" "), url: r.apply_url,
    rolling: r.rolling, closes: r.deadline,
  };
}

/** Postings for a state's nonprofits that are still open (the page also drops one whose deadline passes while it is open). */
export const postedFor = (rows: PostedRec[], state: string, now: Date = new Date()) => rows.filter((r) => isLive(r, now) && r.states.includes(state));

// ---------- asking for a posting to be taken down ----------

export interface RemovalClean { program_name: string; org_website: string; apply_url: string; contact_email: string; reason: string }
export type RemovalVerdict =
  | { ok: true; clean: RemovalClean; honeypot?: undefined }
  | { ok: false; honeypot: true }
  | { ok: false; honeypot?: false; errors: Record<string, string> };

/** A funder asking for its posting to be removed: which posting (name, apply link and site), a private contact address and a
 *  private reason. It is read by a person; nothing is emailed. */
export function validateRemoval(raw: unknown): RemovalVerdict {
  const b = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  if (tidy(b.url_confirm)) return { ok: false, honeypot: true };
  const errors: Record<string, string> = {};
  const program_name = tidy(b.program_name), org_website = tidy(b.org_website), apply_url = tidy(b.apply_url), reason = tidy(b.reason);
  const contact_email = tidy(b.contact_email).toLowerCase();
  if (program_name.length < 3 || program_name.length > 140) errors.program_name = "Enter the program name exactly as it is posted.";
  for (const [k, v] of Object.entries({ org_website, apply_url })) if (v.length < 10 || v.length > 400 || !httpsHost(v)) errors[k] = "Enter a full web address that starts with https://";
  if (!EMAIL.test(contact_email) || contact_email.length > 254) errors.contact_email = "Enter an email address the Grant Matcher team can reach.";
  if (reason.length > 300) errors.reason = "Keep this to 300 characters or fewer.";
  if (!(b.agree === true || b.agree === "true" || b.agree === "on")) errors.agree = "Confirm that you represent this funder.";
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, clean: { program_name, org_website, apply_url, contact_email, reason } };
}

// ---------- asking for a funder's listing to be corrected or removed ----------

/** The request types the "Is this your organization?" form sends. "hide_peers" asks for the funder setting that hides
 *  peer names and proof sentences (data/suppressed.json). */
export const LISTING_ASKS = {
  correction: "Correct something on the listing",
  hide_peers: "Hide the names of groups we funded, and the proof sentences",
  removal: "Remove the listing",
} as const;
export type ListingAsk = keyof typeof LISTING_ASKS;
export interface ListingClean { request_type: ListingAsk; org_name: string; ein: string | null; contact_email: string; reason: string }
export type ListingVerdict =
  | { ok: true; clean: ListingClean; honeypot?: undefined }
  | { ok: false; honeypot: true }
  | { ok: false; honeypot?: false; errors: Record<string, string> };

/** Anyone can send this and the EIN is pre-filled from the card, so it proves nothing: a person checks every request
 *  before anything changes (docs/corrections.md). */
export function validateListing(raw: unknown): ListingVerdict {
  const b = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  if (tidy(b.url_confirm)) return { ok: false, honeypot: true };
  const errors: Record<string, string> = {};
  const request_type = tidy(b.request_type) as ListingAsk;
  if (!Object.hasOwn(LISTING_ASKS, request_type)) errors.request_type = "Choose what you want.";
  const org_name = tidy(b.org_name), reason = tidy(b.reason), contact_email = tidy(b.contact_email).toLowerCase();
  const ein = tidy(b.ein).replace(/[\s-]/g, "");
  if (org_name.length < 2 || org_name.length > 200) errors.org_name = "Enter the organization's name.";
  if (ein && !/^\d{9}$/.test(ein)) errors.ein = "An EIN has 9 numbers, such as 12-3456789. Leave it empty if there is none.";
  if (!EMAIL.test(contact_email) || contact_email.length > 254) errors.contact_email = "Enter an email address the Grant Matcher team can check.";
  if (reason.length > 300) errors.reason = "Keep this to 300 characters or fewer.";
  else if (request_type === "correction" && reason.length < 10) errors.reason = "Say what is wrong and what it should say.";
  if (!(b.agree === true || b.agree === "true" || b.agree === "on")) errors.agree = "Confirm that you speak for this organization.";
  return Object.keys(errors).length ? { ok: false, errors }
    : { ok: true, clean: { request_type, org_name, ein: ein || null, contact_email, reason } };
}

/** The key a caller is rate-limited under: an IPv4 address as is, an IPv6 address by its /64 (one household or one attacker
 *  holds a whole /64, so per-address keys would let one range fill the site cap). null when it isn't an address. */
export function ipKey(raw: string | null | undefined): string | null {
  let ip = String(raw ?? "").trim().toLowerCase().replace(/^\[|\]$/g, "").replace(/%.*$/, "");
  const mapped = ip.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (mapped) ip = mapped[1];
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) return ip.split(".").every((n) => Number(n) <= 255) ? ip : null;
  if (!/^[0-9a-f:]+$/.test(ip) || !ip.includes(":") || (ip.match(/::/g) ?? []).length > 1) return null;
  const [head, tail] = ip.split("::");
  const h = head ? head.split(":") : [], t = tail ? tail.split(":") : [];
  const fill = 8 - h.length - t.length;
  if (ip.includes("::") && fill < 1) return null;
  const groups = ip.includes("::") ? [...h, ...Array(fill).fill("0"), ...t] : h;
  if (groups.length !== 8 || groups.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return null;
  return groups.slice(0, 4).map((g) => g.padStart(4, "0")).join(":") + "::/64";
}

/** What the review commands do: the status a row must be in, the status it moves to. `remove` is the takedown path for an approved posting. */
export const DECISIONS = {
  approve: { from: "pending", to: "approved", done: "approved" },
  reject: { from: "pending", to: "rejected", done: "rejected" },
  remove: { from: "approved", to: "rejected", notePrefix: "removed: ", done: "removed (export again to take it off the site)" },
} as const;
