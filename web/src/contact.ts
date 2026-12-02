// Business contact only. A 990-PF's "how to apply" section is often filled in with a trustee's own name, home address, phone
// and email, and free text that names them. These helpers decide what a card may show: a website, an office mailbox, a PO
// box, suite or firm address, a phone that goes with one of those, and free text that names no person and gives no street.
// Used by the match card (entries.ts) and the "Funders to approach" card (prospects.ts), so both show the same thing.
import type { FoundationRec } from "./score";

const FREE_MAIL = new Set([
  "gmail.com", "googlemail.com", "yahoo.com", "ymail.com", "aol.com", "hotmail.com", "outlook.com", "msn.com", "live.com",
  "icloud.com", "me.com", "mac.com", "comcast.net", "att.net", "sbcglobal.net", "verizon.net", "bellsouth.net", "cox.net",
  "earthlink.net", "protonmail.com", "optonline.net", "charter.net", "mail.com", "gmx.com", "juno.com", "roadrunner.com", "frontier.com",
]);
// An office mailbox, not a person's: "info@", "grants@", "foundation@". Anything else (a first name, initials) is left out.
const ROLE_BOX = /^(info|contact|grants?|grantmaking|grants-?(admin|manager|team)|giving|apply|applications?|admin|administrator|office|foundation|inquir(y|ies)|programs?|support|hello|mail|communications|funding|requests?|trustees?)$/i;
// Words that mark a bank, firm or office address rather than a household. A condo "Unit 59", "#12" or a street name that
// happens to say "Capital" is not one. A PO box, a suite, a floor, or a bank or firm named in the contact or address is.
// Strong words are an address of their own kind wherever they sit in it. Weak firm words ("bank", "trust", "partners",
// "advisors", "wealth", "associates") are also street and city names (Red Bank, Bank Street), so they count only in the
// contact field or in the name that starts the address, never in the street or city.
const STRONG_BIZ = /\b(?:p\.?\s?o\.?\s*(?:box|drawer)|post office (?:box|drawer)|box\s+\d+|suite\s+#?\w+|ste\.?\s*#?\d+\w*|\d+(?:st|nd|rd|th)\s+floor|floor\s+\d+|llp|llc|cpa|law (?:office|firm)|attorneys?)\b|\bn\.a\.|& co\b/i;
const WEAK_BIZ = /\b(?:bank|trust (?:co|company|dept|department|services)|associates|advis\w*|wealth|partners)\b/i;
const BUSINESS = new RegExp(`${STRONG_BIZ.source}|${WEAK_BIZ.source}`, "i"); // for a contact field, where either kind counts
// Words that make a contact an office, a firm or a foundation, not a person.
const ORG_WORD = /\b(?:family|found\w*|fund|trust|bank|inc|llc|llp|corp|company|co|church|association|assn|society|committee|office|dept|department|council|management|services|board|community|united|way|institute|center|centre|national|group|partners|advis\w*|wealth|cpa|ministries|league|club|charit\w*|program|programs|grants|n\.?a)\b/i;
const EMAIL_IN_TEXT = /(?:mailto:)?[\w.+-]+@[\w-]+(?:\.[\w-]+)+/gi;
const PHONE_IN_TEXT = /\(?\b\d{3}\)?[-. ]?\d{3}[-. ]?\d{4}\b|\b\d{3}[-. ]\d{4}\b/g;

/** Free text with email addresses and phone numbers taken out (they can be a person's). */
export function withoutContacts(text: string | undefined): string {
  return String(text ?? "").replace(EMAIL_IN_TEXT, "").replace(PHONE_IN_TEXT, "").replace(/\s{2,}/g, " ").replace(/\s+([.,;])/g, "$1").trim();
}

/** An email address that is a business mailbox: an office role at a domain that isn't a free mail service. */
export function businessEmail(email: string | undefined): string {
  const e = String(email ?? "").trim().toLowerCase();
  const m = e.match(/^([^@\s]+)@([^@\s]+\.[a-z]{2,})$/);
  if (!m || FREE_MAIL.has(m[2]) || !ROLE_BOX.test(m[1])) return "";
  return e;
}

/** Whether a contact field reads as a person's name ("Jane Q Donor", "Emil and Toby Meshberg"), not an office or firm. */
export function looksLikePerson(contact: string | undefined): boolean {
  // "Wendy Kortepeter - President" and "Jane Kelly, Trustee" are the person before the dash or comma.
  const c = String(contact ?? "").split(/\s+[-–—]\s+|,/)[0].replace(/\s+/g, " ").trim();
  if (/^(?:mr|mrs|ms|miss|dr|rev|hon)\.?\s+[A-Za-z]/i.test(c)) return true;
  if (!c || /\d/.test(c) || ORG_WORD.test(c) || BUSINESS.test(c)) return false;
  const words = c.split(" ");
  return words.length >= 1 && words.length <= 5 && words.every((w) => /^[A-Za-z][A-Za-z.'-]*$/.test(w));
}

const STREET = /\b\d{1,6}\s+(?:[NSEW]\.?\s+)?(?:[A-Za-z0-9.'-]+\s+){0,3}(?:st|street|ave|avenue|rd|road|dr|drive|ln|lane|blvd|boulevard|ct|court|way|pl|place|pkwy|parkway|hwy|highway|cir|circle|trl|trail|ter|terrace)\b/i;
const STATE_ZIP = /\b(?:A[KLRZ]|C[AOT]|D[CE]|FL|GA|HI|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[AT]|W[AIVY])\s+\d{5}(?:-\d{4})?\b/i;
// A name after a cue: "contact Deanne Welsh", "Attn: Mr. Battle", "request from Jane", "submitted to Smith".
const CUE = /\b(?:contact|attn\.?|attention|request(?:s)? from|submitted to|addressed to|letter to|c\/o|care of|mr\.?|mrs\.?|ms\.?|miss|dr\.?|call|write to|send to|see)\s*:?\s+((?:[A-Za-z][A-Za-z.'-]*)(?:\s+[A-Za-z][A-Za-z.'-]*){0,2})/gi;
const STRONG_CUE = /\b(?:attention of|contacting|contract|trustee|obtained from|available from|forwarded to|directed to|mailed to|mail to|contact|call|write to|letter to|send to|ask for|attn\.?|attention|requests? from|submitted to|addressed to|c\/o|care of|mr\.?|mrs\.?|ms\.?|miss|dr\.?)(?=\s*:?\s+([a-z][a-z.'-]*))/gi;
const NOT_NAME = new Set(["us", "the", "our", "a", "an", "any", "this", "that", "them", "their", "trustees", "trustee", "board", "office", "foundation", "grant", "grants",
  "grantmaker", "website", "web", "site", "directly", "in", "at", "to", "by", "for", "with", "of", "on", "and", "or", "if", "as", "we", "you", "your", "it", "its",
  "all", "each", "one", "none", "no", "not", "form", "application", "applications", "proposal", "proposals", "letter", "letters", "request", "requests", "organization",
  "organizations", "please", "above", "below", "attached", "information", "info", "details", "email", "mail", "phone", "telephone", "address", "president", "director",
  "executive", "administrator", "committee", "officer", "officers", "secretary", "treasurer", "manager", "staff", "bank", "company", "trust", "department", "dept",
  "person", "name", "names", "above", "instructions", "schedule", "listed", "line", "lines", "box", "number", "telephone", "e-mail", "before", "after", "annually", "when", "who", "what", "how", "nothing", "anyone", "everyone", "him", "her", "questions", "dates", "date", "deadlines", "representative", "contribution", "contributions", "donor", "donors", "fund", "funds", "foundation's", "regarding", "about", "concerning", "prior", "if", "is", "are", "be", "should", "must", "may", "can", "will", "would", "upon", "regular", "paper", "written", "writing", "mail", "online", "internet", "program", "programs", "charities", "charity", "nonprofits", "non-profit", "nonprofit", "qualified", "eligible", "interested", "public", "local", "tax-exempt", "exempt", "individuals", "groups", "agencies", "churches", "schools", "panel", "member", "members", "applicant", "applicants", "guidelines", "instructions", "page", "pages", "section"]);
// A contact's surname as a whole-word pattern, built once per name.
const surnames = new Map<string, RegExp>();
const surnameRe = (w: string) => {
  let re = surnames.get(w);
  if (!re) surnames.set(w, (re = new RegExp(`\\b${w.replace(/[^a-z]/g, "")}\\b`)));
  return re;
};
const TITLE_WORD = /^(?:mr|mrs|ms|miss|dr)\.?$/i;

/** True when free text from a return names a person or gives a street address: a street address, a state and ZIP, a capitalised
 *  name after "contact", "attn", "request from", "Mr." and the like, or the contact's own name. */
export function namesAPerson(text: string | undefined, contact?: string): boolean {
  const t = String(text ?? "");
  if (!t) return false;
  if (STREET.test(t) || STATE_ZIP.test(t)) return true;
  if (/\b\w+\s+at\s+\w+\s+dot\s+(?:org|com|net|edu|us)\b/i.test(t)) return true; // an email written out to dodge a scrub
  // Tidied returns are lowercase after the first letter, so after a strong cue any word that isn't a plain noun is a name.
  for (const m of t.matchAll(STRONG_CUE)) if (!NOT_NAME.has(m[1].toLowerCase().replace(/\.$/, ""))) return true;
  for (const m of t.matchAll(CUE)) {
    const cue = m[0].slice(0, m[0].length - m[1].length).toLowerCase();
    const words = m[1].split(/\s+/);
    const first = words[0];
    if (/^(?:mr|mrs|ms|miss|dr)\b/.test(cue.trim()) && !NOT_NAME.has(first.toLowerCase())) return true; // "Mr. Battle"
    if (/^[A-Z]/.test(first) && !NOT_NAME.has(first.toLowerCase()) && !TITLE_WORD.test(first)) return true;
    if (TITLE_WORD.test(first) && words[1] && /^[A-Z]/.test(words[1])) return true;
  }
  // "Jane Kelly, Trustee": two words, then a comma and an office held.
  for (const m of t.matchAll(/([A-Za-z.'-]+)\s+([A-Za-z.'-]+),\s*(?:co-?)?(?:trustee|president|director|treasurer|secretary|chair\w*)\b/gi)) {
    if (!NOT_NAME.has(m[1].toLowerCase()) && !NOT_NAME.has(m[2].toLowerCase())) return true;
  }
  if (looksLikePerson(contact)) {
    const lower = t.toLowerCase();
    const parts = String(contact).split(",")[0].toLowerCase().split(/[^a-z'-]+/).filter((w) => w.length >= 3 && w !== "and" && w !== "the");
    if (parts.filter((w) => lower.includes(w)).length >= Math.min(2, parts.length) && parts.length >= 1) return true;
    const surname = parts[parts.length - 1];
    if (surname && !NOT_NAME.has(surname) && surnameRe(surname).test(lower)) return true;
  }
  return false;
}

/** A free-text field with contacts taken out, cut to `max` characters when given, or "" when what is left names a person or a
 *  street (the card then says to check the website). The cut is checked too, since it can end on a cue. */
export function safeText(text: string | undefined, contact?: string, max?: number): string {
  let clean = withoutContacts(text);
  if (max && clean.length > max) clean = clean.slice(0, max).replace(/\s+\S*$/, "");
  return namesAPerson(clean, contact) ? "" : clean;
}

/** A mailing address a card may show. A community, public or federated foundation's office address, always. A private
 *  foundation's only when it is a PO box, a suite, a floor, or a bank or firm named in the contact or the address. */
export function businessMail(address: string | undefined, contact: string | undefined, kind: string | undefined): string {
  const a = withoutCareOf(String(address ?? ""));
  if (!a) return "";
  if ((kind ?? "Private foundation") !== "Private foundation") return a;
  // Strong words anywhere; weak firm words only in the contact, or in the name that starts the address (before its first digit).
  const lead = a.split(/\d/)[0];
  const who = looksLikePerson(contact) ? "" : contact ?? "";
  return STRONG_BIZ.test(`${a} ${who}`) || WEAK_BIZ.test(`${lead} ${who}`) ? a : "";
}

// A "c/o" or "attn" line names whoever the mail is for. It is dropped, and the rest of the address kept, unless what it names
// is an institution: a bank, trust company or firm ("c/o Regions Bank Trust Dept"). A person with a CPA or law title is not.
const CARE_OF = /\b(?:c\/o|care of|attn\.?|attention(?: of)?)\s*:?\s+([^,\d]*?)(?=\s*(?:,|\d|p\.?\s?o\.?\s*(?:box|drawer)|post office|box\b|suite\b|ste\b|drawer\b|$))/gi;
const INSTITUTION = /\b(?:bank|trust|n\.a\.|company|co|inc|corp|llp|llc|advisors?|advisory|wealth|capital|financial|partners|associates|management|group|services|dept|department|trustee services)\b/i;

export function withoutCareOf(address: string): string {
  const out = address.replace(CARE_OF, (all, who: string) => (INSTITUTION.test(who) ? all : ""));
  return out.replace(/\s{2,}/g, " ").replace(/^[\s,;:-]+|[\s,;:-]+$/g, "").replace(/\s+,/g, ",").trim();
}

export function phoneDigits(v: string | undefined): string {
  let d = String(v ?? "").replace(/\D/g, "");
  if (d.length === 11 && d.startsWith("1")) d = d.slice(1);
  return d.length === 10 ? d : "";
}

export interface ApplyContacts {
  email: string;
  /** The phone as filed, only when it goes with a business email or address, and the contact isn't a person. */
  phone: string;
  mail: string;
  materials: string;
  deadlines: string;
  restrictions: string;
  /** A free-text field was left out because it named a person or a street. */
  dropped: boolean;
}

/** What a card may show from a foundation's how-to-apply section. A community, public or federated foundation's office phone
 *  shows unless the contact is a person; a private foundation's phone shows only beside an office email or a business address. */
function computeContacts(r: Pick<FoundationRec, "kind" | "_apply" | "apply">, max?: { materials?: number; deadlines?: number }): ApplyContacts {
  const a = (r._apply ?? r.apply ?? {}) as Record<string, string>;
  const org = (r.kind ?? "Private foundation") !== "Private foundation";
  const person = looksLikePerson(a.contact);
  const email = businessEmail(a.email);
  const mail = businessMail(a.address, a.contact, r.kind);
  const phone = phoneDigits(a.phone) && !person && (org || Boolean(email) || Boolean(mail)) ? String(a.phone) : "";
  const text = (v: string | undefined, n?: number) => (v ? safeText(v, a.contact, n) : "");
  const out = { materials: text(a.materials, max?.materials), deadlines: text(a.deadlines, max?.deadlines), restrictions: text(a.restrictions) };
  const dropped = Boolean(a.dropped || (a.materials && !out.materials) || (a.deadlines && !out.deadlines) || (a.restrictions && !out.restrictions));
  return { email, phone, mail, ...out, dropped };
}

// The scrub reads every pattern above, so it is done once per record: a record's how-to-apply object is the same object in every
// ranking of it (the scorer copies the record, not its apply block), and a card only needs it when it is built or shown.
const memo = new WeakMap<object, Map<string, ApplyContacts>>();

export function applyContacts(r: Pick<FoundationRec, "kind" | "_apply" | "apply">, max?: { materials?: number; deadlines?: number }): ApplyContacts {
  const key = r._apply ?? r.apply;
  if (!key || typeof key !== "object") return computeContacts(r, max);
  const id = `${r.kind ?? ""}|${max?.materials ?? ""}|${max?.deadlines ?? ""}`;
  let by = memo.get(key);
  if (!by) memo.set(key, (by = new Map()));
  let got = by.get(id);
  if (!got) by.set(id, (got = computeContacts(r, max)));
  return got;
}
