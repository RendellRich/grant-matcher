// The data audit of #72: personal data and overclaims in "Funders to approach" and on the foundation match card.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { applyContacts, businessMail, looksLikePerson, namesAPerson, safeText } from "../src/contact";
import { foundationEntry } from "../src/entries";
import { approach, focusRule, forPeople, prospectFor, requestsRule, scholarshipFund, type ProspectRule } from "../src/prospects";
import { scoreFoundations, type FoundationRec } from "../src/score";

const today = new Date(2026, 10, 30);
const profile = { keywords: ["literacy", "tutoring"], budgetBand: "$50k to $250k", has501c3: "Yes" as const, fiscalSponsor: false, today, state: "OH" };
const full = { ...profile, mission: "x", canCostShare: false, categories: [], includeForecasted: true, minDaysLeft: 0 } as never;
const text = (r: ProspectRule) => (r ? ("why" in r ? { why: r.why.text } : { check: r.check.text }) : null);
const grant = (city: string, state: string, purpose = "general support") => ({ to: "X", city, state, purpose, amount: 5000 });
const ap = (extra: Record<string, string>) => ({ contact: "", phone: "", email: "", address: "", materials: "", deadlines: "", restrictions: "", ...extra });
const rec = (extra: Partial<FoundationRec> = {}): FoundationRec => ({
  ein: "111111111", name: "TEST FOUNDATION", city: "COLUMBUS", state: "OH", tax_year: "2025", kind: "Private foundation",
  website: "", preselected_only: false, apply: null, grant_count: 20, grant_median: 5000, grants_total: 100_000,
  grant_min: 500, grant_max: 40_000, recipient_states: { OH: 16, KY: 4 }, top_purposes: ["literacy programs", "general support"],
  sample_grants: [grant("COLUMBUS", "OH", "literacy"), grant("DAYTON", "OH")], url: "https://projects.propublica.org/nonprofits/organizations/111111111",
  ...extra,
} as FoundationRec);
const labels = (r: FoundationRec, site = "") => approach(r, site).rows.map((x) => x.label);

describe("free text that names a person or a street is left out", () => {
  it.each([
    "Michael Conlon 10216 Lloyd Road Potomac Maryland 20854",
    "Please contact Deanne Welsh",
    "Letter to Mr. Battle",
    "Written request submitted to Jane Smith",
    "Attn: Roberta Lee, Trustee",
    "Send a request from Pat Jones",
    "Write to 12 Elm St, Dayton, OH 45402",
    "Application form can be obtained from tom lee, p.o. box 1267, foley, al 36536",
    "Letter to mr. stinchcomb explaining the purpose of the grant",
    "Contact peter for an application",
  ])("drops %s", (t) => {
    expect(namesAPerson(t)).toBe(true);
    expect(safeText(t)).toBe("");
  });
  it("keeps plain instructions", () => {
    for (const t of ["Send a one page letter describing your project.", "Contact the foundation office.", "See application form on our website.",
      "In writing, stating purpose and function of the organization", "Letter of inquiry to the trustees", "Contact person listed in part xiv", "Application form is available from the foundation office"]) expect(safeText(t)).toBe(t);
  });
  it("drops text that holds the contact's own name", () => {
    expect(namesAPerson("Mail the form to Rachelle at the foundation, Bergey will reply", "Rachelle Bergey")).toBe(true);
    expect(namesAPerson("Send a letter", "Rachelle Bergey")).toBe(false);
  });
  it("shows no free-text row and says to check the website or write", () => {
    const r = rec({ apply: ap({ contact: "Michael Conlon", materials: "Michael Conlon 10216 Lloyd Road Potomac Maryland 20854", deadlines: "Please contact Deanne Welsh" }) });
    expect(approach(r, "").rows).toEqual([]);
    expect(approach(r, "").how).toBe("Check its website or write a letter of inquiry");
    expect(approach(rec({ apply: ap({ materials: "Send a letter" }) }), "").how).toBe("Write a letter of inquiry");
  });
});

