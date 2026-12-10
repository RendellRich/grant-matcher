// The first visit below the band: how it works, what it searches, the plans (visitors and Free accounts only) and who
// makes it, with the Grants.gov notice word for word. Prices come from PRICES, never typed into the copy.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FREE_SHOWN, money, PLAN_CARDS, PRICES, priceLine, PRO_PRICE, WHO_RUNS_IT } from "../src/plancopy";

const app = readFileSync(join(__dirname, "..", "src", "app.tsx"), "utf8");

describe("the first-visit sections", () => {
  it("has the four sections in order", () => {
    const order = ['<h2 id="how-h">How it works</h2>', '<h2 id="what-h">What we search</h2>', '<h2 id="plans-h">Plans</h2>', '<h2 id="who-h">Who runs Grant Matcher</h2>'];
    const at = order.map((h) => app.indexOf(h));
    expect(at.every((n) => n > 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  it("keeps the Grants.gov notice in Who runs it and in the footer", () => {
    const who = app.slice(app.indexOf('<h2 id="who-h">'), app.indexOf("</section>", app.indexOf('<h2 id="who-h">')));
    expect(who).toContain("{NOTICE}");
    const footer = app.slice(app.indexOf("function Footer("));
    expect(footer).toContain("<p>{NOTICE}</p>");
  });

  it("shows the plans only to visitors and Free accounts", () => {
    expect(app).toContain('plans={!(isPaid(plan) || (email !== null && paidFor === email))}');
  });

  it("builds every price from PRICES and FREE_SHOWN", () => {
    expect(PLAN_CARDS.map((c) => c.name)).toEqual(["Free", "Pro", "Consultant"]);
    expect(PLAN_CARDS[0].price).toBe(money(0));
    expect(PLAN_CARDS[0].line).toContain(`${FREE_SHOWN} best matches`);
    expect(PLAN_CARDS[1].price).toBe(PRO_PRICE);
    expect(PLAN_CARDS[2].price).toBe(priceLine(PRICES.find((p) => p.plan === "consultant")!));
  });

  it("says who makes it, plainly, with no em dash", () => {
    expect(WHO_RUNS_IT).toContain("Solutions by Rich LLC");
    expect(WHO_RUNS_IT).not.toMatch(/—/);
  });
});
