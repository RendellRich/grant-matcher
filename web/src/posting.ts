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
export const RATE = { perIpHour: 2, perIpDay: 5, siteDay: 300 } as const;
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
const URL_IN_TEXT = /https?:\/\/|\bwww\.|\b[a-z0-9-]+\.(?:com|org|net|edu|gov|io|us|info|biz)\b/i;
const EMAIL = /^[^\s@<>"'`,;]+@[^\s@<>"'`,;]+\.[A-Za-z]{2,}$/;
const MONEY_CAP = 1_000_000_000;
const SHARED_HOSTS = /(^|\.)(github\.io|githubusercontent\.com|blogspot\.com|wixsite\.com|herokuapp\.com|netlify\.app|vercel\.app|weebly\.com|wordpress\.com|squarespace\.com|pages\.dev|web\.app|firebaseapp\.com|azurewebsites\.net|(com|org|net|edu|gov)\.(au|uk|nz|br|mx|za)|co\.(uk|nz|za|jp|in))$/;
// An address written out to dodge the scrub: "jane (at) acme (dot) org", "acme dot org".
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
    if (withoutContacts(v) !== v || OBFUSCATED.test(v)) errors[k] = "Remove email addresses and phone numbers. This text is public.";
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
export function rateVerdict(c: { ipHour: number; ipDay: number; siteDay: number }): "ok" | "ip" | "site" {
  if (c.siteDay >= RATE.siteDay) return "site";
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

export function exportApproved(rows: SubmissionRow[], now: Date = new Date()): PostedRec[] {
  return rows.filter((r) => r.status === "approved" && isLive(r, now)).map((r) => ({
    id: r.id, org_name: r.org_name, org_website: r.org_website, program_name: r.program_name, funds: r.funds, who_can_apply: r.who_can_apply,
    org_types: r.org_types, states: r.states, counties: r.counties, award_min: r.award_min, award_max: r.award_max,
    deadline: r.deadline, rolling: r.rolling, apply_url: r.apply_url, support_kind: r.support_kind,
  })).sort((a, b) => (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999") || a.id.localeCompare(b.id));
}

export const awardText = (r: Pick<PostedRec, "award_min" | "award_max">) => {
  const m = (n: number) => `$${n.toLocaleString("en-US")}`;
  return r.award_min !== null && r.award_max !== null ? (r.award_min === r.award_max ? m(r.award_min) : `${m(r.award_min)} to ${m(r.award_max)}`)
    : r.award_max !== null ? `Up to ${m(r.award_max)}` : r.award_min !== null ? `From ${m(r.award_min)}` : "";
};

/** A posting in the shape the open-call scorer reads (scoreFlorida), so the same words, nonprofit-fit and cautions apply. */
export function toScorerRec(r: PostedRec): FloridaRec {
  return {
    id: `posted-${r.id}`, csfa: "", title: r.program_name, agency: r.org_name, objectives: r.funds, assistance: SUPPORT_KINDS[r.support_kind],
    applicant_types: r.who_can_apply, nonprofit_eligible: true, earmark: false, restrictions: "", application: "", award: awardText(r),
    deadlines: r.rolling ? "Rolling" : r.deadline ?? "", contact: "", web: r.org_website, subjects: r.org_types.join(" "), url: r.apply_url,
    rolling: r.rolling, closes: r.deadline,
  };
}

/** Postings for a state's nonprofits that are still open (the page also drops one whose deadline passes while it is open). */
export const postedFor = (rows: PostedRec[], state: string, now: Date = new Date()) => rows.filter((r) => isLive(r, now) && r.states.includes(state));