describe("a private foundation's mailing address and phone", () => {
  const condo = ap({ contact: "Jane Shapiro", phone: "4806205514", address: "7878 E Gainey Ranch Rd Unit 59, Scottsdale, AZ 85258", materials: "In writing, stating purpose" });
  it("never shows a condo unit, a street named Capital, or a number sign as a business address", () => {
    expect(businessMail("7878 E Gainey Ranch Rd Unit 59, Scottsdale, AZ", "Jane Shapiro", "Private foundation")).toBe("");
    expect(businessMail("12 Capital Gateway Dr, Tallahassee, FL", "", "Private foundation")).toBe("");
    expect(businessMail("500 Main St #12, Dayton, OH", "", "Private foundation")).toBe("");
    expect(labels(rec({ apply: condo }), "https://example.org/")).toEqual(["Website", "What its return says to send"]);
  });
  it("shows a PO box, a suite, a floor, and a bank's or firm's address", () => {
    for (const a of ["PO Box 71175, Marietta, GA 30007", "2702 Denali Street Suite 100, Anchorage, AK", "100 Main St, 4th Floor, Dayton, OH"]) {
      expect(businessMail(a, "", "Private foundation")).toBe(a);
    }
    expect(businessMail("100 Main St, Dayton, OH", "Bank of America NA", "Private foundation")).toBe("100 Main St, Dayton, OH");
  });
  it("shows a community foundation's office address", () => {
    expect(businessMail("100 Main St, Dayton, OH", "", "Community foundation")).toBe("100 Main St, Dayton, OH");
  });
  it("shows a private foundation's phone only beside an office email or a business address, never for a website alone", () => {
    const phone = { phone: "4806205514", contact: "GRANTS OFFICE" };
    expect(labels(rec({ apply: ap(phone) }), "https://example.org/")).toEqual(["Website"]);
    expect(labels(rec({ apply: ap({ ...phone, email: "info@acme.org" }) }), "")).toEqual(["Email", "Phone"]);
    expect(labels(rec({ apply: ap({ ...phone, address: "PO Box 5, Dayton, OH" }) }), "")).toEqual(["Phone", "Mail"]);
  });
  it("hides the phone when the contact reads as a person, whatever the kind", () => {
    expect(looksLikePerson("Jane Shapiro")).toBe(true);
    expect(looksLikePerson("Emil and Toby Meshberg")).toBe(true);
    expect(looksLikePerson("Old Harbor Scholarship Fund")).toBe(false);
    expect(looksLikePerson("Bank of America NA")).toBe(false);
    expect(applyContacts(rec({ apply: ap({ contact: "Jane Shapiro", phone: "4806205514", email: "info@acme.org" }) })).phone).toBe("");
    expect(applyContacts(rec({ kind: "Community foundation", apply: ap({ contact: "Jane Shapiro", phone: "4806205514" }) })).phone).toBe("");
    expect(applyContacts(rec({ kind: "Community foundation", apply: ap({ contact: "Grants Office", phone: "4806205514" }) })).phone).toBe("4806205514");
  });
});

describe("takes requests: only when the return says how to apply", () => {
  const says = (apply: Record<string, string>) => text(requestsRule(rec({ apply: ap(apply) })).rule);
  const yes = { why: "Its return says how to apply, so it likely reads requests" };
  const unknown = { check: "Its return doesn't say whether it takes requests; check its website" };
  it("matches: a how-to-apply text", () => expect(says({ materials: "A one page letter describing your project" })).toEqual(yes));
  it("unknown: a contact name alone", () => expect(says({ contact: "Rachelle Bergey" })).toEqual(unknown));
  it("unknown: text about students, individuals or the foundation's own picks", () => {
    expect(says({ materials: "Scholarship application form with transcript" })).toEqual(unknown);
    expect(says({ materials: "Letter describing need", restrictions: "Recipient organizations will be selected by the foundation's officers and directors" })).toEqual(unknown);
    expect(says({ materials: "Name, address, date of birth, and a message with details of request" })).toEqual(unknown);
    expect(says({ materials: "Grants to individuals for medical need" })).toEqual(unknown);
  });
  it("no match: no unsolicited requests", () => {
    expect(says({ materials: "Letter", restrictions: "We do not accept unsolicited requests" })).toEqual({ check: "Its return says it doesn't take unsolicited requests; get an introduction first" });
  });
  it("'does not make grants to individuals' is not a student fund", () => {
    expect(says({ materials: "Send a letter of inquiry", restrictions: "The foundation does not make grants to individuals." })).toEqual(yes);
  });
});

