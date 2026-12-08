// The one copy source (src/plancopy.ts) and the places that must not type its sentences out again: a plain-text sweep of
// the page's source and the docs that quote it, plus the strings themselves (codes, the meter, the Plans rows).
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { cleanCode } from "../src/access";
import * as copy from "../src/plancopy";
import { FREE_SIZE, PREVIEW_SIZE } from "../src/server/preview";

const WEB = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const ROOT = join(WEB, "..");
const read = (p: string) => readFileSync(p, "utf8");
const srcFiles = (dir = join(WEB, "src")): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? srcFiles(join(dir, e.name)) : /\.(ts|tsx|html)$/.test(e.name) ? [join(dir, e.name)] : []));
const pageFiles = [...srcFiles(), join(WEB, "index.html")];
const docFiles = ["README.md", "DESIGN.md", "PRODUCT.md"].map((f) => join(ROOT, f));
const EM = "—";
// contact.ts and prospectproof.ts hold a dash inside a pattern that splits typed text; they print nothing.
const PATTERN_ONLY = ["contact.ts", "prospectproof.ts"];

describe("the copy source", () => {
  it("states the quotas the server really uses", () => {
    expect(copy.FREE_SHOWN).toBe(FREE_SIZE);
    expect(copy.VISITOR_SHOWN).toBe(PREVIEW_SIZE);
  });

  it("never says Grant Matcher is free, and never says top 10 outside plancopy.ts", () => {
    for (const f of [...pageFiles, ...docFiles]) {
      const text = read(f);
      expect(/Grant Matcher is free/i.test(text), `${f}: "Grant Matcher is free"`).toBe(false);
      if (!f.endsWith("plancopy.ts")) expect(/top (10|ten)\b/i.test(text), `${f}: "top 10"`).toBe(false);
    }
  });

  it("has no em dashes in anything a person reads", () => {
    for (const f of [...pageFiles, ...docFiles, join(WEB, "src", "plancopy.ts")]) {
      if (PATTERN_ONLY.some((n) => f.endsWith(n))) continue;
      expect(read(f).includes(EM), f).toBe(false);
    }
  });

  it("keeps the page's meta description in step with plancopy.ts", () => {
    const html = read(join(WEB, "index.html"));
    expect(html).toContain(`content="${copy.META_DESCRIPTION}"`);
    expect(html).not.toMatch(/Free grant search/);
  });

  it("types the renewal and cancel sentences only in plancopy.ts", () => {
    for (const f of pageFiles) {
      if (f.endsWith("plancopy.ts")) continue;
      expect(/Renews automatically|Cancel any time/.test(read(f)), f).toBe(false);
    }
  });

  it("says the coming limit in one plain line", () => {
    expect(copy.noticeLimit("January 1")).toBe("From January 1, free accounts can open 5 full grants each month.");
  });

  it("pins the exact renewal and cancel sentences", () => {
    expect(copy.RENEWAL).toBe("Renews automatically until you cancel.");
    expect(copy.CANCEL).toBe("Cancel any time in Manage plan.");
  });

  it("puts the renewal and cancel sentences on every paid row and in the payment step", () => {
    const rows = copy.planRows(true);
    const paid = rows.filter((r) => r.plan);
    expect(paid.map((r) => r.id)).toEqual(["pro-year", "pro-month", "consultant-month"]);
    for (const r of paid) {
      expect(r.renewal, r.id).toContain(copy.RENEWAL);
      expect(r.renewal, r.id).toContain(copy.CANCEL);
      expect(r.price, r.id).toMatch(/\$\d/);
      expect(r.billed, r.id).toMatch(/^Billed /);
    }
    for (const plan of ["pro", "consultant"] as const) {
      const lines = copy.payLines(plan, plan === "pro" ? "year" : "month");
      expect(lines).toContain(copy.RENEWAL);
      expect(lines).toContain(copy.CANCEL);
    }
    // the page draws those rows and that step from the copy source, not from text of its own
    expect(read(join(WEB, "src", "plansview.tsx"))).toContain("{r.renewal}");
    expect(read(join(WEB, "src", "app.tsx"))).toContain("payLines(payStep.plan, payStep.interval)");
  });

  it("asks for monthly when a plan has no yearly price, so the price shown is the price asked for", () => {
    expect(copy.sellableInterval("consultant", "year")).toBe("month");
    expect(copy.sellableInterval("pro", "year")).toBe("year");
    expect(copy.payLines("consultant", copy.sellableInterval("consultant", "year"))[0]).toBe("Consultant: $89 a month.");
    expect(read(join(WEB, "src", "app.tsx"))).toContain("const interval = sellableInterval(plan, asked)");
  });

  it("lists the yearly total first, and words yes and no", () => {
    const rows = copy.planRows();
    expect(rows.find((r) => r.id === "pro-year")!.price).toBe("$390 a year in total");
    expect(rows.findIndex((r) => r.id === "pro-year")).toBeLessThan(rows.findIndex((r) => r.id === "pro-month"));
    for (const r of rows) for (const v of [r.saved, r.clients, ...(r.id === "free" ? [] : [r.email])]) expect([copy.YES, copy.NO]).toContain(v);
    for (const r of rows) expect(r.tools).toBe(r.plan ? copy.YES : copy.FREE_TOOLS);
    expect(rows.find((r) => r.id === "free")!.email).toBe(copy.FREE_EMAIL); // reminders and the monthly note are free, opt-in
    expect(rows.find((r) => r.id === "consultant-month")!.clients).toBe("Yes");
    expect(rows.find((r) => r.id === "pro-month")!.clients).toBe("Not included");
    expect(copy.END_OF_PLAN).toContain("stay for one year");
  });

  it("says the shortlist downloads are free without an account, as the Shortlist tab offers them", () => {
    expect(copy.FREE_TOOLS).toMatch(/CSV/);
    expect(copy.FREE_TOOLS).toMatch(/\.txt/);
    expect(copy.FREE_TOOLS).toMatch(/no account/i);
    const app = read(join(WEB, "src", "app.tsx"));
    for (const offered of ['download("shortlist.csv"', 'download("shortlist-summaries.txt"', 'download("shortlist-deadlines.ics"']) expect(app).toContain(offered);
    expect(copy.planRows().find((r) => r.id === "none")!.tools).toBe(copy.FREE_TOOLS);
    expect(copy.SHOW_FOUNDING).toBe(false); // the founding line stays off until Ren decides it
  });

  it("shows the founding codes only while Ren's flag is on", () => {
    expect(copy.SHOW_FOUNDING).toBe(false);
    expect(copy.planRows().some((r) => r.founding)).toBe(false);
    const on = copy.planRows(true);
    expect(on.find((r) => r.id === "pro-month")!.founding).toContain("FOUNDING29");
    expect(on.find((r) => r.id === "consultant-month")!.founding).toContain("FOUNDING69");
    expect(on.find((r) => r.id === "pro-year")!.founding).toBeNull(); // yearly checkouts take no codes (billing.md)
  });

  it("leads with the Strong count and says more worth a look for the rest", () => {
    expect(copy.tierLine(12, 31)).toBe("12 strong, 31 more worth a look");
    expect(copy.lockHeading(3, 184, ["foundation", "foundations"], 10)).toBe("3 strong foundations, 184 more worth a look. This list shows 10.");
    expect(copy.lockHeading(0, 4, ["federal grant", "federal grants"], 0)).toBe("0 strong federal grants, 4 more worth a look.");
    expect(copy.lockHeading(3, 184, ["foundation", "foundations"], 10)).not.toMatch(/\bfit/);
    // one strong match takes the singular noun
    expect(copy.lockHeading(1, 16, ["Florida program", "Florida programs"], 3)).toBe("1 strong Florida program, 16 more worth a look. This list shows 3.");
  });

  it("never calls the second tier a total of possible matches", () => {
    expect(read(join(WEB, "src", "localprogramlist.tsx"))).toContain("tierLine(strong, possible)");
    expect(copy.POSTED_FREE).not.toMatch(/free to everyone/);
  });

  it("words the meter the same everywhere (M4)", () => {
    expect(copy.showFull(3)).toBe("Show full grant (uses 1 of 5)");
    expect(copy.showFull(1)).toBe("Uses your last full grant this month");
    expect(copy.meterLeft(3, "January 1")).toBe("3 of 5 full grants left this month. More on January 1.");
  });

  it("asks for the model with a plain message and a button", () => {
    expect(copy.NO_MODEL).toBe("Matched by key words only.");
    expect(copy.GET_MODEL).toBe("Strong matches need the full match (67 MB, once)");
  });

  it("starts each status line with a word label", () => {
    for (const line of [copy.PAST_DUE, copy.endsLine("May 1, 2027"), copy.renewsLine("May 1, 2027", false), copy.noChargeLine("Pro"), copy.problem("x"),
      copy.planLine("Pro", "month", 3900, "usd", false)]) {
      expect(line, line).toMatch(/^[A-Z][a-z]+( [a-z]+)?: /);
    }
    expect(copy.CANCELLED).toBe("Payment cancelled. Nothing was charged. Your free account still works.");
    expect(copy.CANCELLED_SIGNED_OUT).toBe("Payment cancelled. Nothing was charged."); // no "free account" for someone with no sign-in
    expect(read(join(WEB, "src", "app.tsx"))).toContain("CANCELLED_SIGNED_OUT");
    expect(copy.renewsLine("May 1, 2027", true)).toBe("Next renewal: May 1, 2027. A plan change you booked starts then.");
  });

  it("reads at about grade 6 to 8", () => {
    // Flesch-Kincaid grade over the copy's own sentences, as a rough local check (the plan asks for grade 6 to 8).
    const syll = (w: string) => Math.max(1, (w.toLowerCase().replace(/e$/, "").match(/[aeiouy]+/g) ?? []).length);
    const text = [copy.SIGNIN_NOTE, copy.VISITOR_LOCK, copy.FREE_LOCK, copy.PAY_HEADING, copy.PAY_LEAD, copy.RENEWAL, copy.CANCEL, copy.END_OF_PLAN,
      copy.CANCELLED, copy.PAID_WAIT, copy.CODE_HELP, copy.CODE_BAD, copy.MISSION_HINT, copy.POST_PRIVACY, copy.MODEL_FAILED].join(" ");
    const sentences = text.split(/[.!?]+\s/).filter(Boolean).length;
    const words = text.split(/\s+/).filter(Boolean);
    const grade = 0.39 * (words.length / sentences) + 11.8 * (words.reduce((s, w) => s + syll(w), 0) / words.length) - 15.59;
    expect(grade).toBeLessThan(9);
    console.log(`Flesch-Kincaid grade of the plan copy: ${grade.toFixed(1)}`);
  });
});

