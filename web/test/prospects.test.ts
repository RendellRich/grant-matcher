// "Funders to approach" (src/prospects.ts): every rule for a match, a miss and an unknown, the contact scrub, the ranking.
import { describe, expect, it } from "vitest";
import {
  approach, businessEmail, countyGivingRule, focusRule, freshnessRule, givingFacts, givingLines, hasOpenCall, kindsFunded,
  prospectFor, rankProspects, requestsRule, scholarshipFund, sizeRule, stateGivingRule, withoutContacts, type ProspectRule,
} from "../src/prospects";
import type { FoundationRec } from "../src/score";

const today = new Date(2026, 10, 30);
const text = (r: ProspectRule) => (r ? ("why" in r ? { why: r.why.text } : { check: r.check.text }) : null);
const profile = { keywords: ["literacy", "tutoring"], budgetBand: "$50k to $250k", has501c3: "Yes" as const, fiscalSponsor: false, today, state: "OH" };

const grant = (city: string, state: string, purpose = "general support", amount = 5000) => ({ to: "X", city, state, purpose, amount });
const rec = (extra: Partial<FoundationRec> = {}): FoundationRec => ({
  ein: "111111111", name: "TEST FOUNDATION", city: "COLUMBUS", state: "OH", tax_year: "2025", kind: "Private foundation",
  website: "", preselected_only: false, apply: null, grant_count: 20, grant_median: 5000, grants_total: 100_000,
  grant_min: 500, grant_max: 40_000, recipient_states: { OH: 16, KY: 4 }, top_purposes: ["literacy programs", "general support"],
  sample_grants: [grant("COLUMBUS", "OH", "literacy"), grant("DAYTON", "OH")], url: "https://projects.propublica.org/nonprofits/organizations/111111111",
  ...extra,
} as FoundationRec);

describe("state giving", () => {
  it("matches: most grants went to the state", () => {
    expect(text(stateGivingRule(rec(), "OH"))).toEqual({ why: "16 of its 20 grants on its latest return went to Ohio groups" });
  });
  it("no match: a few grants went there, or none from an in-state base", () => {
    expect(text(stateGivingRule(rec({ recipient_states: { OH: 3, KY: 17 } }), "OH"))).toEqual({ check: "Only 3 of its 20 grants on its latest return went to Ohio groups" });
    expect(text(stateGivingRule(rec({ recipient_states: { KY: 20 } }), "OH"))).toEqual({
      check: "Based in Ohio, but none of its latest grants went to Ohio groups; check where it gives" });
  });
  it("unknown: no grants listed, no state chosen, or no sign it gives there", () => {
    expect(text(stateGivingRule(rec({ grant_count: 0 }), "OH"))).toEqual({ check: "Where it gives isn't listed" });
    expect(stateGivingRule(rec(), undefined)).toBeNull();
    expect(stateGivingRule(rec({ state: "KY", recipient_states: { KY: 20 } }), "OH")).toBeNull();
  });
});

describe("county giving", () => {
  it("matches: a listed grant in your cities, or its base", () => {
    expect(text(countyGivingRule(rec(), "OH", ["columbus"]))).toEqual({ why: "1 of its listed grants went to COLUMBUS, where you work" });
    expect(text(countyGivingRule(rec({ sample_grants: [] }), "OH", ["Columbus"]))).toEqual({ why: "Based in COLUMBUS, one of your cities" });
    expect(text(countyGivingRule(rec({ sample_grants: [], city: "X", hist: { y: [2024, 2025], n: [3, 4], pl: { columbus: 2024 } } }), "OH", ["columbus"])))
      .toEqual({ why: "Has funded groups in your area in past years" });
  });
  it("no match: cities given but none of its grants went there", () => {
    expect(text(countyGivingRule(rec(), "OH", ["toledo"]))).toEqual({ check: "None of its listed grants went to your cities; ask where it funds" });
  });
  it("unknown: no county or cities typed", () => {
    expect(text(countyGivingRule(rec(), "OH", []))).toEqual({ check: "Add your county or cities to see whether it funds your area" });
  });
});