describe("scholarship funds and funds for people are left out", () => {
  const p = (r: FoundationRec) => prospectFor(r, profile, "OH", ["columbus"], "");
  const named = (name: string, apply: Record<string, string> = {}) => rec({ name, _name: name, apply: ap(apply) });
  it("by name", () => {
    expect(p(named("HANNA-SPIVEY SCHOLARSHIP FUND"))).toBeNull();
    expect(p(named("Old Harbor Scholarship Foundation"))).toBeNull();
    expect(scholarshipFund(named("Student Aid Fund"))).toBe(true);
  });
  it("by how-to-apply text about scholarships, students or individuals", () => {
    expect(p(named("Paluwik Heritage Foundation", { materials: "Application for scholarship must include official transcripts and a class schedule" }))).toBeNull();
    expect(p(named("Filotimo Foundation", { materials: "Name, address, date of birth, type of assistance, amount requested", restrictions: "The person requesting assistance must have cystic fibrosis" }))).toBeNull();
    expect(p(named("Some Fund", { restrictions: "Grants to individuals in need" }))).toBeNull();
  });
  it("keeps an ordinary foundation, and one that says it gives to nonprofits only", () => {
    expect(p(named("Ordinary Family Foundation", { materials: "Contact the foundation office" }))).not.toBeNull();
    // one whose filing says what to send is in the "accepting applications" group instead (accepting.ts), never on both lists
    expect(p(named("Letter Family Foundation", { materials: "Letter of inquiry" }))).toBeNull();
    expect(p(named("Nonprofit Fund", { restrictions: "We do not make grants to individuals." }))).not.toBeNull();
  });
});

describe("focus wording", () => {
  it("says a mission-only hit is from the mission, never from past grants", () => {
    const r = rec({ top_purposes: ["horses"], sample_grants: [grant("COLUMBUS", "OH", "horses")], _mission: "We teach reading and literacy." });
    expect(text(focusRule(r, ["literacy"]).rule)).toEqual({ why: "Its stated mission mentions literacy; check what it has funded" });
    expect(focusRule(r, ["literacy"]).hits).toEqual([]);
    const x = prospectFor(r, profile, "OH", ["columbus"], "")!;
    expect(x.label).toBe("Possible prospect");
    expect(x.why.some((l) => l.startsWith("Past grants mention"))).toBe(false);
  });
});

describe("closed to requests is the first thing under Check first", () => {
  it("puts the preselected line ahead of every other check", () => {
    const x = prospectFor(rec({ preselected_only: true, grant_median: 900_000, grant_count: 4 }), profile, "OH", [], "")!;
    expect(x.check.length).toBeGreaterThan(2);
    expect(x.check[0]).toMatch(/preselected/);
  });
});

describe("the match card shows business contacts only", () => {
  it("leaves a private foundation's contact name, personal email, home address and phone off the card", () => {
    const r = rec({ _apply: ap({ contact: "Jane Q Donor", phone: "5551234567", email: "jane@gmail.com", address: "12 ELM ST DAYTON OH", materials: "Contact Jane Q Donor at 12 Elm St", deadlines: "None" }) });
    const e = foundationEntry(scoreFoundations([r], full, "OH", [], null)[0], "OH", true, [], full);
    expect(JSON.stringify(e.rows)).not.toMatch(/jane|donor|5551234567|555-123|elm st|@/i);
    expect(e.rows!.map((x) => x.label)).not.toContain("Contact");
    expect(e.rows!.map((x) => x.label)).toContain("Deadlines");
  });
  it("shows an office mailbox and a business address with its phone", () => {
    const r = rec({ _apply: ap({ contact: "Grants Office", phone: "5551234567", email: "grants@acme.org", address: "PO Box 5, Dayton, OH" }) });
    const e = foundationEntry(scoreFoundations([r], full, "OH", [], null)[0], "OH", true, [], full);
    expect(e.rows!.map((x) => x.label)).toEqual(expect.arrayContaining(["Phone", "Email", "Address"]));
    expect(e.rows!.map((x) => x.label)).not.toContain("Contact");
  });
});

