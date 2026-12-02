// The files the export writes (tests/fixtures/pii-scrubbed.json, kept in step by tests/test_pii.py) through every builder
// that hands data to a reader: the card, CSV, calendar file, report text, weekly email and reminder.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { federalEntry, floridaEntry, foundationEntry } from "../src/entries";
import { entriesCsv, toCsv, toIcs } from "../src/exports";
import { openStubs } from "../src/ncstubs";
import { BLANK } from "../src/profile";
import { digestEmail } from "../src/server/digest";
import { reminderEmail } from "../src/server/reminder-email";
import { grantSummary, summariesFile } from "../src/summary";

const made = JSON.parse(readFileSync(new URL("../../tests/fixtures/pii-scrubbed.json", import.meta.url), "utf8"));
const PERSONAL = /jordan|taylor|morgan|mrs?\. (?:example|sample)|555-?01|@gmail|@example|oak street|p\.?o\.? box|c\/o|attn/i;

describe("exports of scrubbed records", () => {
  it("keeps spreadsheet formulas as text and leaves numbers alone", () => {
    const csv = toCsv(["a"], [["=1+1"], ["+1"], ["-2"], ["@x"], ["\tx"], ["\rx"], [-5], ["plain"]]);
    expect(csv.split("\r\n").slice(1, 5)).toEqual(["'=1+1", "'+1", "'-2", "'@x"]);
    expect(csv).toContain("'\tx");
    expect(csv).toContain("\"'\rx\"");
    expect(csv).toContain("\r\n-5\r\nplain");
  });

  it("puts no personal data on a card, CSV, calendar file, report text, weekly email or reminder", () => {
    const scored = (rec: any) => ({ rec, score: 80, tier: "Strong" as const, reasons: [], cautions: [], matched: [] });
    const entries = [
      foundationEntry(scored({ ...made["foundations-FL"][0], in_state: 3 }), "FL", true),
      floridaEntry(scored(made["programs-FL"][0]), true),
      federalEntry(scored({ ...made.federal[0], number: "N-1", agency: "An agency", url: "https://example.gov/1", status: "posted", close: new Date(2027, 0, 5) }), true),
    ];
    const fed = scored({ ...made.federal[0], number: "N-1", agency: "An agency", url: "https://example.gov/1", status: "posted", close: new Date(2027, 0, 5) });
    const built = [
      JSON.stringify(entries.map((e) => ({ ...e, rows: e.rows }))),
      entriesCsv(entries),
      toIcs([fed]),
      ...entries.map((e) => grantSummary(e)),
      summariesFile(entries),
      JSON.stringify(digestEmail({ ...BLANK, mission: "Reading" }, entries, "https://site/", "https://off/")),
      JSON.stringify(reminderEmail({ account_id: "a", email: "reader@invalid", token: "t", items: entries.map((e) => (
        { key: e.key, title: e.title, url: e.url, source: e.source, stage: "saved", due: "2027-01-05", days: 3 })) }, "https://site/", "https://off/")),
    ];
    for (const [i, text] of built.entries()) expect(text.replace(/ren@solutionsbyrich\.com/g, ""), `builder ${i}`).not.toMatch(PERSONAL);
    expect(entries[0].grants?.[1].to).toBe("Name not shown");
  });

  it("hides a facts-only listing once it has closed", () => {
    const s = { id: "x", title: "t", area: "a", opens: "", closes: "2026-12-01", summary: "", url: "", note: "", credit: "" };
    expect(openStubs([s], "2026-12-01")).toHaveLength(1);
    expect(openStubs([s], "2026-12-02")).toHaveLength(0);
  });
});
