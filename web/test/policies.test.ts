// The Privacy and Terms pages are built from docs/policies/*.md. These tests check the pages against
// docs/data-inventory.md, and REPORT every marked blank still on them ([CONTACT EMAIL] and so on) so none ships unnoticed.
// The report is printed; the test fails only for a blank nobody listed here, never for the known ones, so the draft PR can stand.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { blanksIn, parsePolicy, textOf } from "../src/policy";
import { PRIVACY_BLOCKS, TERMS_BLOCKS } from "../src/policypages";

const doc = (name: string) => readFileSync(new URL(`../../docs/${name}`, import.meta.url), "utf8");
const inventory = doc("data-inventory.md").split(String.fromCharCode(13)).join("");
const privacy = textOf(PRIVACY_BLOCKS);
const terms = textOf(TERMS_BLOCKS);

/** Marked blanks allowed on each page. None are left: add one here only on purpose. */
const KNOWN_BLANKS: Record<"privacy" | "terms", string[]> = {
  privacy: [],
  terms: [],
};

describe("the marked blanks", () => {
  it("lists what is still blank on each page", () => {
    const found = { privacy: blanksIn(PRIVACY_BLOCKS), terms: blanksIn(TERMS_BLOCKS) };
    console.log(`STILL BLANK on /privacy: ${found.privacy.join(", ") || "nothing"}\nSTILL BLANK on /terms: ${found.terms.join(", ") || "nothing"}`);
    for (const page of ["privacy", "terms"] as const) {
      expect(found[page].filter((b) => !KNOWN_BLANKS[page].includes(b)), `${page}: a blank nobody listed`).toEqual([]);
    }
  });
  it("keeps drafting notes off the page", () => {
    for (const t of [privacy, terms]) expect(t).not.toMatch(/Ren to |Decision 0|counsel|PR-C|Note for/i);
    expect(terms).not.toContain("REFUND POLICY"); // Ren picked the wording, so no marker is left
    expect(terms).toContain("we do not refund part of a month or year, except as set out below or where the law where you live requires it.");
  });
  it("reads only what the files use", () => {
    expect(parsePolicy("# T\n> note\n## H\nOne **bold** [CONTACT EMAIL].\n\n- a\n- b\n")).toEqual([
      { t: "h2", text: "H" },
      { t: "p", parts: [{ t: "text", text: "One " }, { t: "bold", text: "bold" }, { t: "text", text: " " }, { t: "blank", text: "[CONTACT EMAIL]" }, { t: "text", text: "." }] },
      { t: "ul", items: [[{ t: "text", text: "a" }], [{ t: "text", text: "b" }]] },
    ]);
  });
});

describe("the Privacy page against docs/data-inventory.md", () => {
  it("names every processor in the inventory, the four that hold user data included", () => {
    const processors = [...inventory.split("## Processors")[1].split("\n\n")[1].matchAll(/^\| (\w[\w ]*?) \|/gm)].map((m) => m[1]).filter((n) => n !== "Processor");
    expect(processors).toEqual(expect.arrayContaining(["Supabase", "Stripe", "Resend", "GitHub Pages"]));
    for (const p of processors) expect(privacy, p).toContain(p);
  });

  it("covers every table in the inventory", () => {
    // each table, and the words the page uses for what it holds
    const says: Record<string, string> = {
      "auth.users": "Signing in", accounts: "your email address", profiles: "your profile", shortlist_items: "your shortlist",
      reminders: "reminder dates", search_log: "log of when you searched", billing_events: "Billing records", eto_jti: "one-time code",
      eto_access: "full search access", submissions: "contact email", removal_requests: "removal", funnel_daily: "one number per day",
      match_runs: "", email_log: "", "private.job_tokens": "", free_opens: "full grants count toward your limit",
    };
    const tables = [...inventory.split("## Database tables")[1].split("### Funnel events")[0].matchAll(/^\| `([\w.]+)`/gm)].map((m) => m[1]);
    expect(tables.length).toBeGreaterThan(10);
    for (const t of tables) if (says[t]) expect(privacy, t).toContain(says[t]);
    for (const t of tables) expect(Object.keys(says), `${t} needs a line on the Privacy page`).toContain(t);
  });

  it("covers what stays on the device, key by key", () => {
    const keys = [...inventory.split("## On the device")[1].matchAll(/`(gm-[a-z-]+)`/g)].map((m) => m[1]);
    const says: Record<string, string> = {
      "gm-auth": "Your sign-in", "gm-shortlist": "shortlist", "gm-taste": "Not for us", "gm-seen": "what you saw last time",
      "gm-sync": "your own profile", "gm-client": "your own profile", "gm-own-profile": "your own profile",
      "gm-seen-base": "what you saw last time", "gm-upgrade": "a plan you picked before signing in", "gm-data": "matching model", "gm-theme": "your light or dark choice",
    };
    expect(keys.length).toBeGreaterThan(8);
    for (const k of keys) { expect(Object.keys(says), `${k} needs a line on the Privacy page`).toContain(k); expect(privacy, k).toContain(says[k]); }
    expect(privacy).toMatch(/clear site data/);
  });

  it("gives the retention caps and the manual route for download or delete", () => {
    expect(privacy).toMatch(/Search log: 13 months/);
    expect(privacy).toMatch(/one year after a paid plan ends/);
    expect(privacy).toMatch(/Download or delete your data/);
    expect(privacy).toMatch(/within 10 business days/);
    expect(privacy).toMatch(/Consultants/);
  });
});

describe("the Terms page", () => {
  it("covers renewal, cancelling, the refund rule, client permission, information only and no advice", () => {
    expect(terms).toContain("renews automatically until you cancel");
    expect(terms).toContain("Cancel any time in Manage plan");
    expect(terms).toMatch(/permission to enter them/);
    expect(terms).toMatch(/information only/);
    expect(terms).toMatch(/legal advice or tax advice/);
  });
  it("gives the refund windows and draws the always-refund cases as a list", () => {
    expect(terms).toContain("within 14 days of your first payment");
    expect(terms).toContain("within 14 days of the renewal");
    const at = TERMS_BLOCKS.findIndex((b) => b.t === "p" && b.parts[0].text === "We will always refund:");
    const list = TERMS_BLOCKS[at + 1];
    expect(list.t === "ul" && list.items.length).toBe(3);
  });
  it("keeps both policy files free of em dashes", () => {
    expect(doc("policies/privacy.md").includes("\u2014")).toBe(false);
    expect(doc("policies/terms.md").includes("\u2014")).toBe(false);
  });
});