// Every state's file, tidied as the export does (grantmatch.export_web.tidy_foundation). Set GM_STATE_FILES to a folder of
// foundations-XX.json / community-XX.json (or .json.gz) files; the block is skipped without it.
const ALL = process.env.GM_STATE_FILES;
type Row = { r: FoundationRec; x: NonNullable<ReturnType<typeof prospectFor>> };
describe.skipIf(!ALL || !existsSync(ALL))("on every state's exported foundations", () => {
  const unique: Row[] = [];
  const everyone: FoundationRec[] = [];
  if (ALL && existsSync(ALL)) {
    const seen = new Set<string>(), seenAll = new Set<string>();
    const states = [...new Set(readdirSync(ALL).map((f) => f.match(/^(?:foundations|community)-([A-Z]{2})\.json(?:\.gz)?$/)?.[1]).filter(Boolean) as string[])].sort();
    for (const st of states) {
      const by = new Map<string, FoundationRec>();
      for (const prefix of ["foundations", "community"]) for (const ext of ["json", "json.gz"]) {
        const f = `${ALL}/${prefix}-${st}.${ext}`;
        if (!existsSync(f)) continue;
        const raw = readFileSync(f);
        for (const r of JSON.parse((ext === "json" ? raw : gunzipSync(raw)).toString("utf8")).foundations as FoundationRec[]) {
          r.kind = r.kind || (prefix === "foundations" ? "Private foundation" : r.kind);
          by.set(String(r.ein), r);
        }
      }
      for (const r of by.values()) {
        if (!seenAll.has(r.ein)) { seenAll.add(r.ein); everyone.push(r); }
        if (seen.has(r.ein)) continue;
        const x = prospectFor(r, { ...profile, keywords: [], state: st }, st, [], "");
        if (x) { seen.add(r.ein); unique.push({ r, x }); }
      }
    }
  }
  const priv = () => unique.filter(({ r }) => (r.kind ?? "Private foundation") === "Private foundation");

  it("has prospects", () => expect(unique.length).toBeGreaterThan(10_000));
  it("shows no free text that names a person or a street", () => {
    const bad = unique.flatMap(({ r, x }) => x.approach.rows.filter((w) => w.label.startsWith("What") || w.label.startsWith("Deadlines"))
      .filter((w) => namesAPerson(w.text, r._apply?.contact)).map(() => r.name));
    expect(bad).toEqual([]);
  });
  it("shows a private foundation's mail only for a PO box, suite, floor, bank or firm; never a condo unit", () => {
    // Checked word by word, not with the code's own patterns: a shown private Mail row needs a box, drawer, suite or floor word, or a
    // firm word in the contact or in the name that leads the address (the part before its first digit), never in the street or city.
    const strong = new Set(["pobox", "podrawer", "law", "box", "drawer", "suite", "ste", "floor", "llp", "llc", "cpa", "attorney", "attorneys"]);
    const firm = new Set(["bank", "trust", "associates", "advisors", "advisory", "wealth", "partners", "n.a."]);
    const words = (s: string) => s.toLowerCase().split(/[^a-z.]+/).filter(Boolean);
    const biz = (text: string, contact: string) => words(text).some((w) => strong.has(w))
      || words(`${text.split(/\d/)[0]} ${looksLikePerson(contact) ? "" : contact}`).some((w) => firm.has(w) || strong.has(w) || w.startsWith("advis"));
    const bad = priv().flatMap(({ r, x }) => x.approach.rows.filter((w) => w.label === "Mail" && !biz(w.text ?? "", r._apply?.contact ?? "")).map(() => r.name));
    expect(bad).toEqual([]);
    const units = everyone.filter((r) => (r.kind ?? "Private foundation") === "Private foundation" && /\bunit\b/i.test(r._apply?.address ?? "") && !/suite|box|floor/i.test(r._apply?.address ?? ""));
    expect(units.length).toBeGreaterThan(50);
    for (const r of units) expect(applyContacts(r).mail === "" || biz(applyContacts(r).mail, r._apply?.contact ?? "")).toBe(true);
  });
  it("shows a private foundation's phone only beside an office email or a business address", () => {
    expect(priv().filter(({ x }) => x.approach.rows.some((w) => w.label === "Phone") && !x.approach.rows.some((w) => w.label === "Email" || w.label === "Mail")).length).toBe(0);
  });
  it("shows no phone for a contact that is a person", () => {
    expect(unique.filter(({ r, x }) => looksLikePerson(r._apply?.contact) && x.approach.rows.some((w) => w.label === "Phone")).length).toBe(0);
  });
  it("says how to apply only on a how-to-apply text, and never on text about people", () => {
    for (const { r, x } of unique) {
      if (!x.why.some((l) => l.startsWith("Its return says how to apply"))) continue;
      const a = r._apply ?? {};
      expect(String(a.materials ?? "").trim().length).toBeGreaterThanOrEqual(6);
      expect(forPeople(`${a.materials} ${a.restrictions} ${a.deadlines}`)).toBe(false);
    }
  });
  it("lists no scholarship or student fund", () => {
    expect(unique.filter(({ r }) => /scholarship|student|tuition/i.test(r.name)).map(({ r }) => r.name)).toEqual([]);
  });
  it("puts a closed-to-requests line first in Check first", () => {
    const closed = unique.filter(({ r }) => r.preselected_only);
    expect(closed.length).toBeGreaterThan(100);
    expect(closed.filter(({ x }) => !/preselected/.test(x.check[0])).length).toBe(0);
  });
  it("shows no person's name, non-office email or street address on the match card", () => {
    const people = priv().filter(({ r }) => looksLikePerson(r._apply?.contact));
    expect(people.length).toBeGreaterThan(1000);
    for (const r of everyone) {
      const c = applyContacts(r);
      expect(c).not.toHaveProperty("contact");
      if (c.email) expect(c.email).toMatch(/^(info|contact|grants?|giving|apply|applications?|admin|administrator|office|foundation|inquir|program|support|hello|mail|communications|funding|request|trustee)/i);
      expect(namesAPerson(c.materials, r._apply?.contact) || namesAPerson(c.deadlines, r._apply?.contact) || namesAPerson(c.restrictions, r._apply?.contact)).toBe(false);
    }
  });
  it("shows no person after c/o or attn in any Mail row, on either card", () => {
    // What follows the cue, up to a digit or comma, must be an institution; checked by the words a bank or firm uses.
    const inst = new Set(["bank", "trust", "n.a.", "company", "co", "inc", "corp", "llp", "llc", "advisors", "advisory", "wealth", "capital", "financial", "partners", "associates", "management", "group", "services", "dept", "department"]);
    const rows = [
      ...unique.flatMap(({ x }) => x.approach.rows.filter((w) => w.label === "Mail").map((w) => w.text ?? "")),
      ...everyone.map((r) => applyContacts(r).mail),
    ];
    let withCue = 0;
    for (const text of rows) {
      for (const m of text.matchAll(/(?:c\/o|care of|attn\.?|attention)(?: of)?[\s:]+([^,\d]*)/gi)) {
        withCue += 1;
        expect(m[1].toLowerCase().split(/[^a-z.]+/).some((w) => inst.has(w) || w.startsWith("inc")), text).toBe(true);
      }
    }
    expect(withCue).toBeGreaterThan(0); // banks' "c/o ... Trust Dept" lines do show
  });
  it("shows no home address that only looks like a firm because a street or city says Bank", () => {
    const homes = everyone.filter((r) => (r.kind ?? "Private foundation") === "Private foundation"
      && /\bbank\b/i.test(r._apply?.address ?? "") && !/\bbank\b/i.test(String(r._apply?.address ?? "").split(/\d/)[0]) && !/\b(?:box|drawer|suite|ste|floor)\b/i.test(r._apply?.address ?? ""));
    expect(homes.length).toBeGreaterThan(5);
    for (const r of homes) if (!/\b(?:bank|trust|associates|advisors|wealth|partners)\b/i.test(r._apply?.contact ?? "")) expect(applyContacts(r).mail).toBe("");
  });
  it("shows no 7-digit phone number in free text", () => {
    const sevens = unique.flatMap(({ x }) => x.approach.rows.filter((w) => w.label.startsWith("What") || w.label.startsWith("Deadlines")).map((w) => w.text ?? "")).filter((t) => /\d{3}-\d{4}/.test(t));
    expect(sevens).toEqual([]);
  });
});

