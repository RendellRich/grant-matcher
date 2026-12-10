import { describe, expect, it } from "vitest";
import { startsBlank } from "../src/startlink";
import { ASK_LEDE } from "../src/plancopy";

describe("startsBlank", () => {
  it("is true for ?start with or without a value", () => {
    expect(startsBlank("?start")).toBe(true);
    expect(startsBlank("?start=1")).toBe(true);
    expect(startsBlank("?utm_source=email&start")).toBe(true);
  });

  it("is false without the start parameter", () => {
    expect(startsBlank("")).toBe(false);
    expect(startsBlank("?embed=1")).toBe(false);
    expect(startsBlank("?starter=1")).toBe(false);
  });
});

describe("ASK_LEDE", () => {
  it("says the tool is nationwide, not tied to one state", () => {
    expect(ASK_LEDE).toMatch(/every state/);
    expect(ASK_LEDE).not.toMatch(/Florida/);
  });
});
