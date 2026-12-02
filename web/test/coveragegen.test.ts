// The one coverage generator: meta.json and coverage.json in, the page's top line, "What we cover in [state]" and the
// Plans view's counts out. Paused and thin states are named plainly.
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { coverageFacts, coverSentences, heroLine, totalsLine } from "../src/coveragegen";
import type { Coverage, Meta } from "../src/data";

// web/test-data is made by grantmatch/export_web.py and is not in git, so the tests that read it skip when it is missing.
const DIR = new URL("../test-data/", import.meta.url);
const have = existsSync(new URL("meta.json", DIR)) && existsSync(new URL("coverage.json", DIR));
const load = <T>(name: string) => (have ? (JSON.parse(readFileSync(new URL(name, DIR), "utf8")) as T) : (null as T));
const meta = load<Meta>("meta.json");
const cov = load<Coverage>("coverage.json");

describe("the top line", () => {
  it("names the foundations and the state programs with their date", () => {
    const m: Meta = { states: ["OH"], federal: "2026-11-13T12:23+00:00", programs: { OH: { file: "programs-OH", source: "x", count: 87, updated: "2026-11-12T05:00+00:00" } } };
    expect(heroLine(coverageFacts(m, "OH"))).toBe("Federal grants, Ohio foundations and 87 state programs, checked Nov 13, 2026.");
  });
  it("says a held Florida catalog leaves county, city and agency programs", () => {
    const m: Meta = { states: ["FL"], florida: "held", florida_count: 214, florida_held: { why: "off the site", since: "2026-11-29" }, federal: "2026-11-13T12:23+00:00" };
    expect(heroLine(coverageFacts(m, "FL"))).toBe("Federal grants, Florida foundations and 214 county, city and agency programs, checked Nov 13, 2026.");
  });
  it("names a thin state and a paused one plainly", () => {
    const thin: Meta = { states: ["KS"], federal: "2026-11-13T12:23+00:00" };
    expect(heroLine(coverageFacts(thin, "KS"))).toBe("Federal grants and Kansas foundations, checked Nov 13, 2026. There is no Kansas state catalog yet.");
    const paused: Meta = { states: ["IL"], programs: { IL: { file: "programs-IL", source: "x", count: 9, paused: "while the state fixes its list" } } };
    expect(heroLine(coverageFacts(paused, "IL"))).toMatch(/Reading Illinois's state list is paused\.$/);
    const local: Meta = { states: ["GA"], programs: { GA: { file: "programs-GA", source: "x", local_only: true, local: true, count: 6 } } };
    expect(heroLine(coverageFacts(local, "GA"))).toContain("6 county and city programs");
  });
});

describe.skipIf(!have)("what we cover in a state, on the test data", () => {
  it("adds the foundation counts once coverage.json is read", () => {
    const f = coverageFacts(meta, "FL");
    expect(coverSentences(f, null).join(" ")).not.toMatch(/e-filed/);
    const lines = coverSentences(f, cov);
    expect(lines[0]).toMatch(/^Federal grants/);
    expect(lines.join(" ")).toMatch(/Florida foundations: [\d,]+ of the [\d,]+ private foundations that e-filed are listed/);
  });
  it("says so when a state has no programs or no foundation file", () => {
    expect(coverSentences(coverageFacts({ states: [] }, "KS"), null).join(" ")).toMatch(/no Kansas foundation file yet.*no state catalog yet/);
  });
  it("totals what a paid plan opens", () => {
    expect(totalsLine(meta, cov)).toMatch(/^Pro and Consultant open every match: federal grants, [\d,]+ foundations in \d+ states and territories, and programs in \d+ states\.$/);
  });
});