describe("focus", () => {
  it("matches: key words in past grant purposes", () => {
    const f = focusRule(rec(), ["literacy", "tutoring"]);
    expect(text(f.rule)).toEqual({ why: "Past grants mention literacy" });
    expect(f.hits).toEqual(["literacy"]);
  });
  it("no match: key words that no purpose mentions", () => {
    expect(text(focusRule(rec(), ["horses"]).rule)).toEqual({ check: "Its past grants don't mention your key words; check what it funds" });
  });
  it("unknown: no key words", () => {
    expect(text(focusRule(rec(), []).rule)).toEqual({ check: "Add key words about your work to check whether its past grants match" });
  });
});

describe("grant size", () => {
  it("matches: at most half the budget, and says likely", () => {
    expect(text(sizeRule(5_000, "$50k to $250k"))).toEqual({ why: "Typical grant ($5k) is likely a size you can ask for" });
  });
  it("no match: close to the budget or over it", () => {
    expect(text(sizeRule(200_000, "$50k to $250k"))).toEqual({ check: "Typical grant ($200k) is close to your whole budget; check it fits" });
    expect(text(sizeRule(900_000, "$50k to $250k"))).toHaveProperty("check");
  });
  it("unknown: no typical grant", () => {
    expect(text(sizeRule(null, "$50k to $250k"))).toEqual({ check: "Typical grant size isn't listed" });
    expect(text(sizeRule(0, "$50k to $250k"))).toEqual({ check: "Typical grant size isn't listed" });
  });
});

describe("takes requests", () => {
  it("matches: the return says how to apply", () => {
    const r = requestsRule(rec({ apply: { materials: "Send a one page letter" } }));
    expect(text(r.rule)).toEqual({ why: "Its return says how to apply, so it likely reads requests" });
    expect(r.closed).toBe(false);
  });
  it("no match: preselected only, no unsolicited requests, or its website says closed", () => {
    expect(requestsRule(rec({ preselected_only: true })).closed).toBe(true);
    expect(text(requestsRule(rec({ preselected_only: true })).rule)).toEqual({
      check: "Its return says it gives only to preselected organizations; get an introduction before you send a request" });
    expect(text(requestsRule(rec({ apply: { restrictions: "We do not accept unsolicited requests." } })).rule)).toEqual({
      check: "Its return says it doesn't take unsolicited requests; get an introduction first" });
    expect(text(requestsRule(rec({ _cycle: { s: "closed", at: "2026-11-01" } })).rule)).toEqual({ check: "Its website says it isn't taking requests right now" });
  });
  it("unknown: the return says nothing about applying", () => {
    const r = requestsRule(rec());
    expect(text(r.rule)).toEqual({ check: "Its return doesn't say whether it takes requests; check its website" });
    expect(r.closed).toBe(false);
  });
});

describe("freshness", () => {
  it("matches (no line): a recent return", () => expect(freshnessRule("2025", today)).toBeNull());
  it("no match: a return from three or more years back", () => {
    expect(text(freshnessRule("2022", today))).toEqual({ check: "Its latest return is from 2022; its giving may have changed" });
  });
  it("unknown: no tax year", () => { expect(freshnessRule("", today)).toBeNull(); expect(freshnessRule(undefined, today)).toBeNull(); });
});

