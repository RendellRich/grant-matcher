// Florida's state catalog is held off the site until the Department of Financial Services gives written
// permission (grantmatch/states.py, 2026-11-30). The Florida tab and the coverage text say so and count what remains.
import { describe, expect, it } from "vitest";
import { floridaHeldTally } from "../src/data";
import { stateSource } from "../src/coverage";
import type { Meta } from "../src/data";

const held = { why: "off the site until the Florida Department of Financial Services gives written permission", since: "2026-11-30" };
const meta = { states: ["FL"], florida: "held", florida_held: held } as Meta;

describe("Florida's held state catalog", () => {
  it("says the catalog is off and counts the programs that remain", () => {
    const line = floridaHeldTally(39, held);
    expect(line).toContain("off the site until the Florida Department of Financial Services gives written permission");
    expect(line).toContain("held since 2026-11-30");
    expect(line).toContain("39 programs remain");
    expect(line).not.toMatch(/fiscal year|open to nonprofits|—/);
    expect(floridaHeldTally(1, held)).toContain("1 program remains");
  });

  it("changes Florida's source text on the coverage page only while it is held", () => {
    expect(stateSource("FL", meta)).toContain("held since 2026-11-30");
    expect(stateSource("FL", meta)).toContain("entered by hand");
    expect(stateSource("FL", { states: ["FL"] } as Meta)).toContain("Catalog of State Financial Assistance, and state agency calls");
    expect(stateSource("CA", meta)).toContain("California Grants Portal");
  });
});
