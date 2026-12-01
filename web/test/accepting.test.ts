// "Foundations accepting applications" (src/accepting.ts): reading a filing's deadline text, who is listed, the scrub that keeps
// a person's name, email, phone and street off the card, and that each foundation is on one list only.
import { describe, expect, it } from "vitest";
import { accepting, acceptingFor, givesMethod, namesSomeone, parseDeadline, withoutCareOf } from "../src/accepting";
import { prospectFor } from "../src/prospects";
import { rankFoundationLists } from "../src/rank";
import { scoreFoundations, type FoundationRec, type Profile } from "../src/score";

const today = new Date(2026, 11, 1); // December 1, 2026
const iso = (text: string, now = today) => {
  const d = parseDeadline(text, now);
  return d.kind === "date" ? d.iso : d.kind;
};

describe("reading a deadline", () => {
  it("takes a plain month and day as the next one coming", () => {
    expect(iso("March 1")).toBe("2027-03-01");
    expect(iso("MARCH 1ST")).toBe("2027-03-01");
    expect(iso("November 25")).toBe("2027-11-25");
    expect(iso("JUNE 15 OF EACH YEAR")).toBe("2027-06-15");
    expect(iso("SEPTEMBER 30TH OF EACH YEAR")).toBe("2027-09-30");
    expect(iso("APPLICATIONS ARE DUE ON OR BEFORE MARCH 31 EACH YEAR.")).toBe("2027-03-31");
    expect(iso("Oct. 1")).toBe("2027-10-01");
    expect(iso("Sept 15")).toBe("2027-09-15");
    expect(iso("15 March")).toBe("2027-03-15");
    expect(iso("1st of April")).toBe("2027-04-01");
    expect(iso("APPLICATION DEADLINE IS 4:00 P.M. ON SEPTEMBER 1ST OF EACH YEAR.")).toBe("2027-09-01");
  });
  it("counts today, and rolls a date that has passed to next year", () => {
    expect(iso("December 1")).toBe("2026-12-01");
    expect(iso("November 30")).toBe("2027-11-30");
    expect(iso("12/31")).toBe("2026-12-31");
    expect(iso("2/15")).toBe("2027-02-15");
  });
  it("takes the next of several dates", () => {
    const d = parseDeadline("January 15 and July 15", today);
    expect(d).toMatchObject({ kind: "date", iso: "2027-01-15", several: true });
    expect(iso("APRIL 1 OCTOBER 1")).toBe("2027-04-01");
    expect(iso("JANUARY 1 & AUGUST 1")).toBe("2027-01-01");
    expect(iso("MAY 1, OCTOBER 1", new Date(2027, 4, 2))).toBe("2027-10-01");
  });
  it("keeps a year that was written, and never rolls a past year forward", () => {
    expect(iso("May 1, 2027")).toBe("2027-05-01");
    expect(iso("May 1, 2024")).toBe("text");
    expect(iso("April 30 2025")).toBe("text");
  });
  it("makes up no date for one that doesn't exist", () => {
    expect(iso("February 30")).toBe("text");
    expect(iso("13/45")).toBe("text");
    expect(iso("February 29")).toBe("2028-02-29");
  });
  it("keeps the text, with no date, when the wording is about more than a date", () => {
    for (const t of ["Quarterly", "quarterly, by the 15th", "QUARTERLY FOR MONTESSORI SCHOOL GRANTS BY 9/25, 12/25, 3/25, 6/25.",
      "DECISION BY APRIL 1", "TRUSTEES MEET TO DETERMINE GRANTS IN APRIL AND DECEMBER", "OCTOBER 1 FOR FUNDING TO COMMENCE THE FOLLOWING JULY",
      "90 DAYS PRIOR TO REQUESTED DATE", "FISCAL YEAR ENDING 9/30", "JUNE 15 ARTS AND CULTURE, DECEMBER 1 SOCIAL HEALTH SERVICE, SEPT 15 CIVIC EDUCATION",
      "MID-MAY", "APPLICATIONS ARE REVIEWED IN MARCH, JULY AND NOVEMBER", "AWARDS ARE REVIEWED IN 4-MONTH CYCLES, FROM OCTOBER-JANUARY"]) {
      expect(parseDeadline(t, today), t).toMatchObject({ kind: "text" });
    }
  });
  it("reads rolling and no-deadline wording as rolling", () => {
    for (const t of ["Rolling", "rolling deadlines", "ONGOING", "Applications are accepted at any time.", "THERE ARE NO SUBMISSION DEADLINES.", "no deadline",
      "No specific deadlines", "year round", "MAY BE SUBMITTED AT ANY TIME"]) {
      expect(parseDeadline(t, today), t).toMatchObject({ kind: "rolling" });
    }
  });
  it("does not call a cycle with dates rolling", () => {
    expect(iso("ANYTIME DURING THE YEAR WITH QUARTERLY DEADLINES OF JAN 1, APRIL 1, JULY 1, AND OCT 1.")).toBe("text");
  });
  it("says nothing was given for none, n/a and blank", () => {
    for (const t of ["", "NONE", "N/A", "na", "Not applicable", "see attached", "VARIOUS", undefined]) expect(parseDeadline(t, today).kind, String(t)).toBe("none");
  });
});