describe("who is left out", () => {
  const p = (r: FoundationRec, cities: string[] = []) => prospectFor(r, profile, "OH", cities, "");
  it("keeps an ordinary foundation that gives in the state", () => expect(p(rec())).not.toBeNull());
  it("leaves out an open call (it is in the match list)", () => {
    expect(hasOpenCall(rec({ _cycle: { s: "open", at: "2026-11-01" } }))).toBe(true);
    expect(hasOpenCall(rec({ _cycle: { s: "closed", at: "2026-11-01" } }))).toBe(false);
    expect(hasOpenCall(rec())).toBe(false);
    expect(p(rec({ _cycle: { s: "deadline", at: "2026-11-01" } }))).toBeNull();
  });
  it("leaves out a foundation with too few grants to read", () => expect(p(rec({ grant_count: 2 }))).toBeNull());
  it("flags a thin one with a check", () => {
    expect(p(rec({ grant_count: 4 }))!.check).toContain("Based on only 4 grants, so what it funds is hard to read");
  });
  it("leaves out a scholarship fund", () => {
    const s = [grant("A", "OH", "college scholarship"), grant("B", "OH", "scholarship"), grant("C", "OH", "tuition aid"), grant("D", "OH")];
    expect(scholarshipFund(rec({ sample_grants: s }))).toBe(true);
    expect(scholarshipFund(rec())).toBe(false);
    expect(p(rec({ sample_grants: s }))).toBeNull();
  });
  it("leaves out a community foundation for another state", () => {
    expect(p(rec({ kind: "Community foundation", state: "KY" }))).toBeNull();
    expect(p(rec({ kind: "Community foundation" }))).not.toBeNull();
  });
  it("leaves out a company program limited to places that aren't yours, and keeps one that is", () => {
    const corp = { company: "Acme", places: ["dayton"], area: "Montgomery County" };
    expect(p(rec({ _corp: corp }), ["columbus"])).toBeNull();
    expect(p(rec({ _corp: corp }), ["dayton"])).not.toBeNull();
  });
  it("leaves out a foundation with no sign it gives in the state", () => {
    expect(p(rec({ state: "KY", recipient_states: { KY: 20 } }))).toBeNull();
    expect(p(rec({ state: "KY", recipient_states: { KY: 18, OH: 2 } }))).toBeNull(); // two stray grants
    expect(p(rec({ state: "KY", recipient_states: { KY: 17, OH: 3 } }))).not.toBeNull(); // three grants
    expect(p(rec({ grant_count: 5, state: "KY", recipient_states: { KY: 4, OH: 1 } }))).not.toBeNull(); // a fifth of its grants
    expect(p(rec({ state: "OH", recipient_states: { KY: 20 } }))).toBeNull(); // based here, gives elsewhere
  });
});

describe("label, score and ranking", () => {
  const sitesOf = () => "";
  it("is a likely prospect when it gives where you work and its grants match your key words", () => {
    expect(prospectFor(rec(), profile, "OH", ["columbus"], "")!.label).toBe("Likely prospect");
  });
  it("is a possible prospect when the focus is unknown or the foundation is closed to requests", () => {
    expect(prospectFor(rec(), { ...profile, keywords: [] }, "OH", ["columbus"], "")!.label).toBe("Possible prospect");
    expect(prospectFor(rec({ preselected_only: true }), profile, "OH", ["columbus"], "")!.label).toBe("Possible prospect");
  });
  it("ranks a place and focus fit above one that is closed to requests, and keeps the closed one with its flag", () => {
    const open = rec({ ein: "1", name: "A OPEN" });
    const shut = rec({ ein: "2", name: "B SHUT", preselected_only: true });
    const far = rec({ ein: "3", name: "C FAR", recipient_states: { OH: 4, KY: 16 }, top_purposes: ["horses"], sample_grants: [] });
    const out = rankProspects([far, shut, open], profile, "OH", ["columbus"], sitesOf);
    expect(out[0].rec.ein).toBe("1");
    expect(out[out.length - 1].rec.ein).toBe("2");
    expect(out[out.length - 1].check.some((c) => c.includes("preselected"))).toBe(true);
    expect(out.map((x) => x.score)).toEqual([...out.map((x) => x.score)].sort((a, b) => b - a));
  });
  it("can be limited to some kinds of foundation", () => {
    const out = rankProspects([rec(), rec({ ein: "9", kind: "Community foundation" })], profile, "OH", [], sitesOf, ["Community foundation"]);
    expect(out.map((x) => x.rec.ein)).toEqual(["9"]);
  });
  it("never says a size or a request is certain", () => {
    const x = prospectFor(rec({ apply: { materials: "Contact the foundation office" } }), profile, "OH", ["columbus"], "")!;
    expect(x.why.join(" ")).toMatch(/likely/);
    expect([...x.why, ...x.check].join(" ")).not.toMatch(/—|guarantee|will fund|best/i);
  });
});

