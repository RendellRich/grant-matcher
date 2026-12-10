// Grant Matcher serves every state: a new visitor is asked for their state instead of being handed Florida, and no
// message or example points everyone at Florida.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (f: string) => readFileSync(join(__dirname, "..", "src", f), "utf8");
const app = read("app.tsx");
const form = read("form.tsx");
const coverage = read("coverage.tsx");

describe("a new visitor picks their own state", () => {
  it("opens every new visit on the question, with the sample one tap away", () => {
    expect(app).toContain('if (!embedded || startsBlank(window.location.search)) { setExampleKey("blank"); return; }');
    expect(app).toContain('if (!embedded) setExampleKey("blank");');
  });

  it("starts both state boxes on Choose your state and makes a search wait for one", () => {
    expect(app).toMatch(/<select required value=\{stateKnown \? draft\.state : ""\}/);
    expect(app).toContain('<option value="" disabled>Choose your state</option>');
    expect(form).toMatch(/required value=\{p\.stateKnown === false \? "" : draft\.state\}/);
    expect(form).toContain('<option value="" disabled>Choose your state</option>');
    expect(app).toContain('const stateKnown = statePicked || exampleKey !== "blank";');
  });

  it("does not default the coverage note to Florida", () => {
    expect(coverage).not.toMatch(/state \|\| "FL"/);
    expect(app).toContain('<Footer meta={meta} state={stateKnown ? st : ""} />');
  });
});

describe("no copy assumes Florida", () => {
  it("drops the Florida examples and the Florida-only fallback", () => {
    expect(app).not.toContain("Florida is covered today");
    expect(app).not.toMatch(/students in Tampa/);
    expect(form).not.toMatch(/Manatee, Sarasota/);
  });
});