describe("what to send", () => {
  it("counts a letter, an application, a proposal or a website", () => {
    for (const t of ["LETTER", "Written request", "In writing", "Applications should be submitted in writing", "WWW.JPMORGAN.COM/ONLINEGRANTS", "A short letter of inquiry", "Application form"]) {
      expect(givesMethod(t), t).toBe(true);
    }
  });
  it("counts none, n/a, no form, see attached and available on request as nothing", () => {
    for (const t of ["", "NONE", "N/A", "NO SPECIFIC FORM", "No formal application", "SEE ATTACHED", "NONE SPECIFIED", "AVAILABLE UPON REQUEST", "Contact above", "no prescribed form"]) {
      expect(givesMethod(t), t).toBe(false);
    }
  });
});

const grant = (city: string, state: string, purpose = "general support") => ({ to: "X", city, state, purpose, amount: 5000 });
const rec = (extra: Partial<FoundationRec> = {}): FoundationRec => ({
  ein: "111111111", name: "TEST FOUNDATION", city: "COLUMBUS", state: "OH", tax_year: "2025", kind: "Private foundation",
  website: "", preselected_only: false, apply: null, grant_count: 20, grant_median: 5000, grants_total: 100_000,
  grant_min: 500, grant_max: 40_000, recipient_states: { OH: 16, KY: 4 }, top_purposes: ["literacy programs", "general support"],
  sample_grants: [grant("COLUMBUS", "OH", "literacy"), grant("DAYTON", "OH")], url: "https://projects.propublica.org/nonprofits/organizations/111111111",
  ...extra,
} as FoundationRec);
const withApply = (a: Record<string, string>, extra: Partial<FoundationRec> = {}) =>
  rec({ apply: { contact: "", phone: "", email: "", address: "", materials: "", deadlines: "", restrictions: "", ...a }, ...extra });