describe("giving history", () => {
  it("gives the count, typical, range, places, cities, kinds and tax year", () => {
    const f = givingFacts(rec());
    expect(f).toMatchObject({ grants: 20, typical: 5000, smallest: 500, largest: 40_000, taxYear: "2025", places: "Ohio (16), Kentucky (4)", kinds: ["literacy programs", "general support"], spread: 2 });
    expect(f.cities).toEqual(["Columbus", "Dayton"]);
    expect(givingLines(f)).toEqual([
      "20 grants on its 2025 return", "Typical grant $5k, from $500 to $40k", "Gave in Ohio (16), Kentucky (4)",
      "Its listed grants include Columbus, Dayton", "Purposes it listed: literacy programs, general support"]);
  });
  it("leaves out what isn't there instead of guessing", () => {
    const f = givingFacts(rec({ grant_median: null, grant_min: undefined, grant_max: undefined, recipient_states: {}, sample_grants: [], top_purposes: [], tax_year: "" }));
    expect(givingLines(f)).toEqual(["20 grants"]);
  });
  it("drops junk purposes", () => {
    expect(kindsFunded(["n/a", "see attached", "a@b.com", "x", "youth sports", "youth sports", "arts"])).toEqual(["youth sports", "arts"]);
  });
});

describe("how to approach", () => {
  const apply = { contact: "JANE Q DONOR", phone: "5551234567", email: "jane@gmail.com", address: "12 ELM ST DAYTON OH 45402", materials: "Send a letter to jane@gmail.com or call 555-123-4567.", deadlines: "None", restrictions: "" };
  it("shows a website, and falls back to a letter of inquiry without one", () => {
    expect(approach(rec({ apply }), "https://example.org/").how).toBe("Visit its website for how to apply, then send a short letter of inquiry if it doesn't say");
    expect(approach(rec({ apply }), "").how).toBe("Write a letter of inquiry");
    expect(approach(rec({ apply }), "https://example.org/").rows[0]).toMatchObject({ label: "Website", href: "https://example.org/", linkText: "example.org" });
  });
  it("leaves out a private foundation's personal email, contact name, home address and phone", () => {
    const labels = approach(rec({ apply }), "").rows.map((r) => r.label);
    expect(labels).toEqual(["What its return says to send", "Deadlines it lists"]);
    const sent = approach(rec({ apply }), "").rows[0].text!;
    expect(sent).not.toMatch(/@|555/);
    expect(JSON.stringify(approach(rec({ apply }), ""))).not.toMatch(/jane|donor|elm st|5551234567/i);
  });
  it("shows a business mailbox, a PO box or suite, and a phone that goes with them", () => {
    const a = approach(rec({ apply: { ...apply, contact: "ACME FOUNDATION OFFICE", email: "Grants@AcmeFoundation.org", address: "PO BOX 12 DAYTON OH 45402" } }), "");
    expect(a.rows.map((r) => r.label)).toEqual(["Email", "Phone", "Mail", "What its return says to send", "Deadlines it lists"]);
    expect(a.rows[0]).toMatchObject({ href: "mailto:grants@acmefoundation.org" });
    expect(a.rows[1].text).toBe("(555) 123-4567");
    expect(approach(rec({ apply: { ...apply, contact: "BANK OF AMERICA NA", address: "100 MAIN ST DAYTON OH" } }), "").rows.map((r) => r.label)).toContain("Mail");
  });
  it("shows a community foundation's office address and phone", () => {
    const a = approach(rec({ kind: "Community foundation", apply: { ...apply, contact: "GRANTS OFFICE" } }), "");
    expect(a.rows.map((r) => r.label)).toEqual(["Phone", "Mail", "What its return says to send", "Deadlines it lists"]);
    expect(a.rows.some((r) => r.label === "Email")).toBe(false); // a personal mailbox is never shown, whoever it is for
  });
  it("tells you to get an introduction when it says it takes no unsolicited requests", () => {
    expect(approach(rec({ preselected_only: true }), "https://example.org/").how).toMatch(/^Ask someone who knows the foundation for an introduction first/);
  });
  it("scrubs emails and phone numbers out of free text, and only accepts office mailboxes at their own domain", () => {
    expect(withoutContacts("Write to bob@x.com or (555) 123-4567 today.")).toBe("Write to or today.");
    expect(businessEmail("info@acme.org")).toBe("info@acme.org");
    expect(businessEmail("bob@acme.org")).toBe("");
    expect(businessEmail("info@gmail.com")).toBe("");
    expect(businessEmail("")).toBe("");
  });
});

