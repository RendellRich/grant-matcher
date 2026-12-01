// Recurring federal programs (src/recurring.ts): the federal scorer ranks them, a program with a call open on Grants.gov
// says so and links it, one without says it is between rounds, nothing but the agency's website is kept as a contact,
// and they never count toward the strong matches above the tabs.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { BASIS, host, recurringEntry, scoreRecurring, NO_CALL, type RecurringRec } from "../src/recurring";
import { profileNarrow } from "../src/entries";
import { rankAll } from "../src/rank";
import { preview } from "../src/server/preview";
import { BLANK } from "../src/profile";
import { toProfile } from "../src/rank";
import { decodeF16 } from "../src/vectors";

const form = { ...BLANK, mission: "We teach children to read after school with volunteer tutors", keywords: "reading, literacy, tutoring", state: "FL" };
const now = new Date(2026, 11, 1);
const p = toProfile(form, now);

const rec = (over: Partial<RecurringRec>): RecurringRec => ({
  id: "84.000", number: "84.000", title: "Adult Education and Literacy Tutoring", agency_code: "", agency: "Department of Education", status: "posted",
  close_date: null, award_ceiling: 500_000, award_floor: 50_000, cost_sharing: false, applicant_types: ["12", "13"], categories: [], category_labels: [],
  description: "To fund literacy and reading tutoring for children and adults through nonprofit organizations.",
  objectives: "To fund literacy and reading tutoring for children and adults through nonprofit organizations.",
  eligibility_text: "Nonprofit organizations may apply.", assistance: "Project Grants", agency_site: "https://www.ed.gov/programs",
  url: "https://sam.gov/fal/abc123/view", ...over,
});

const entry = (r: RecurringRec) => recurringEntry(scoreRecurring([r], p, null)[0], true, p);