describe("the sign-in code", () => {
  it("keeps only the digits, so a pasted code with dashes or spaces works", () => {
    expect(cleanCode("123-456")).toBe("123456");
    expect(cleanCode(" 123 456 ")).toBe("123456");
    expect(cleanCode("12 3456\n")).toBe("123456");
    expect(cleanCode("abc")).toBe("");
  });

  it("offers a new code after 60 seconds, announced once, and the field takes a one-time code", () => {
    expect(copy.RESEND_AFTER_MS).toBe(60_000);
    expect(copy.RESEND).toBe("Send a new code");
    const src = read(join(WEB, "src", "signin.tsx"));
    expect(src).toContain('autoComplete="one-time-code"');
    expect(src).toContain("window.setTimeout(() => { setCanResend(true); announce(RESEND_NOW); }, RESEND_AFTER_MS)");
    expect(src).toContain("cleanCode(code)");
    expect(copy.CODE_HELP).toMatch(/spam/i);
    expect(copy.CODE_BAD).toBe("That code didn't work. If the code stops working, send a new one.");
    expect(copy.CODE_BAD + copy.CODE_HELP).not.toMatch(/hour|minutes? (long|valid)|expire/i);
  });
});

describe("busy buttons", () => {
  /** Every <button ...> opening tag, read to its closing ">" outside braces, so an arrow function inside a prop can't end it early. */
  const buttonTags = (text: string): string[] => {
    const tags: string[] = [];
    for (let i = text.indexOf("<button"); i >= 0; i = text.indexOf("<button", i + 1)) {
      let depth = 0, j = i;
      for (; j < text.length; j++) {
        const c = text[j];
        if (c === "{") depth++;
        else if (c === "}") depth--;
        else if (c === ">" && depth === 0) break;
      }
      tags.push(text.slice(i, j + 1));
    }
    return tags;
  };
  it("never use the disabled attribute on a button, so keyboard focus stays", () => {
    const bad = buttonTags('<button a={() => 1} disabled={x}>'); // an arrow function inside the tag must not hide it
    expect(bad.length).toBe(1);
    expect(/(^|[\s])disabled=/.test(bad[0])).toBe(true);
    for (const f of srcFiles()) {
      for (const tag of buttonTags(read(f))) expect(/(^|[\s])disabled=/.test(tag), `${f}: ${tag.slice(0, 80)}`).toBe(false);
    }
  });
  it("moves focus to the results when the model button's note goes away", () => {
    const app = read(join(WEB, "src", "app.tsx"));
    const at = app.indexOf("async function getModel()");
    const body = app.slice(at, app.indexOf("loaded) window", at) + 200);
    expect(body).toContain('document.getElementById("results")?.focus()');
    expect(body).toContain("if (loaded)");
  });
});