// The exported Florida file (made by `python -m grantmatch.export_web web/test-data --local`, as CI does before the web tests).
import { existsSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { siteHref } from "../src/entries";

const FL = "test-data/foundations-FL.json.gz";
describe.skipIf(!existsSync(FL))("on the exported Florida foundations", () => {
  const records = () => JSON.parse(gunzipSync(readFileSync(FL)).toString("utf8")).records as FoundationRec[];
  const fl = { ...profile, state: "FL", keywords: ["literacy", "children"] };
  const out = () => rankProspects(records(), fl, "FL", ["tampa"], (r) => siteHref(r._site ?? ""));

  it("finds prospects, best fit first, none of them an open call or scholarship fund", () => {
    const list = out();
    expect(list.length).toBeGreaterThan(100);
    expect(list.map((x) => x.score)).toEqual([...list.map((x) => x.score)].sort((a, b) => b - a));
    for (const x of list) {
      expect(hasOpenCall(x.rec)).toBe(false);
      expect(scholarshipFund(x.rec)).toBe(false);
      expect(x.rec.grant_count ?? 0).toBeGreaterThanOrEqual(3);
    }
  });
  it("shows no personal contact: no free-mail or named-person email, and no email or phone number in free text", () => {
    for (const x of out()) {
      for (const row of x.approach.rows) {
        if (row.label === "Email") expect(businessEmail(row.linkText)).toBe(row.linkText);
        else if (row.label !== "Phone") expect(row.text ?? row.linkText ?? "").not.toMatch(/@|\d{3}[-. )]*\d{3}[-. ]?\d{4}/);
      }
      const all = JSON.stringify([x.why, x.check, x.history, x.approach.how]);
      expect(all).not.toMatch(/—|@/);
    }
  });
  it("shows a private foundation's mailing address only when it is a PO box, a suite or a firm", () => {
    for (const x of out()) {
      const mail = x.approach.rows.find((r) => r.label === "Mail");
      if (mail && (x.rec.kind ?? "Private foundation") === "Private foundation") {
        expect(`${mail.text} ${x.rec._apply?.contact ?? ""}`).toMatch(/box|suite|ste|floor|unit|bank|trust|llp|llc|associates|advis|wealth|capital|partners|cpa|law|n\.a\.|& co|#/i);
      }
    }
  });
  it("flags every foundation that says it gives only to preselected organizations", () => {
    const flagged = out().filter((x) => x.rec.preselected_only);
    expect(flagged.length).toBeGreaterThan(0);
    for (const x of flagged) {
      expect(x.check.some((c) => c.includes("preselected"))).toBe(true);
      expect(x.label).toBe("Possible prospect");
    }
  });
});