describe("who is listed", () => {
  it("lists a foundation whose filing says what to send, or gives a deadline", () => {
    expect(acceptingFor(withApply({ materials: "Letter of inquiry" }), today)).toMatchObject({ via: "method", taxYear: "2025", deadline: { kind: "none" } });
    expect(acceptingFor(withApply({ materials: "NONE", deadlines: "March 1" }), today)).toMatchObject({ via: "deadline", deadline: { kind: "date", iso: "2027-03-01" } });
    expect(acceptingFor(withApply({ materials: "Written request", deadlines: "April 15" }), today)).toMatchObject({ via: "both" });
    expect(acceptingFor(withApply({ materials: "NONE", deadlines: "Applications are accepted at any time" }), today)).toMatchObject({ via: "deadline", deadline: { kind: "rolling" } });
  });
  it("leaves out one that gives neither", () => {
    expect(acceptingFor(rec(), today)).toBeNull();
    expect(acceptingFor(withApply({ materials: "NONE", deadlines: "NONE", restrictions: "NONE" }), today)).toBeNull();
    expect(acceptingFor(withApply({ materials: "SEE ATTACHED", deadlines: "SEE ATTACHED" }), today)).toBeNull();
    expect(acceptingFor(withApply({ materials: "No specific form", deadlines: "Quarterly" }), today)).toBeNull();
  });
  it("leaves out one that gives only to preselected groups, or takes no unsolicited requests", () => {
    expect(acceptingFor(withApply({ materials: "Letter" }, { preselected_only: true }), today)).toBeNull();
    expect(acceptingFor(withApply({ materials: "Letter", restrictions: "Contributions only to preselected organizations" }), today)).toBeNull();
    expect(acceptingFor(withApply({ materials: "Letter", restrictions: "The foundation does not accept unsolicited requests" }), today)).toBeNull();
    expect(acceptingFor(withApply({ materials: "Letter", restrictions: "No unsolicited applications are accepted" }), today)).toBeNull();
    expect(acceptingFor(withApply({ materials: "Letter", restrictions: "By invitation only" }), today)).toBeNull();
    expect(acceptingFor(withApply({ materials: "Letter", deadlines: "NO APPLICATIONS ARE BEING ACCEPTED" }), today)).toBeNull();
    expect(acceptingFor(withApply({ materials: "Letter", restrictions: "We do not accept applications; funds are fully committed" }), today)).toBeNull();
    expect(acceptingFor(withApply({ materials: "Letter", restrictions: "Grants are selected by the board of trustees" }), today)).toBeNull();
  });
  it("keeps one whose wording only looks like a no", () => {
    expect(acceptingFor(withApply({ materials: "Letter", restrictions: "No grants to individuals" }), today)).not.toBeNull();
    expect(acceptingFor(withApply({ materials: "Letter", deadlines: "NO DEADLINE" }), today)).not.toBeNull();
    expect(acceptingFor(withApply({ materials: "No application form; send a letter" }), today)).not.toBeNull();
  });
  it("leaves out scholarship funds and funds for people, by the same rules as the prospects list", () => {
    expect(acceptingFor(withApply({ materials: "Scholarship application", deadlines: "April 1" }), today)).toBeNull();
    expect(acceptingFor(withApply({ materials: "Letter" }, { name: "Smith Scholarship Fund" }), today)).toBeNull();
    expect(acceptingFor(withApply({ materials: "Letter", restrictions: "Graduates of Lyon Central High School" }), today)).toBeNull();
    expect(acceptingFor(withApply({ materials: "Letter" }, { name: "Streeter Schol FD" }), today)).toBeNull();
    expect(acceptingFor(withApply({ materials: "Letter" }, { top_purposes: ["scholarship", "scholarships", "tuition aid"] }), today)).toBeNull();
    expect(acceptingFor(withApply({ materials: "Name, address, date of birth, type of assistance" }), today)).toBeNull();
  });
  it("leaves out wound-down, closed, employee-only and known-groups-only funds, and funds for people, as filed", () => {
    for (const r of ["NO LONGER TAKING CHARITABLE REQUESTS. FOUNDATION IN TERMINATION", "NOT AT THIS TIME", "Unsolicited grant requests will not be responded to",
      "NO OUTSIDE GRANT REQUESTS WILL BE SOLICITED, ONLY EMPLOYEES MAY SUBMIT", "Grants to organizations already favorably known to the trustees",
      "Scholars of the University", "Applicants must attend a college", "Patients in need"]) {
      expect(acceptingFor(withApply({ materials: "Letter", restrictions: r }), today), r).toBeNull();
    }
    expect(acceptingFor(withApply({ materials: "Trustees may request documentation at their discretion" }), today)).toBeNull();
    expect(parseDeadline("NO", today).kind).toBe("none");
  });
  it("handles the audit's cases", () => {
    // "officers" in a list of officers is not a picked-grantee signal; "invited to submit a proposal" and "not accepted by mail" accept
    expect(acceptingFor(withApply({ materials: "Letter with financials, list of officers and directors" }), today)).not.toBeNull();
    expect(acceptingFor(withApply({ materials: "Organizations are invited to submit a full proposal after a letter of inquiry" }), today)).not.toBeNull();
    expect(acceptingFor(withApply({ materials: "Applications are not accepted by mail, only online at www.example.org" }), today)).not.toBeNull();
    // one field's "only" never joins another field's "specified"
    expect(acceptingFor(withApply({ materials: "Letter of request", deadlines: "No specified date", restrictions: "Only for charitable purposes" }), today)).not.toBeNull();
    // closed, dissolved, company staff, needy individuals, churches only, pre-selected
    for (const r of ["Foundation dissolved", "Grants to needy families", "For persons in financial need", "Worthy and needy persons", "Churches only",
      "Only to Baptist churches", "75% to pre-selected organizations", "Employees of the company affected by a disaster"]) {
      expect(acceptingFor(withApply({ materials: "Letter", restrictions: r }), today), r).toBeNull();
    }
    expect(acceptingFor(withApply({ materials: "Letter" }, { name: "Acme Employees Relief Fund" }), today)).toBeNull();
    expect(acceptingFor(withApply({ materials: "Letter", deadlines: "N/A - foundation dissolved" }), today)).toBeNull();
  });
  it("keeps lower-case names off a card too, and says the wording was held back", () => {
    expect(namesSomeone("direct any inquiries to jordan example at or")).toBe(true);
    expect(namesSomeone("longtime bank president leo w. seal, jr.")).toBe(true);
    expect(namesSomeone("send a letter of inquiry to the foundation")).toBe(false);
    const e = rankFoundationLists([withApply({ materials: "direct any inquiries to jordan example at", deadlines: "March 1", restrictions: "" })], profile, "OH", [], null).acc[0];
    const send = e.rows!.find((r) => r.label === "What to send")!;
    expect(send.text).toMatch(/not shown here/);
    expect(JSON.stringify(e.rows)).not.toMatch(/jordan|example/i);
  });
  it("takes a c/o or attn person off the title and a PO box off the facts", () => {
    expect(withoutCareOf("The Example Foundation c/o Ms Jordan Sample")).toBe("The Example Foundation");
    expect(withoutCareOf("Sample Fund - c/o Jordan Sample")).toBe("Sample Fund");
    expect(withoutCareOf("Sample Trust Attn: Jordan Sample")).toBe("Sample Trust");
    expect(withoutCareOf("c/o Tr UA Sample Bank", "526020249")).toBe("Foundation, EIN 52-6020249");
    expect(withoutCareOf("Sample Family Foundation CO Jordan J Sample")).toBe("Sample Family Foundation");
    expect(withoutCareOf("Another Sample Foundation CO")).toBe("Another Sample Foundation");
    expect(withoutCareOf("Sample Foundation Inc co Financial Advisory Group")).toBe("Sample Foundation Inc");
    expect(withoutCareOf("Cone Automatic Machine Co Charitable")).toBe("Cone Automatic Machine Co Charitable");
    expect(withoutCareOf("Heyrman Construction Co Inc Foundation")).toBe("Heyrman Construction Co Inc Foundation");
    expect(withoutCareOf("Sample Trust 1015010096")).toBe("Sample Trust");
    expect(withoutCareOf("The Sample Foundation Jordan Q Sample Trustee")).toBe("The Sample Foundation");
    expect(withoutCareOf("Jordan Sample Trust TTEE")).toBe("Jordan Sample Trust");
    expect(withoutCareOf("Plain Family Foundation")).toBe("Plain Family Foundation"); // a name after a person stays as its public name
    const e = rankFoundationLists([withApply({ materials: "Letter" }, { _name: "The Example Foundation c/o Ms Jordan Sample", _city: "PO Box Chica", city: "PO BOX CHICA" } as Partial<FoundationRec>)], profile, "OH", [], null).acc[0];
    expect(e.title).toBe("The Example Foundation");
    expect(JSON.stringify([e.title, e.facts, e.side, e.notice, e.links, e.rows])).not.toMatch(/Sample|c\/o|PO Box/i);
    expect(e.facts.some((f) => /Chica/.test(f))).toBe(false);
  });
  it("leaves out funds for employees, retirees, dependents, older people, persons in need and predetermined charities, as filed", () => {
    for (const r of ["Provided to employees and retirees of the company who are in need", "The grants are limited to the full time regular employees in good standing",
      "Awards made to company employee dependents", "Persons submitting applications should be employed by or be the dependents of persons employed in the trade",
      "Grants are awarded to persons showing financial need", "recipients must be 55 years of age or older",
      "A committee has discretion to issue funds to predetermined charities", "Active team members can access relief payment applications"]) {
      expect(acceptingFor(withApply({ materials: "Letter", restrictions: r }), today), r).toBeNull();
    }
    expect(acceptingFor(withApply({ materials: "Employees will complete an application in full", restrictions: "" }), today)).toBeNull();
  });
  it("reads a date range as text, not as its start", () => {
    expect(parseDeadline("January 1 to june 15", today).kind).toBe("text");
    expect(parseDeadline("Between March 1 and April 1", today).kind).toBe("text");
    expect(parseDeadline("March 1 - April 1", today).kind).toBe("text");
    expect(parseDeadline("Through June 30", today)).toMatchObject({ kind: "text" });
  });
  it("lists private foundations only", () => {
    expect(acceptingFor(withApply({ materials: "Letter" }, { kind: "Community foundation" }), today)).toBeNull();
    expect(acceptingFor(withApply({ materials: "Letter" }, { kind: "Public foundation" }), today)).toBeNull();
  });
  it("reads a newer tax year, whether the file holds it as text or a number", () => {
    const rec = withApply({ materials: "Letter of inquiry" });
    expect(acceptingFor({ ...rec, tax_year: "2026" }, today)?.taxYear).toBe("2026");
    expect(acceptingFor({ ...rec, tax_year: 2026 as unknown as string }, today)?.taxYear).toBe("2026");
    expect(accepting("2026")).toContain("tax year 2026.");
  });
  it("carries the filing's tax year in the notice, word for word", () => {
    expect(accepting("2025")).toBe("From the foundation's IRS filing for tax year 2025. Confirm on their website before applying.");
  });
});

