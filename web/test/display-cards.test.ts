// Shorter, clearer cards on a phone, with honest owner and price in view: a foundation's card keeps its kind and city on a
// phone and moves the rest into its details; the Local tab folds the rest of the state; a "0 +0" tab isn't drawn; the
// footer names who runs the site; a visitor's lock row says what Pro costs. Most of these read the sources or the vnode
// trees (the tests have no DOM); the checks in a real browser (axe, heights at 390px) are in the PR description.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Entry } from "../src/entries";
import type { Funder, FundersMeta } from "../src/funders";
import { LocalProgramsView } from "../src/localprogramlist";
import { LOCAL_SHORT, LOCAL_TITLE, rankLocalPrograms } from "../src/localprograms";
import {
  COMPARE_PLANS, CONTACT_EMAIL, LOCK_PRICE, OPERATOR, PLAN_SUMMARY, PRICES, PRO_PRICE, FREE_SHOWN, VISITOR_SHOWN, priceLine, priceOf, money,
} from "../src/plancopy";
import { BLANK, type ProfileForm } from "../src/profile";
import { hideEmptyTabs, tabName, type TabRow } from "../src/tabs";
import { Details, EntryView, FitBlock } from "../src/ui";

const src = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const app = src("app.tsx");
const css = src("styles.css");
const phoneCss = css.slice(css.indexOf("@media (max-width: 560px) {\n  .hide-phone"));
const phoneBlock = phoneCss.slice(0, phoneCss.indexOf("\n}\n"));

// ---------- the vnode tree, as in fit.test.ts ----------
type V = { type?: unknown; props?: Record<string, unknown> } | string | number | null | false | undefined | V[];
interface El { tag: string; cls: string; text: string; el: V }
const walk = (n: V, out: El[] = []): El[] => {
  if (Array.isArray(n)) { n.forEach((c) => walk(c, out)); return out; }
  if (n && typeof n === "object" && "props" in n) {
    const kids = n.props?.children as V;
    if (typeof n.type === "string") {
      const text: string[] = [];
      const grab = (k: V) => { if (Array.isArray(k)) k.forEach(grab); else if (typeof k === "string" || typeof k === "number") text.push(String(k)); else if (k && typeof k === "object" && "props" in k) grab(k.props?.children as V); };
      grab(kids);
      out.push({ tag: n.type, cls: String(n.props?.class ?? ""), text: text.join(""), el: n });
    }
    walk(kids, out);
  }
  return out;
};
/** Function components in the tree (not expanded), by name, with their props. */
const parts = (n: V, name: string, out: Record<string, unknown>[] = []): Record<string, unknown>[] => {
  if (Array.isArray(n)) { n.forEach((c) => parts(c, name, out)); return out; }
  if (n && typeof n === "object" && "props" in n) {
    if (typeof n.type === "function" && (n.type as { name: string }).name === name) out.push(n.props ?? {});
    parts(n.props?.children as V, name, out);
  }
  return out;
};
const treeOf = (e: Entry) => EntryView({ e, marked: false, onMark: () => undefined }) as V;
const detailsTree = (e: Entry, dated = false) => Details({ e, rest: [], slim: e.source === "fdn", dated, funder: { name: e.title, ein: "123456789" } }) as V;
const has = (els: El[], tag: string, ...cls: string[]) => els.filter((x) => x.tag === tag && cls.every((c) => x.cls.split(" ").includes(c)));

const card = (extra: Partial<Entry> = {}): Entry => ({
  key: "fdn:123456789", source: "fdn", title: "Bayside Reading Foundation", url: "https://example.org", catalog: "EIN 12-3456789",
  facts: ["Private foundation", "Tampa, FL", "171 grants, $2.1M total", "tax year 2025"], side: "Typical $9k", sideQuiet: true,
  score: 72, tier: "Strong", fits: ["168 of its 171 grants went to FL organizations"], cautions: [], also: [], status: [],
  checked: "Nov 25, 2026", spark: { y: [2022, 2023, 2024], n: [150, 160, 171] }, ...extra,
});
const draw = (e: Entry) => walk(treeOf(e));
const details = (e: Entry, dated = false) => walk(detailsTree(e, dated));