describe("a trustee's name is dropped from an address and the box is kept", () => {
  const priv = (a: string, contact = "") => businessMail(a, contact, "Private foundation");
  it("drops a c/o or attn person and keeps the box or suite", () => {
    expect(priv("c/o John Smith PO Box 12, Dayton, OH 45402")).toBe("PO Box 12, Dayton, OH 45402");
    expect(priv("Attn Jane Roe Suite 4, Dayton, OH")).toBe("Suite 4, Dayton, OH");
    expect(priv("Attn Janice Acosta PO Box 7878")).toBe("PO Box 7878");
    expect(priv("c/o Robert Macburney CPA PO Box 5")).toBe("PO Box 5");
  });
  it("withholds an address that is only a person's after the name is dropped", () => {
    expect(priv("Attn Rosalynn Martin 500 Third St, Dayton, OH")).toBe("");
    expect(priv("Attention Walter T Raineri")).toBe("");
  });
  it("keeps a bank or trust company c/o, and the rest of its address", () => {
    expect(priv("Regions Bank Trust Dept PO Drawer 1234, Birmingham, AL")).toBe("Regions Bank Trust Dept PO Drawer 1234, Birmingham, AL");
    expect(priv("c/o Regions Bank Trust Dept PO Box 9, Mobile, AL")).toBe("c/o Regions Bank Trust Dept PO Box 9, Mobile, AL");
  });
  it("withholds a home address in a town or street named Bank, but not a bank's own", () => {
    for (const a of ["496 Navesink Road, Red Bank, NJ 07701", "34 Irving Place, Red Bank NJ", "6470 W Canal Bank Road, Dayton, OH", "3505 Ivy Bank Place, Dayton, OH", "100 Bank Street, Suffolk VA"]) {
      expect(priv(a, "Charles Komar")).toBe("");
    }
    expect(priv("100 Main St, Dayton, OH", "Old National Bank")).not.toBe("");
    expect(priv("Old National Bank, 100 Main St, Dayton, OH")).not.toBe("");
  });
});

