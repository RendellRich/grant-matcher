// "How to get in the door" for a funder to approach: proof it funds work like yours, a plain label for how to approach it,
// and peer organizations it funded. Everything is worked out from fields the foundation's 990-PF record already has
// (its listed grants, giving history, apply text), with no outside lookup and no model, and it never touches a score.
//
// PRIVACY (Ren's standing rule): no person is ever named here. A listed grant is dropped before anything is counted or shown when
// its recipient is not clearly an organization (see `orgName`) or its purpose is for a person (scholarship, tuition, medical,
// an individual's need). Peers are organizations only, shown by name and city, never a purpose text. The rules below are the
// documented thresholds; README "Funders to approach" repeats them.
import { namesAPerson } from "./contact";
import { keywordHits, money, NO_UNSOLICITED, SCHOLARSHIP, STATE_NAMES, type FoundationRec, type SampleGrant } from "./score";

const stateName = (code: string | undefined) => (code ? (STATE_NAMES as Record<string, string>)[code] ?? code : "");
const plural = (n: number, noun: string) => `${n.toLocaleString("en-US")} ${noun}${n === 1 ? "" : "s"}`;
const sized = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n > 0;
const squash = (s: string) => s.replace(/\s+/g, " ").trim();
const titled = (s: string) => s.toLowerCase().replace(/(^|[\s(&/-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase());

// ---------- thresholds ----------

/** How to approach: the latest return counts only when it is this many years old or less ("in the last 2 years"). */
export const DOOR_MAX_AGE = 2;
/** "Gives to the same groups each year": grants in each of the last four years and at most this share of the latest year's grantees were new to it. */
export const REPEAT_MAX_NEW = 0.2;
/** "Gave to new organizations": at least this share of the latest year's grantees were new to it. (Between the two, neither label.) */
export const NEW_MIN_SHARE = 0.3;
/** "Small and local": it gave at most this much on its latest return... */
export const SMALL_TOTAL = 250_000;
/** ...and at least this share of its grants went to organizations in its own state. */
export const LOCAL_SHARE = 0.8;
/** Peers shown per funder. */
export const MAX_PEERS = 5;

// ---------- which listed grants may be used ----------

// A purpose that is for a person, not an organization's program.
export const PEOPLE_PURPOSE = new RegExp(`${SCHOLARSHIP.source}|\\bstudents?\\b|\\bfinancial aid\\b|\\bmedical\\b|\\bsurger\\w+|\\bfuneral|\\bhardship\\b|\\bindiv\\w*|\\bneedy\\b|\\bpersonal\\b|\\bliving expenses?\\b|\\bstipend\\b|\\bfellowship\\b|\\bgift to\\b|\\bin memory\\b|\\bin honor\\b|\\brelief for\\b|\\bassistance to\\b`, "i");
// A name that carries a person's title or suffix, or a comma between a surname and a given name.
const PERSON_MARK = /\b(?:archbishop|bishop|monsignor|msgr|father|rabbi|pastor|sister|brother|mr|mrs|ms|miss|dr|rev|hon|jr|sr|ii|iii|iv|md|dds|dmd|esq|cpa|phd|trustee|estate of|in memory of|in honor of|scholarships?|tuition|student aid)\b\.?/i;
const FIRST_NAMES = new Set(("james john robert michael william david richard joseph thomas charles christopher daniel matthew anthony mark donald steven paul andrew joshua kenneth kevin brian george edward ronald timothy jason jeffrey ryan jacob gary nicholas eric jonathan stephen larry justin scott brandon benjamin samuel gregory frank alexander raymond patrick jack dennis jerry tyler aaron jose adam nathan henry zachary douglas peter kyle noah ethan jeremy walter christian keith roger terry austin sean gerald carl harold dylan arthur lawrence jordan jesse bryan billy bruce gabriel joe logan albert willie alan eugene russell vincent philip bobby johnny bradley "
  + "mary patricia jennifer linda elizabeth barbara susan jessica sarah karen lisa nancy betty margaret sandra ashley kimberly emily donna michelle carol amanda dorothy melissa deborah stephanie rebecca sharon laura cynthia kathleen amy shirley angela helen anna brenda pamela nicole emma samantha katherine christine debra rachel catherine carolyn janet ruth maria heather diane virginia julie joyce victoria olivia kelly christina lauren joan evelyn judith megan cheryl andrea hannah martha jacqueline frances gloria ann teresa kathryn sara janice jean alice madison doris abigail julia judy grace denise amber marilyn beverly danielle theresa sophia marie diana brittany natalie isabella charlotte rose alexis kayla "
  + "phillip patricia harry ray earl clarence leonard howard fred ralph lloyd herbert norman louis stanley leo carlos oscar ernest ruby lillian edna ethel florence mildred irene lois marion louise annie ida bernice vera"
).split(" "));
// Given names that are also places or saints, and the words before a place name: "West Virginia Symphony", "Society of St Paul".
const PLACE_NAMES = new Set("christian virginia paul grace austin madison lawrence charlotte florence jordan rose kelly linda scott logan douglas howard henry john mary peter ann anna maria teresa marie leo jose helen".split(" "));
const PLACE_LEAD = new Set("st saint san santa fort lake mount port west east north south of county cabin glen loma little mother ss".split(" "));
// Words that make a recipient an institution on their own. A foundation, fund or trust is also a person's namesake, so those count
// only with a topical word (TOPIC); "Inc" alone says nothing.
const STRONG_ORG = /\b(?:centers?|centres?|societ(?:y|ies)|associations?|assn|councils?|leagues?|clubs?|alliances?|coalitions?|institutes?|universit(?:y|ies)|colleges?|schools?|academ(?:y|ies)|churches|church|ministr(?:y|ies)|museums?|librar(?:y|ies)|hospitals?|clinics?|ymca|ywca|habitat|united way|humane|zoo|zoological|theat(?:er|re)s?|symphony|ballet|opera|orchestra|shelters?|pantry|food bank|conservancy|preserve|botanic\w*|gardens?|partnerships?|networks?|agency|agencies|department|district|county|city of|town of|village of|scouts?|rescue|hospice|salvation army|red cross|collaborative|initiative|corps|camps?|chamber|authority|commission|laborator(?:y|ies)|aquarium|sanctuary|wildlife|services|program|programs|project|projects|coalition|mission|ministries|temple|synagogue|congregation|yeshiva|kehila|seminary|parks?)\b/i;
const FUNDISH = /\b(?:foundations?|funds?|trusts?|charit(?:y|ies|able)|memorial|endowment|fdn)\b/i;
const TOPIC = /\b(?:community|education\w*|children'?s?|youth|health\w*|arts?|literacy|reading|animal|environment\w*|conservation|cancer|heart|science|research|library|schools?|families|family services|women'?s|seniors?|veterans|housing|hunger|disabilit\w*|wildlife|nature|humane|cultural|civic|public|united)\b/i;

// Words that may lead an organization's name before its institution word without being a person's surname: generic, faith, place-lead
// and state words. Any other leading word ("Reitz Memorial", "Phelps Mansion Museum", "Didi Hirsch Mental Health") could be a surname
// and the name is dropped, unless the word is a place of the grant itself ("Sarasota Reading Center" for a grant in Sarasota).
const COMMON = new Set(("american national united greater first second third new old north south east west central northern southern eastern western upper lower gulf bay coast coastal valley "
  + "metro metropolitan big little junior international global local regional state city county boys girls children childrens youth family families friends friend habitat goodwill salvation red "
  + "catholic jewish lutheran baptist methodist episcopal presbyterian christian hebrew islamic orthodox evangelical st saint san santa fort lake mount port the of and for in at a an to with on by "
  + "community public free open safe healthy good great holy sacred blessed hope faith unity peace bright rising living special future vincent de paul big brothers sisters meals wheels "
  + "area areas senior seniors women womens men mens adult adults early rural urban inner downtown tri multi pre post sun moon star river mountain ocean island beach park garden forest woods").split(" "));
const STATE_WORDS = new Set(Object.values(STATE_NAMES).join(" ").toLowerCase().split(/[^a-z]+/).filter(Boolean));

/** Whether a recipient name reads as an organization: an institution word, or a foundation word with a topical word, and no
 *  person's title, suffix, given name, street or cue, and no leading word that could be a surname. `known` are lowercase words of
 *  the grant's own place. When in doubt it is not an organization, so it is not shown. */
export function orgName(raw: string | undefined, known: Set<string> = new Set()): boolean {
  let t = squash(String(raw ?? "")).replace(/,\s*(?:inc|incorporated|llc|corp|co|ltd)\.?$/i, "");
  if (t.length < 4 || /[,;@\d/()[\]]|\s[-–—]|[-–—]\s/.test(t.replace(/\b(?:19|20)\d{2}\b/g, "")) || PERSON_MARK.test(t) || namesAPerson(t)) return false;
  const words = t.toLowerCase().replace(/^the\s+/, "").split(/[^a-z']+/).filter(Boolean);
  if (words.length && FIRST_NAMES.has(words[0].replace(/'s$/, ""))) return false;
  // A given name anywhere in it, other than one that is also a place or a saint ("West Virginia", "St Paul", "Anna Maria Island"),
  // and "FBO" (for the benefit of): a person's name or a fund for one. This costs some real organizations, never a person.
  const toks = t.split(/[^\p{L}'’]+/u).filter(Boolean);
  for (let i = 0; i < toks.length; i++) {
    const w = toks[i].toLowerCase().replace(/['’]s$/, "");
    if (w === "fbo" || (w.length === 1 && w !== "a")) return false; // FBO, or a middle initial: a person
    if (!FIRST_NAMES.has(w) || i + 1 >= toks.length) continue;
    const before = i ? toks[i - 1].toLowerCase() : "";
    if (PLACE_LEAD.has(before)) continue;
    // A name that is also a place or a saint passes only before an institution or place word ("Virginia Symphony", "Madison County").
    const next = toks[i + 1];
    if (PLACE_NAMES.has(w) && (STRONG_ORG.test(next) || TOPIC.test(next) || /^(?:county|city|high|island|arbor|hills?)$/i.test(next))) continue;
    return false;
  }
  // The words before the first institution, foundation or topic word must be common words, states or the grant's own place.
  for (const w of toks) {
    const lw = w.toLowerCase().replace(/['’]s$/, "");
    if (STRONG_ORG.test(lw) || FUNDISH.test(lw) || TOPIC.test(lw)) break;
    if (!COMMON.has(lw) && !STATE_WORDS.has(lw) && !known.has(lw) && !THEMES.some(([, re]) => re.test(lw))) return false;
  }
  if (STRONG_ORG.test(t)) return true;
  return FUNDISH.test(t) && TOPIC.test(t);
}

/** A listed grant that reads as going to a person: a purpose for a person, or a recipient shaped like a name (two or three plain words,
 *  no institution, foundation or company word) that starts with a given name or has an initial. Used only for the door label, so a
 *  misread makes a card say less, never more. An institution dropped for a leading word that could be a surname is not a person's row. */
const personRow = (g: SampleGrant) => {
  if (g.p === 1) return true; // the export took the name out and noted it read as a person's (export_web.py)
  if (PEOPLE_PURPOSE.test(`${g.purpose ?? ""} ${g._purpose ?? ""}`)) return true;
  const n = squash(g._to ?? g.to ?? ""); // the server's slim copy drops the names it can't show
  const toks = n.split(" ");
  const first = toks[0].toLowerCase().replace(/\W/g, "");
  return /^[\p{L}.'-]+(?: [\p{L}.'-]+){1,2}$/u.test(n) && toks.length <= 3 && (FIRST_NAMES.has(first) || toks.some((w) => /^[A-Za-z]\.?$/.test(w))) && !STRONG_ORG.test(n) && !FUNDISH.test(n) && !TOPIC.test(n) && !/\b(?:inc|llc|corp|co|ltd)\b/i.test(n);
};

const placeWords = (g: SampleGrant) => new Set(String(g.city ?? "").toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2));

/** A listed grant that may be counted and shown: the export vouches for the recipient ("o": 1, grantmatch/peerorgs.py: named by 3 or
 *  more foundations, or only common words), it passes the name rules here, and its purpose isn't a person's. A row without the mark is
 *  never shown, so older data shows no peers rather than a guess. */
export function orgGrant(g: SampleGrant | null | undefined): g is SampleGrant {
  return Boolean(g && typeof g === "object" && g.o === 1 && orgName(g._to ?? g.to, placeWords(g)) && !PEOPLE_PURPOSE.test(`${g.purpose ?? ""} ${g._purpose ?? ""}`));
}

/** The grants of a record that pass the people filter. */
export const orgGrants = (r: Pick<FoundationRec, "sample_grants">): SampleGrant[] => (r.sample_grants ?? []).filter(orgGrant);

/** A grant's city as a card may show it: a place, not a mailing address ("PO Box", digits, "c/o") or anything that names a person. */
export function placeName(g: Pick<SampleGrant, "city" | "_city_title">): string {
  const c = squash(g._city_title ?? titled(String(g.city ?? "")));
  return !c || /\bbox\b|\d|c\/o|\bp\.?\s?o\b|[@,;/]/i.test(c) || namesAPerson(c) ? "" : c;
}

// ---------- themes ----------

/** Subject themes, first match wins. The plain phrase is what the card says ("youth and children"). */
export const THEMES: [string, RegExp][] = [
  ["literacy and reading", /literac|\breading\b|\bread\b|librar|\bbooks?\b/i],
  ["mental health and recovery", /\bmental\b|\bcounsel|\brecovery\b|addict|behavioral|suicide/i],
  ["health", /\bhealth|\bclinic|hospital|\bmedic|cancer|hospice|wellness|dental|disease|\bnurs/i],
  ["food and hunger", /\bfood|hunger|pantry|\bmeals?\b|nutrition|feeding/i],
  ["housing and homelessness", /\bhousing\b|homeless|shelter|habitat|\brent\b/i],
  ["environment and animals", /\benvironment|\bconserv|wildlife|animal|humane|\bparks?\b|garden|\bnature\b|marine|rescue|\bzoo|aquarium|sanctuary|botanic/i],
  ["arts and culture", /\barts?\b|music|theat|museum|symphony|ballet|\bopera\b|cultur|orchestra|\bdance\b/i],
  ["youth and children", /youth|child|\bkids?\b|\bboys\b|\bgirls\b|\bteens?\b|mentor|scout|\bymca\b|big brothers|big sisters/i],
  ["education", /school|educat|academy|tutor|learning|\bstem\b|college|universit|seminary/i],
  ["older adults", /senior|elder|aging|older adults/i],
  ["people with disabilities", /disab|special needs|\bblind|\bdeaf|autis|easter seals/i],
  ["veterans", /veteran|military/i],
  ["jobs and economic help", /workforce|\bjobs?\b|employ|career|economic|small business/i],
  ["family services", /famil|domestic|abuse|crisis|\bwomen|victim/i],
  ["faith-based work", /church|ministr|faith|christian|catholic|synagogue|temple|\bmission\b/i],
  ["community and civic work", /communit|neighborhood|civic|united way|chamber/i],
];
const themeOf = (g: SampleGrant) => {
  const text = `${g._to ?? g.to} ${g.purpose ?? ""}`;
  return THEMES.find(([, re]) => re.test(text))?.[0] ?? "";
};

// ---------- proof ----------

export interface Proof {
  /** Its listed grants, and how many of them are to organizations (the rest are left out before anything is counted). */
  listed: number;
  orgs: number;
  /** Kinds of organizations among those grants, most first. */
  themes: { theme: string; n: number }[];
  /** The median of all its grants, and of the grants that match your key words (null when none). */
  median: number | null;
  matchedMedian: number | null;
  /** Grants to organizations in your cities (or county), and in your state across all of its grants. */
  here: number;
  inState: number;
  stateTotal: number;
  /** Listed grants whose name or purpose mentions your key words (among those confirmed as organizations). */
  matched: number;
  /** One plain sentence, or "" when the listed grants say nothing about your work. */
  sentence: string;
}

const middle = (xs: number[]) => {
  const s = xs.filter(sized).sort((a, b) => a - b);
  if (!s.length) return null;
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};
const list = (xs: string[]) => (xs.length < 3 ? xs.join(" and ") : `${xs.slice(0, -1).join(", ")}, and ${xs[xs.length - 1]}`);

/** Proof a foundation funds work like yours, from its listed grants to organizations. `keywords` are the profile's key words,
 *  `cities` its cities (a county already expanded), `state` its state code. The sentence says "listed" because a return lists
 *  only its largest grants. */
export function proofFor(r: FoundationRec, keywords: string[], cities: string[], state: string): Proof {
  const grants = orgGrants(r);
  const words = keywords.map((k) => k.trim()).filter(Boolean);
  const mine = new Set(cities.map((c) => c.trim().toLowerCase()).filter(Boolean));
  const counts = new Map<string, number>();
  for (const g of grants) { const t = themeOf(g); if (t) counts.set(t, (counts.get(t) ?? 0) + 1); }
  const themes = [...counts.entries()].map(([theme, n]) => ({ theme, n })).sort((a, b) => b.n - a.n || a.theme.localeCompare(b.theme)).slice(0, 3);
  const near = grants.filter((g) => g.state === state && mine.has(String(g.city ?? "").toLowerCase()));
  const hit = (g: SampleGrant) => keywordHits(words, `${g._to ?? g.to} ${g.purpose ?? ""}`);
  const matched = words.length ? grants.filter((g) => hit(g).length) : [];
  const both = matched.filter((g) => near.includes(g));
  const typical = (gs: SampleGrant[]) => middle(gs.map((g) => g.amount as number));
  // Most-used key words among the matched grants, up to two.
  const tally = new Map<string, number>();
  for (const g of matched) for (const k of hit(g)) tally.set(k, (tally.get(k) ?? 0) + 1);
  const said = [...tally.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 2).map(([k]) => k);
  const placeOf = (gs: SampleGrant[]) => list([...new Set(gs.map(placeName).filter(Boolean))].sort().slice(0, 3));
  const M = (r.sample_grants ?? []).length;
  const sure = grants.length < M ? ` Only ${grants.length} of the ${M} could be confirmed as organizations, and only those are counted.` : "";
  let sentence = "";
  if (grants.length < 3) { /* too few organizations listed to say anything */ } else if (both.length) {
    const m = typical(both);
    sentence = `${both.length} of its ${M} listed grants went to groups whose name or purpose mentions ${list(said)}, in ${placeOf(both)}${m ? `, typically ${money(m)} for those` : ""}.${sure}`;
  } else if (matched.length) {
    const m = typical(matched);
    sentence = `${matched.length} of its ${M} listed grants went to groups whose name or purpose mentions ${list(said)}${m ? `, typically ${money(m)} for those` : ""}.${sure}`;
  } else if (themes.length && grants.length >= 3) {
    const top = themes[0];
    const m = typical(grants.filter((g) => themeOf(g) === top.theme));
    sentence = `${top.n} of its ${M} listed grants went to groups in ${top.theme}${near.length ? `, ${near.length} of them in your area` : ""}${m ? `, typically ${money(m)} for those` : ""}.${sure}`;
  }
  return {
    listed: (r.sample_grants ?? []).length, orgs: grants.length, themes, median: sized(r.grant_median) ? r.grant_median : null,
    matchedMedian: matched.length ? typical(matched) : null, matched: matched.length, here: near.length,
    inState: r.recipient_states?.[state] ?? 0, stateTotal: r.grant_count ?? 0, sentence,
  };
}

// ---------- peers ----------

export interface Peer { name: string; place: string; amount: number | null; why: string; href?: string }

/** Up to five organizations it funded that look most like you: key words in the name or purpose first, then your cities, then
 *  your state, then the larger grant. Organizations only, once each. A recipient with its own EIN links to its ProPublica page;
 *  the returns' grant lists carry no EIN, so no link is made without one. */
export function peersFor(r: FoundationRec, keywords: string[], cities: string[], state: string): Peer[] {
  const words = keywords.map((k) => k.trim()).filter(Boolean);
  const mine = new Set(cities.map((c) => c.trim().toLowerCase()).filter(Boolean));
  const seen = new Set<string>();
  const scored: { p: Peer; score: number }[] = [];
  for (const g of orgGrants(r)) {
    const name = squash(g._to ?? titled(g.to));
    const key = name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const hits = keywordHits(words, `${name} ${g.purpose ?? ""}`);
    const here = g.state === state && mine.has(String(g.city ?? "").toLowerCase());
    const inState = g.state === state;
    const why = [hits.length ? `matches ${hits.slice(0, 2).join(", ")}` : "", here ? "in your area" : inState ? `in ${stateName(state)}` : ""].filter(Boolean).join("; ");
    const city = placeName(g);
    const ein = String((g as { ein?: string }).ein ?? "").replace(/\D/g, "");
    scored.push({
      score: hits.length * 10 + (here ? 4 : 0) + (inState ? 2 : 0),
      p: { name, place: [city, g.state].filter(Boolean).join(", "), amount: sized(g.amount) ? g.amount : null, why,
        ...(ein.length === 9 ? { href: `https://projects.propublica.org/nonprofits/organizations/${ein}` } : {}) },
    });
  }
  return scored.sort((a, b) => b.score - a.score || (b.p.amount ?? 0) - (a.p.amount ?? 0) || a.p.name.localeCompare(b.p.name)).slice(0, MAX_PEERS).map((x) => x.p);
}

// ---------- how to get in the door ----------

export type DoorKind = "invitation" | "closed" | "same-groups" | "new-names" | "small-local" | "unclear";
export interface Door {
  kind: DoorKind;
  /** What to tell the reader. */
  label: string;
  /** The filing facts behind it, in a phrase. The card says "Based on their filings" first. */
  basis: string;
}
const LABELS: Record<DoorKind, string> = {
  invitation: "Invitation only: start with a short letter of inquiry",
  closed: "Not taking requests right now: check its website for when it reopens",
  "same-groups": "Gives to the same groups each year: hard to break in",
  "new-names": "Gave to new organizations in the last 2 years: open to new names",
  "small-local": "Small and local",
  unclear: "No clear pattern in its filings: check its website, then send a short letter of inquiry",
};
// Restriction text that limits grants to a defined group of people: "graduates of ...", "members of ...", "residents of ...".
// "Residents of" counts only as a limit ("limited to residents of"), not as a service area ("serving residents of").
const GROUP_ONLY = /\b(?:graduates|alumni|members|employees|students|relatives|descendants|congregants|parishioners)\s+(?:of|from|at)\b|\b(?:limited|restricted|only|exclusively)\s+(?:to\s+)?(?:\w+\s+){0,3}residents\s+of\b/i;
const pct = (x: number) => `${Math.round(x * 100)}%`;

/** A plain label for how to get in the door, worked out from its giving history and filing text. Rules, in this order:
 *  1. Invitation only: its return says it gives only to preselected organizations or takes no unsolicited requests, or its website says it
 *     isn't taking requests.
 *  2. New names: its latest return is within DOOR_MAX_AGE years and at least NEW_MIN_SHARE (30%) of that year's grantees were new to it.
 *  3. Same groups: grants in each of the last four years, latest return within DOOR_MAX_AGE years, and at most REPEAT_MAX_NEW (20%) of
 *     that year's grantees were new to it.
 *  4. Small and local: it gave at most SMALL_TOTAL ($250,000) and at least LOCAL_SHARE (80%) of its grants went to its own state.
 *  Otherwise "unclear". It is a reading of the filings, never a promise, so the card says "Based on their filings". */
export function doorFor(r: Pick<FoundationRec, "preselected_only" | "apply" | "_apply" | "_cycle" | "hist" | "tax_year" | "grants_total" | "grant_count" | "recipient_states" | "state" | "sample_grants">, today: Date): Door {
  const a = (r._apply ?? r.apply ?? {}) as Record<string, string>;
  // A funder of people, or of a defined group, is never "invitation only" or "new organizations": those labels are for organizations.
  const listed = (r.sample_grants ?? []).length;
  const people = (r.sample_grants ?? []).filter(personRow).length;
  if (listed >= 3 && people >= 2 && people / listed >= 0.5) return { kind: "unclear", label: LABELS.unclear, basis: "most of its listed grants went to people, not organizations" };
  if (GROUP_ONLY.test(`${a.restrictions ?? ""} ${a.materials ?? ""}`)) return { kind: "unclear", label: LABELS.unclear, basis: "its return limits who may receive grants (graduates, residents, members or the like); check it fits" };
  if (r.preselected_only) return { kind: "invitation", label: LABELS.invitation, basis: "its return says it gives only to preselected organizations" };
  if (NO_UNSOLICITED.test(a.restrictions ?? "")) return { kind: "invitation", label: LABELS.invitation, basis: "its return says it takes no unsolicited requests" };
  if (r._cycle?.s === "closed") return { kind: "closed", label: LABELS.closed, basis: "its website says it isn't taking requests right now" };
  const year = Number(r.tax_year);
  const recent = Number.isInteger(year) && today.getFullYear() - year <= DOOR_MAX_AGE;
  const h = r.hist;
  if (recent && h && typeof h.new === "number") {
    if (h.new >= NEW_MIN_SHARE) return { kind: "new-names", label: LABELS["new-names"], basis: `${pct(h.new)} of the groups it funded in ${year} were new to it` };
    if (h.steady && h.new <= REPEAT_MAX_NEW) return { kind: "same-groups", label: LABELS["same-groups"], basis: `grants in each of the last four years, and only ${pct(h.new)} of the groups it funded in ${year} were new to it` };
  }
  const n = r.grant_count ?? 0;
  const home = n ? (r.recipient_states?.[r.state] ?? 0) / n : 0;
  if (sized(r.grants_total) && r.grants_total <= SMALL_TOTAL && home >= LOCAL_SHARE) {
    return { kind: "small-local", label: LABELS["small-local"], basis: `it gave about ${money(r.grants_total)} on its ${r.tax_year} return, ${pct(home)} of its grants to groups in ${stateName(r.state)}` };
  }
  return { kind: "unclear", label: LABELS.unclear, basis: "its giving history doesn't show a clear pattern" };
}