describe("a foundation's card on a phone", () => {
  it("keeps its kind and city in view, and puts the EIN, grant totals, tax year and IRS date in the details", () => {
    const els = draw(card());
    const full = has(els, "p", "facts", "hide-phone");
    const brief = has(els, "p", "facts", "show-phone");
    expect(full).toHaveLength(1);
    expect(full[0].text).toContain("EIN 12-3456789");
    expect(full[0].text).toContain("tax year 2025");
    expect(full[0].text).toContain("IRS data last checked");
    expect(brief).toHaveLength(1);
    expect(brief[0].text).toContain("Private foundation");
    expect(brief[0].text).toContain("Tampa, FL");
    expect(brief[0].text).not.toMatch(/EIN|tax year|grants|checked/);
    const moved = has(details(card()), "div", "phone-only", "moved")[0];
    expect(moved.text).toContain("EIN 12-3456789");
    expect(moved.text).toContain("171 grants, $2.1M total");
    expect(moved.text).toContain("tax year 2025");
    expect(moved.text).toContain("IRS data last checked");
  });

  it("moves the bar chart, the filing notice and the correction link too", () => {
    const e = card({ notice: "From its IRS filing; confirm with the funder.", links: [{ label: "Website", linkText: "example.org", href: "https://example.org" }] });
    const on = treeOf(e), inside = detailsTree(e);
    for (const [name, onCard, inDetails] of [["Figures", "hide-phone", ""], ["FilingNote", "hide-phone", ""], ["CorrectLink", "hide-phone", "phone-only"]] as const) {
      expect(parts(on, name).map((x) => x.cls), `${name} on the card`).toEqual([onCard]);
      expect(parts(inside, name).map((x) => x.cls ?? ""), `${name} in the details`).toEqual([inDetails]);
    }
  });

  it("moves the 'also' notes into the details, and keeps a status line where it is", () => {
    const e = card({ also: ["Past grants use related words for after school"], status: [], fit: { why: [{ text: "Deadline is 40 days away" }], check: [] } });
    const on = draw(e);
    expect(has(on, "li", "also", "hide-phone")).toHaveLength(1);
    expect(has(on, "ul", "why", "hide-phone")).toHaveLength(1); // the list holds nothing else, so the list goes too
    const inside = treeOf(e);
    expect(parts(inside, "Details")[0].phoneAlso).toEqual(e.also);
    expect(has(details({ ...e }), "li", "also")).toHaveLength(0); // Details is given them only through phoneAlso
    const withStatus = draw({ ...e, status: ["Its website says it is open"] });
    expect(has(withStatus, "li", "also", "hide-phone")).toHaveLength(1);
    expect(has(withStatus, "ul", "why", "hide-phone")).toHaveLength(0); // the status line stays in view
    expect(has(withStatus, "li", "also").filter((x) => !x.cls.includes("hide-phone"))).toHaveLength(1); // the status line (its own icon, class "also")
    const inDetails = walk(Details({ e, rest: [], slim: true, dated: false, funder: null, phoneAlso: e.also }) as V);
    expect(has(inDetails, "div", "phone-only", "moved")[0].text).toContain("Past grants use related words for after school");
  });

  it("keeps the score, tier, name, the right-hand figure, the reasons and Can we apply? on the card", () => {
    const e = card({ ready: [{ key: "open", state: "ok", label: "Open to you", note: "ok" }], fit: { why: [{ text: "Deadline is 40 days away" }], check: [] } });
    const els = draw(e);
    for (const c of ["entry-title", "entry-head", "head-score", "why"]) {
      const hit = els.filter((x) => x.cls.split(" ").includes(c));
      expect(hit.length, c).toBeGreaterThan(0);
      expect(hit.every((x) => !x.cls.includes("hide-phone")), c).toBe(true);
    }
    for (const name of ["ScoreRule", "SideFigure", "FitBlock", "ReadyLine"]) expect(parts(treeOf(e), name), name).toHaveLength(1);
  });

  it("leaves other cards whole: a federal card shows all its facts on a phone", () => {
    const els = draw(card({ key: "fed:1", source: "fed", catalog: "ED-1", facts: ["Department of Education"], spark: undefined, checked: undefined }));
    expect(has(els, "p", "facts").map((x) => x.cls)).toEqual(["facts"]);
    expect(has(details(card({ key: "fed:1", source: "fed" })), "div", "phone-only")).toHaveLength(0);
  });

  it("is switched by CSS at 560px: the phone's copies show, the card's own copies go", () => {
    expect(phoneBlock).toMatch(/\.hide-phone \{ display: none; \}/);
    expect(phoneBlock).toMatch(/\.show-phone, \.phone-only \{ display: block; \}/);
    expect(css).toMatch(/\.show-phone, \.phone-only \{ display: none; \}\n@media \(max-width: 560px\) \{\n  \.hide-phone/); // off above 560px
    // the later rule wins over .figs { display: flex }
    expect(css.indexOf(".figs { display: flex")).toBeLessThan(css.indexOf(".hide-phone { display: none; }"));
  });

  it("names each 'Why it fits' group by its heading without making a landmark of each", () => {
    const g = walk(FitBlock({ view: { why: ["a"], check: ["b"] }, id: "f-x" }) as V);
    expect(has(g, "section")).toHaveLength(0);
    expect(has(g, "h4").map((x) => x.text)).toEqual(["Why it fits", "Check first"]);
  });
});

describe("the preview list's skip link", () => {
  it("is drawn only where its target is: a preview has no list end", () => {
    const ui = src("ui.tsx");
    expect(ui).toContain("{p.preview ? null : <a class=\"skip\" href={`#${p.name}-end`}>");
    expect(ui).toContain("{p.preview ? null : <div class=\"list-end\">");
    expect(ui).toContain("<p id={`${p.name}-end`}");
  });
});

describe("the Local tab", () => {
  const funder = (name: string, county: string): Funder => ({ id: name, name, level: "City", kind: "City government", counties: [county], area: `${county} County`, programs: { CDBG: 1_000_000 } });
  const rows = [funder("Rivertown", "Sample"), funder("Elsewhere", "Other")];
  const counties = { Sample: ["Rivertown"], Other: ["Elsewhere"] };
  const info: FundersMeta = { states: ["FL"], fiscal_year: "2026", census_year: "2026", hud_page: "x", hud_as_of: "2026-08-03", census_page: "y", census_as_of: "2026-08-13" };
  const form = (cities: string): ProfileForm => ({ ...BLANK, mission: "Free tutoring for children", cities });
  const view = (cities: string) => walk(LocalProgramsView({ list: rankLocalPrograms(rows, form(cities), counties), info, state: "FL", stateName: "Florida" }) as V);

  it("folds the rest of the state behind a closed disclosure when none is in the places listed", () => {
    const els = view("");
    const fold = has(els, "details", "elsewhere-fold");
    expect(fold).toHaveLength(1);
    expect(fold[0].el && (fold[0].el as { props: Record<string, unknown> }).props.open).toBeUndefined(); // closed
    expect(has(els, "summary")[0].text).toBe("Elsewhere in your state (2)");
    expect(has(els, "h3", "elsewhere")).toHaveLength(0);
  });

  it("keeps the plain heading and list when some governments are counted", () => {
    const els = view("Sample");
    expect(has(els, "details", "elsewhere-fold")).toHaveLength(0);
    expect(has(els, "h3", "elsewhere")[0].text).toBe("Elsewhere in your state");
  });

  it("has an h2 before its first h3, with a city and without, so the heading levels never skip", () => {
    for (const cities of ["Sample", ""]) {
      const heads = walk(LocalProgramsView({ list: rankLocalPrograms(rows, form(cities), counties), info, state: "FL", stateName: "Florida" }) as V)
        .filter((x) => /^h[1-6]$/.test(x.tag)).map((x) => x.tag);
      expect(heads[0], cities || "no city").toBe("h2");
      expect(heads.slice(1).every((h) => h === "h3")).toBe(true);
    }
  });
});

describe("tabs that read 0 +0", () => {
  const t = (k: string, c: number | null): TabRow => [k, k, c, c === null ? null : 0];
  it("are not drawn, except Shortlist and Local", () => {
    expect(hideEmptyTabs([t("fed", 12), t("fdn", 0), t("fl", 0), t("loc", 0), t("shortlist", 0)]).map(([k]) => k)).toEqual(["fed", "loc", "shortlist"]);
  });
  it("keep a tab whose list is still being read, and every tab when no source has a match", () => {
    expect(hideEmptyTabs([t("fed", 3), t("fdn", null), t("shortlist", 0)]).map(([k]) => k)).toEqual(["fed", "fdn", "shortlist"]);
    expect(hideEmptyTabs([t("fed", 0), t("fdn", 0), t("shortlist", 0)]).map(([k]) => k)).toEqual(["fed", "fdn", "shortlist"]);
  });
  it("is what the page draws, and a selected tab that was hidden gives way to the first", () => {
    expect(app).toContain("const tabs = hideEmptyTabs(allTabs);");
    expect(app).toContain("const onTab = tab && tabs.some(([k]) => k === tab) ? tab : tabs[0]?.[0] || \"\";");
  });
});

describe("tab words", () => {
  it("says 'Taking applications' on a phone, not 'Accepting'", () => {
    expect(app).toContain('acc: "Taking applications"');
    expect(app).not.toContain('acc: "Accepting"');
  });

  // The words drawn on a tab: the long label above 560px, the short one on a phone (app.tsx shortName and nouns).
  const short = Object.fromEntries([...app.match(/\{ fdn: [^}]*\}/)![0].matchAll(/(\w+): "([^"]+)"/g)].map((m) => [m[1], m[2]]));
  const long = (k: string) => app.match(new RegExp(String.raw`\n  ${k}: \["([^"]+)"`))![1];
  const drawn: [string, string, string][] = [
    ["fdn", long("fdn"), short.fdn], ["acc", long("acc"), short.acc], ["fed", long("fed"), short.fed],
    ["fl", "Florida programs", "Florida"], ["loc", LOCAL_TITLE, LOCAL_SHORT], ["shortlist", "Shortlist", short.shortlist],
  ];
  it("puts every word drawn on a tab, at either width, inside its accessible name", () => {
    for (const [k, label, shortLabel] of drawn) {
      const name = tabName([k, label, 6, k === "shortlist" ? null : 6]).toLowerCase();
      expect(name, `${k} long`).toContain(label.toLowerCase());
      expect(name, `${k} short`).toContain(shortLabel.toLowerCase());
    }
    expect(tabName(["acc", long("acc"), 94, 6])).toBe("Foundations taking applications, 6 strong, 88 more worth a look");
    expect(tabName(["acc", long("acc"), null, null])).toBe("Foundations taking applications"); // a list still being read
    expect(tabName(["shortlist", "Shortlist", 3, null])).toBe("Shortlist, 3");
  });
  it("names the tab in the page with that same function, and hides the drawn counts, which the name already says", () => {
    expect(app).toContain("aria-label={tabName([k, label, c, sc])}");
    expect(app.match(/class="tab-count" aria-hidden="true"/g)).toHaveLength(2);
    // The counts are CSS content from data-n, not text in the button, so the button's text is just its label (axe label-content-name-mismatch).
    expect(app).not.toMatch(/class="tab-(count|strong|poss)"[^>]*>\{/);
    expect(app.match(/class="tab-(count|strong|poss)"[^>]* data-n=\{/g)).toHaveLength(3);
    expect(css).toContain(".tab-count[data-n]::before, .tab-strong::before { content: attr(data-n); }");
    expect(css).toContain('.tab-poss::before { content: "+" attr(data-n); }');
    expect(long("acc")).toBe("Foundations taking applications");
  });
});

describe("who runs it, in the footer", () => {
  it("is one line, the same one the emails end with", () => {
    expect(OPERATOR).toBe("Grant Matcher by Solutions by Rich LLC");
    expect(CONTACT_EMAIL).toBe("ren@solutionsbyrich.com");
    for (const f of ["server/digest.ts", "server/monthly.ts", "server/reminder-email.ts"]) expect(src(f), f).toContain(`${OPERATOR} &middot; ${CONTACT_EMAIL}`);
    const footer = app.slice(app.indexOf("function Footer("));
    const line = footer.match(/<p class="operator">[^\n]*<\/p>/)![0];
    expect(line).toContain("{OPERATOR}");
    expect(line).toContain("mailto:${CONTACT_EMAIL}");
    expect(footer.slice(0, footer.indexOf("\n}\n"))).toContain(line);
  });
});

describe("a visitor's lock row", () => {
  it("names Pro's price from PRICES, with no number typed into the sentence", () => {
    const month = priceOf("pro", "month")!, year = priceOf("pro", "year")!;
    expect(PRO_PRICE).toBe(`${priceLine(month)} or ${priceLine(year)}`);
    expect(LOCK_PRICE).toBe(`Pro shows every match: ${PRO_PRICE}.`);
    for (const o of PRICES.filter((x) => x.plan === "pro")) expect(LOCK_PRICE).toContain(money(o.cents));
    const copy = src("plancopy.ts");
    expect(copy.slice(copy.indexOf("export const LOCK_PRICE"), copy.indexOf("export const PLAN_SUMMARY"))).not.toMatch(/\$\d/);
  });

  it("carries the Compare plans link beside the account buttons", () => {
    const lock = app.slice(app.indexOf("function lockCard("), app.indexOf("function loading("));
    const visitor = lock.slice(lock.indexOf('pv!.reason === "visitor"'), lock.indexOf(") : ("));
    expect(visitor).toContain("<p>{LOCK_PRICE}</p>");
    expect(visitor).toContain('href="#/plans"');
    expect(visitor).toContain("{COMPARE_PLANS}");
    expect(COMPARE_PLANS).toBe("Compare plans");
  });
});

describe("the Plans page on a phone", () => {
  it("opens with three lines, from the same prices and limits as the table", () => {
    expect(PLAN_SUMMARY).toHaveLength(3);
    expect(PLAN_SUMMARY[0]).toContain(`${VISITOR_SHOWN} best matches`);
    expect(PLAN_SUMMARY[1]).toContain(`${FREE_SHOWN} best matches in each list`);
    expect(PLAN_SUMMARY[2]).toBe(`Pro: every match, ${PRO_PRICE}.`);
    const view = src("plansview.tsx");
    expect(view.indexOf('<ul class="plan-summary phone-only">')).toBeLessThan(view.indexOf('<div class="table-wrap plans-wrap">'));
    expect(PLAN_SUMMARY.join(" ")).not.toContain(String.fromCharCode(0x2014));
  });
});

describe("the funders to approach, on a page with many of them", () => {
  const list = src("prospectlist.tsx");
  it("makes no region of a card's inner groups, so no landmark name repeats down the list", () => {
    const sections = list.match(/<section[^>]*>/g)!;
    expect(sections).toHaveLength(2); // the one section of each view, "Funders to approach"
    expect(sections.every((x) => x.includes('class="prospects" aria-labelledby="prospects-h"'))).toBe(true);
    expect(list.match(/<div class="pgroup">/g)).toHaveLength(4);
    for (const h of ["Giving history", "How to approach", "Organizations like yours it funded"]) expect(list, h).toContain(`>${h}</h4>`); // each still has its heading
    expect(css).toContain(".prospect .pgroup + .pgroup { margin-top: .25rem; }");
  });
});