describe("free text and contacts: the second audit's residue", () => {
  it("drops 'contract <name>', 'attention of <name>', 'trustee <name>', '<Name>, Trustee' and a 7-digit phone", () => {
    for (const t of ["Contract troy harrision at 767-7000", "Mail to the attention of henry", "Send to trustee Roberts", "Letter to Jane Kelly, Trustee"]) {
      expect(safeText(t)).toBe("");
    }
    expect(safeText("Call 767-7000 for a form")).toBe("Call for a form");
  });
  it("keeps plain text that mentions a trustee or a contract", () => {
    expect(safeText("Submit a letter to the trustees.")).toBe("Submit a letter to the trustees.");
    expect(safeText("Grants are made under a contract with the foundation.")).toBe("Grants are made under a contract with the foundation.");
  });
  it("reads 'Name - Title' and titled contacts as people, so their phone stays hidden", () => {
    for (const c of ["Wendy Kortepeter - President", "Jane Kelly - Hfcf", "Mr Jamie Houston Luckyday Foundation", "Dr Michael J Murray Avd Foundation"]) expect(looksLikePerson(c)).toBe(true);
    expect(looksLikePerson("Old Harbor Scholarship Fund - Anchorage")).toBe(false);
    expect(applyContacts({ kind: "Private foundation", apply: ap({ contact: "Wendy Kortepeter - President", phone: "4806205514", address: "PO Box 5, Dayton, OH" }) }).phone).toBe("");
  });
});