const profile: Profile = {
  mission: "Free reading tutoring", keywords: ["literacy", "tutoring"], has501c3: "Yes", budgetBand: "$50k to $250k", canCostShare: true, categories: [],
  includeForecasted: true, minDaysLeft: 0, today, state: "OH",
};
const PERSON = {
  contact: "KATHERINE ALFORD", phone: "8592311085", email: "katherine.alford@gmail.com", address: "12 OAK STREET TOLEDO OH 43601",
  materials: "WRITTEN REQUEST. SEND TO KATHERINE ALFORD AT 12 OAK STREET, TOLEDO OH 43601 OR katherine.alford@gmail.com OR CALL 859-231-1085",
  deadlines: "MARCH 1 OF EACH YEAR", restrictions: "NO GRANTS TO INDIVIDUALS",
};

describe("no personal details on a card", () => {
  const listed = (r: FoundationRec) => rankFoundationLists([r], profile, "OH", [], null).acc[0];

  it("shows no name, personal email, phone or street, only the website and the foundation's city and state", () => {
    const e = listed(withApply(PERSON, { _site: "www.toledoreading.org", _name: "Toledo Reading Foundation", _city: "Toledo" } as Partial<FoundationRec>));
    expect(e).toBeTruthy();
    const everything = JSON.stringify({ ...e, rows: e.rows, grants: e.grants });
    for (const secret of ["KATHERINE", "Katherine", "ALFORD", "Alford", "8592311085", "859-231-1085", "231-1085", "gmail", "12 OAK", "OAK STREET", "Oak Street", "43601"]) {
      expect(everything, secret).not.toContain(secret);
    }
    expect(e.rows!.map((r) => r.label)).not.toEqual(expect.arrayContaining(["Phone"]));
    expect(e.rows!.map((r) => r.label)).not.toContain("Email");
    expect(e.rows!.map((r) => r.label)).not.toContain("Address");
    expect(e.links).toEqual([
      { label: "Website", href: "https://www.toledoreading.org", linkText: "www.toledoreading.org" },
      { label: "IRS filing", href: "https://projects.propublica.org/nonprofits/organizations/111111111", linkText: "Its filings on ProPublica" },
    ]);
    expect(e.facts.join(" | ")).toContain("Toledo, OH");
  });
  it("shows no office mailbox, PO box or business phone either, which the other foundation cards may", () => {
    const e = listed(withApply({ contact: "The Foundation Office", phone: "6145550100", email: "grants@alfordfoundation.org", address: "PO BOX 548 TOLEDO OH 43601", materials: "Letter of inquiry", deadlines: "June 1" }));
    const rows = e.rows!;
    expect(rows.map((r) => r.label)).not.toEqual(expect.arrayContaining(["Phone", "Email", "Address"]));
    expect(JSON.stringify(rows)).not.toMatch(/grants@|PO BOX|614|555/);
  });
  it("drops free text that names someone, in mixed case too, and lists a foundation only on what the card shows", () => {
    const named = (m: string, extra: Partial<FoundationRec> = {}) => withApply({ materials: m, deadlines: "", restrictions: "" }, { _site: "www.example.org", ...extra });
    for (const m of ["Submit all applications to Jordan Example.", "Applications are submitted by email or written request to Taylor Sample.", "Send a letter to J Example"]) {
      expect(namesSomeone(m), m).toBe(true);
      const e = listed(named(m));
      expect(JSON.stringify(e?.rows ?? []), m).not.toMatch(/Example|Sample/); // listed through its website, its text left off
    }
    expect(listed(withApply({ materials: "Submit all applications to Jordan Example.", deadlines: "", restrictions: "" }))).toBeUndefined(); // nothing left to show, no website
    expect(namesSomeone("Letter of request with supporting documentation.")).toBe(false);
    expect(namesSomeone("Send to P.O. Box 12")).toBe(true);
    expect(namesSomeone("Apply by email. See www.example.org for the Internal Revenue Service letter")).toBe(false);
  });
  it("shows a date only when the deadline was plain, and says it was worked out from the filing", () => {
    const e = listed(withApply({ materials: "Letter", deadlines: "MARCH 1 OF EACH YEAR" }));
    expect(e.deadlineKind).toBe("date");
    expect(e.side).toBe("Next Mar 01, 2027");
    expect(e.filingClose).toBe(new Date(2027, 2, 1).getTime());
    expect(e.sortClose ?? null).toBeNull(); // the shortlist, reminders and ETO never count down to a date only read from a filing
    expect(e.rows!.find((r) => r.label === "Next deadline")!.text).toMatch(/Confirm the date with the foundation/);
    expect(e.notice).toBe("From the foundation's IRS filing for tax year 2025. Confirm on their website before applying.");
    const t = listed(withApply({ materials: "Letter", deadlines: "QUARTERLY" }));
    expect(t.deadlineKind).toBe("text");
    expect(t.filingClose).toBeNull();
    expect(t.rows!.find((r) => r.label === "Deadline as filed")!.text).toMatch(/no date could be read/);
    expect(t.side).not.toMatch(/Next/);
    const r = listed(withApply({ materials: "Letter", deadlines: "Rolling" }));
    expect(r.deadlineKind).toBe("rolling");
    expect(r.side).toBe("No set deadline");
    expect(r.filingClose).toBeNull();
  });
});

