// The earliest required step of a grant (M3, X2): a letter of intent, a notice of intent or a pre-application that its listing
// dates. A deadline reminder is anchored on the earliest of these and the deadline, because the deadline itself comes too late
// to act on when a letter is due first. Only a date the listing states in its own words counts (the "Letter of intent deadline:
// Friday, October 16, 2026" line the Arkansas and Minnesota readers write): a step with no date gives no reminder, and so does
// a registration, SAM.gov included, which is a lead time and not a date. An estimate is never a step.
import type { DetailRow } from "./entries";

const MONTH = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const DATE = "(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day,?\\s+)?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})";
const STEPS: [string, string][] = [
  ["Letter of intent", "letter of intent"], ["Letter of inquiry", "letter of inquiry"], ["Intent to apply", "(?:notice of )?intent to apply|notice of intent"],
  ["Pre-application", "pre-?application(?: conference| webinar| meeting)?"],
];
const WORDS = "(?:deadline|due|date|by|on)?";

export interface Step { label: string; date: string }

/** The dated steps a text names, each once, earliest first. "yyyy-mm-dd". */
export function stepsIn(text: string): Step[] {
  const out = new Map<string, Step>();
  for (const [label, pattern] of STEPS) {
    // The step's name, a few plain words (deadline, due), a colon or "is/are", then the date.
    const re = new RegExp(`\\b(?:${pattern})\\b[^.;:\\d]{0,24}?${WORDS}\\s*(?:is|are|:)?\\s*${DATE}`, "gi");
    for (const m of text.matchAll(re)) {
      const month = MONTH.indexOf(m[1].toLowerCase()) + 1, day = Number(m[2]), year = Number(m[3]);
      if (month < 1 || day < 1 || day > 31) continue;
      const date = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      if (!out.has(`${label}|${date}`)) out.set(`${label}|${date}`, { label, date });
    }
  }
  return [...out.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** The steps a shortlisted grant's own saved text dates (its "How to apply" row). */
export function stepsOf(x: { rows?: DetailRow[] }): Step[] {
  return stepsIn((x.rows ?? []).filter((r) => /how to apply|application/i.test(r.label)).map((r) => r.text ?? "").join(" "));
}
