// Which listings stay free, decided one entry at a time. SourceKey can't do it: a regional community foundation's
// cycle sits in the same file as the county and statewide programs. The kind is set at export (grantmatch/local.py)
// and on posted calls (posting.ts). Nothing here changes a score.
import type { Meter } from "./access";
import type { Entry } from "./entries";
import { fold } from "./funders";
import { FREE_LOCK, FREE_LOCK_CHECKS, METER_LOCK, METER_LOCK_CHECKS, meterLeft, resetDay } from "./plancopy";
import { splitList } from "./profile";
import { NO_ROUND } from "./ready";

export type EntryKind = "posted" | "cf_cycle" | "local" | "cdbg";

/** "everyone": in full, signed in or not. "account": in full to a free account. "facts": a free account gets the
 *  facts and the funder's apply link. "": the plan's usual limits. */
export type Lane = "everyone" | "account" | "facts" | "";

/** The counties the typed cities and county names fall in. */
export function myCounties(cities: string, counties: Record<string, string[]> | null): Set<string> {
  const want = new Set(splitList(cities).map((c) => fold(c.replace(/\s+(county|parish)$/i, ""))).filter(Boolean));
  const out = new Set<string>();
  for (const [county, towns] of Object.entries(counties ?? {})) {
    if ([county, ...towns].some((t) => want.has(fold(t)))) out.add(county);
  }
  return out;
}

export function laneOf(e: Pick<Entry, "entryKind" | "counties" | "nc" | "barType">, mine: Set<string>): Lane {
  if (e.entryKind === "posted") return "everyone";
  // A noncommercial-only stub is free when its only bar is a licence. While the export doesn't say which kind of bar
  // (bar_type), every such entry keeps the lane. Any other bar type goes by the entry's own kind below.
  if (e.nc && (e.barType ?? "licence") === "licence") return "account";
  if (e.entryKind === "cdbg") return "facts";
  if (e.entryKind === "cf_cycle") return "account";
  if (e.entryKind !== "local") return "";
  if (!e.counties?.length) return "facts"; // open statewide, or no counties on file
  return e.counties.some((c) => mine.has(c)) ? "account" : "";
}

/** The matches a preview list shows: a free account's own-county long shots are listed but never counted (server/preview.ts). */
export const matchesShown = (shown: Pick<Entry, "tier">[]) => shown.filter((e) => e.tier !== "Long shot").length;

/** Why opening a grant doesn't use one of the month's full grants (the meter). plancopy.ts has the words. */
export type NoCharge = "link" | "passed" | "invite" | "closed" | "round" | "undated" | "noapply";

/** Checked when the card is built and again when it is opened: a link that didn't open, a date that has passed, by
 *  invitation only, not taking requests, no round open, no dates listed, or no way to apply listed. The open-check
 *  labels are ready.ts's own. */
export function noCharge(e: Pick<Entry, "dead" | "sortClose" | "closes" | "ready">, now: Date): NoCharge | null {
  if (e.dead) return "link";
  const today = now.toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  if ((e.closes && e.closes < today) || (e.sortClose != null && e.sortClose < new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime())) return "passed";
  const check = e.ready?.find((c) => c.key === "open");
  const open = check?.label ?? "";
  if (open === "Invitation only" || e.ready?.some((c) => c.key === "invite")) return "invite";
  if (open === "No unsolicited requests" || open === "Not taking requests") return "closed";
  if ((check && NO_ROUND.has(check)) || open === "Between rounds" || open === "Not open yet" || open.startsWith("Opens ")) return "round";
  if (open === "Dates not posted" || open === "Ask when it funds") return "undated";
  return open === "No process listed" ? "noapply" : null;
}

/** The account's user_metadata field holding the meter start day whose notice this person hid. The page writes it and the
 *  search function reads it. */
export const NOTICE_HIDDEN = "meter_notice_hidden";

/** What a preview tab draws of the meter. With no meter in the server's answer (the switch is off) there is no line, and
 *  the lock card and its words are as before. */
export function meterView(meter: Meter | null | undefined, more: number, sample = true) {
  return {
    line: meter ? meterLeft(meter.left, resetDay(meter.resets)) : null,
    after: meter && !meter.left ? ("full" as const) : more > 0 ? ("lock" as const) : null,
    // `sample`: the page is showing the free funder-to-approach sample. Without it, only the checks are promised.
    lockText: meter ? (sample ? METER_LOCK : METER_LOCK_CHECKS) : sample ? FREE_LOCK : FREE_LOCK_CHECKS,
  };
}

/** Whether a card gets the open button. */
export const canOpen = (e: Pick<Entry, "closed">, meter: Meter | null | undefined) =>
  Boolean(meter && e.closed && (meter.left > 0 || e.closed.free));

/** A free account's card before it is opened, with the meter on: the facts, with nothing of why it fits or how to
 *  apply. `covered` keeps only cautions, since it can repeat the reasons this card holds back. */
export function closedCard(e: Entry, now: Date): Entry {
  const free = noCharge(e, now);
  // factsOnly drops the grants themselves; where they went and the grants-per-year chart are past grants too.
  const { grantsWhere: _w, spark: _s, ...facts } = factsOnly(e);
  return { ...facts, status: [], covered: e.covered?.filter((x) => e.cautions.includes(x)), closed: free ? { free } : {} };
}

/** The free facts of an entry: title, funder, area, the source's date, "Check first", the readiness checks, the
 *  cautions, the source line and the funder's own link. Why it fits and how to apply are left out. */
export function factsOnly(e: Entry): Entry {
  const { summary: _s, eligibility: _e, grants: _g, ...rest } = e;
  return {
    ...rest,
    factsOnly: true,
    fits: [], also: [], support: [],
    status: ["Free facts shown. Why it fits and how to apply come with Pro."],
    ...(e.fit ? { fit: { why: [], check: e.fit.check } } : {}),
    rows: (e.rows ?? []).filter((r) => r.label === "Deadlines" || r.label === "Source"),
  };
}