describe("one card per foundation", () => {
  const recs = [
    withApply({ materials: "Letter", deadlines: "April 1" }, { ein: "100000001" }),
    withApply({ materials: "NONE" }, { ein: "100000002" }),
    withApply({ materials: "Letter", restrictions: "no unsolicited requests" }, { ein: "100000003" }),
    rec({ ein: "100000004" }),
  ];
  it("puts a foundation on the accepting list or the foundations list, never both", () => {
    const { fdn, acc } = rankFoundationLists(recs, profile, "OH", [], null);
    expect(acc.map((e) => e.key)).toEqual(["fdn:100000001"]);
    expect(fdn.map((e) => e.key).sort()).toEqual(["fdn:100000002", "fdn:100000003", "fdn:100000004"]);
    expect(new Set([...fdn, ...acc].map((e) => e.key)).size).toBe(recs.length);
  });
  it("scores a foundation the same wherever it is shown", () => {
    const { fdn, acc } = rankFoundationLists(recs, profile, "OH", [], null);
    const byHand = new Map(scoreFoundations(recs, profile, "OH", [], null).map((x) => [`fdn:${x.rec.ein}`, x]));
    expect(fdn.length + acc.length).toBe(byHand.size);
    for (const e of [...fdn, ...acc]) expect([e.score, e.tier]).toEqual([byHand.get(e.key)!.score, byHand.get(e.key)!.tier]);
  });
  it("takes an accepting foundation off the funders-to-approach list, which links to the group instead", () => {
    const p = { keywords: ["literacy"], budgetBand: "$50k to $250k", has501c3: "Yes" as const, fiscalSponsor: false, today, state: "OH" };
    expect(prospectFor(withApply({ materials: "Letter", deadlines: "April 1" }), p, "OH", [], "")).toBeNull();
    expect(prospectFor(withApply({ materials: "Contact the foundation office" }), p, "OH", [], "")).not.toBeNull();
  });
});