describe("recurring federal programs", () => {
  it("scores with the federal scorer and keeps categories from filtering them", () => {
    const [s] = scoreRecurring([rec({})], { ...p, categories: ["HL"] }, null);
    expect(s.score).toBeGreaterThan(0);
    expect(s.reasons.join(" ")).toMatch(/Mentions/);
  });

  it("says there is no open call right now, and links the agency page and the SAM.gov listing", () => {
    const e = entry(rec({}));
    expect(e.source).toBe("rec");
    expect(e.key).toBe("rec:84.000");
    expect(e.notice).toBe(NO_CALL);
    expect(e.notice).toBe("Recurring program. No open call right now. Check the agency page for the next round.");
    expect(e.openNow).toBe(false);
    expect(e.links?.map((l) => l.label)).toEqual(["Agency page", "SAM.gov listing"]);
    expect(e.url).toBe("https://sam.gov/fal/abc123/view");
    expect(e.cautions.join(" ")).not.toMatch(/No close date/);
    expect(e.facts.some((f) => f.startsWith("Typical award "))).toBe(true);
  });

  it("says a call is open and links it when Grants.gov has one under the program's number", () => {
    const e = entry(rec({ open_calls: [{ id: "9", number: "ED-2027-1", title: "Literacy Tutoring Grants", status: "posted", close_date: "2027-02-01", url: "https://www.grants.gov/search-results-detail/9" }] }));
    expect(e.openNow).toBe(true);
    expect(e.notice).toMatch(/^Open now on Grants\.gov, closes Feb 01, 2027: Literacy Tutoring Grants\./);
    expect(e.links?.[0]).toMatchObject({ label: "Grants.gov", href: "https://www.grants.gov/search-results-detail/9", linkText: "Apply on Grants.gov" });
    expect(e.sortClose).toBe(new Date(2027, 1, 1).getTime());
    expect(e.ready?.find((c) => c.key === "open")?.state).toBe("ok");
  });

  it("does not call a forecast or a closed call open", () => {
    const forecast = entry(rec({ open_calls: [{ id: "9", number: "x", title: "T", status: "forecasted", close_date: null, url: "https://www.grants.gov/search-results-detail/9" }] }));
    expect(forecast.openNow).toBe(false);
    expect(forecast.notice).toMatch(/forecast is posted/);
    const closed = entry(rec({ open_calls: [{ id: "9", number: "x", title: "T", status: "posted", close_date: "2026-11-01", url: "https://www.grants.gov/search-results-detail/9" }] }));
    expect(closed.openNow).toBe(false);
    expect(closed.notice).toBe(NO_CALL);
  });

  it("keeps no contact beyond the agency website", () => {
    const e = entry(rec({ agency_site: "javascript:alert(1)" }));
    expect(e.links?.map((l) => l.label)).toEqual(["SAM.gov listing"]);
    const text = JSON.stringify({ ...e, rows: e.rows });
    expect(text).not.toMatch(/@|mailto:|\d{3}[-. ]\d{3}[-. ]\d{4}/);
  });

  it("stays out of a profile's strong matches: a visitor's lead source is never the recurring list", () => {
    const records = [rec({ id: "84.001", number: "84.001" }), rec({ id: "84.002", number: "84.002", title: "Reading Tutoring for Children" })];
    const vecs = decodeF16(new ArrayBuffer(0), [], 384);
    const pv = preview(form, { fed: null, rec: { records, vecs }, fdn: null, fl: null, counties: null }, null, now);
    expect(pv.counts.rec).toBeDefined();
    expect(pv.source).toBeNull();
    expect(pv.lists.rec).toBeUndefined();
    const free = preview(form, { fed: null, rec: { records, vecs }, fdn: null, fl: null, counties: null }, null, now, 10, true);
    expect(free.counts.rec!.strong + free.counts.rec!.possible).toBeGreaterThan(0);
  });

  it("is ranked by rankAll only when the data is loaded, and the profile's timing choice keeps just programs with an open call", () => {
    const vecs = decodeF16(new ArrayBuffer(0), [], 384);
    expect(rankAll(form, { fed: null, fdn: null, fl: null, counties: null }, null, now).rec).toBeNull();
    const open = rec({ id: "1", number: "1", open_calls: [{ id: "9", number: "x", title: "T", status: "posted", close_date: "2027-02-01", url: "https://www.grants.gov/search-results-detail/9" }] });
    const shut = rec({ id: "2", number: "2" });
    const all = rankAll(form, { fed: null, rec: { records: [open, shut], vecs }, fdn: null, fl: null, counties: null }, null, now).rec!;
    expect(all).toHaveLength(2);
    const kept = profileNarrow(all, { ...form, timing: "open" }, now).entries!;
    expect(kept.map((e) => e.key)).toEqual(["rec:1"]);
  });

  it("says a general announcement covers the program rather than calling it open", () => {
    const e = entry(rec({ open_calls: [{ id: "9", number: "PA-27-1", title: "NIH Parent R01", status: "posted", close_date: "2028-01-07", general: true, url: "https://www.grants.gov/search-results-detail/9" }] }));
    expect(e.openNow).toBe(false);
    expect(e.side).toBe("General announcement");
    expect(e.notice).toMatch(/No open call of its own right now. A general announcement on Grants\.gov that covers many programs lists it: NIH Parent R01/);
    expect(e.links?.[0].linkText).toBe("General announcement on Grants.gov");
    // its own call wins over a general one
    const own = entry(rec({ open_calls: [
      { id: "8", number: "x", title: "Its own", status: "posted", close_date: "2027-03-01", url: "https://www.grants.gov/search-results-detail/8" },
      { id: "9", number: "y", title: "General", status: "posted", close_date: "2028-01-07", general: true, url: "https://www.grants.gov/search-results-detail/9" }] }));
    expect(own.openNow).toBe(true);
    expect(own.notice).toMatch(/: Its own\./);
  });

  it("cuts a long agency address at a slash, never mid-word", () => {
    expect(host("https://www.example.gov/a/b")).toBe("example.gov/a/b");
    const long = host("https://www.example.gov/programs/community-development/grants/economic-adjustment-assistance-program-overview");
    expect(long.length).toBeLessThanOrEqual(64);
    expect(long.endsWith("/...")).toBe(true);
    expect(long).not.toMatch(/overview|assistance-pr/);
  });

  it("shows the GSA notice beside the Grants.gov notice", () => {
    const app = readFileSync(new URL("../src/app.tsx", import.meta.url), "utf8");
    expect(app).toContain("not endorsed by the U.S. General Services Administration (GSA)");
    expect(app).toContain("This product uses the Grants.gov API but is not endorsed or certified by the U.S. Department of Health and Human Services.");
    expect((app.match(/\{NOTICE_SAM\}/g) ?? []).length).toBe(2); // the header and the footer
  });

  it("states the eligibility basis on a verified program only", () => {
    expect(BASIS).toBe("Recent Grants.gov calls for this program were open to nonprofits.");
    const e = entry(rec({ basis: { calls: 2, latest: "2026-09-01" } }));
    expect(e.fit!.why[0].text).toBe(BASIS);
    expect(entry(rec({})).fit!.why.some((l) => l.text === BASIS)).toBe(false);
  });
});
