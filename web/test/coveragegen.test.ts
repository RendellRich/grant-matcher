// The one coverage generator: meta.json and coverage.json in, the page's top line, "What we cover in [state]" and the
// Plans view's counts out. Paused and thin states are named plainly.
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { gunzipSync } from "node:zlib";
import { coverageFacts, coverSentences, heroLine, programPool, totalsLine } from "../src/coveragegen";
import { BLANK } from "../src/profile";
import { toProfile } from "../src/rank";
import { ELIGIBILITY_UNSTATED, scoreFlorida, type FloridaRec } from "../src/score";
import type { Coverage, Meta } from "../src/data";

// web/test-data is made by grantmatch/export_web.py and is not in git, so the tests that read it skip when it is missing.
const DIR = new URL("../test-data/", import.meta.url);
const have = existsSync(new URL("meta.json", DIR)) && existsSync(new URL("coverage.json", DIR));
const load = <T>(name: string) => (have ? (JSON.parse(readFileSync(new URL(name, DIR), "utf8")) as T) : (null as T));
const meta = load<Meta>("meta.json");
const cov = load<Coverage>("coverage.json");

// One pinned list, read by grantmatch/export_web.py counted() as well (tests/test_top_line_counts.py).
describe("the program count", () => {
  const pinned = JSON.parse(readFileSync(new URL("../../tests/fixtures/program-pool.json", import.meta.url), "utf8")) as
    { rows: { id: string; nonprofit_eligible: boolean; earmark: boolean; applicant_types?: string; counts: boolean }[]; expected: number };
  it("follows the pinned fixture, row by row, so the Python copy cannot drift", () => {
    expect(programPool(pinned.rows)).toBe(pinned.expected);
    for (const r of pinned.rows) expect(programPool([r]), r.id).toBe(r.counts ? 1 : 0);
  });
  it("calls a list that never says who may apply by that, not open to nonprofits", () => {
    const nj = Array.from({ length: 29 }, () => ({ nonprofit_eligible: true, earmark: false, applicant_types: "Who may apply isn't stated on the state's listing; read the notice" }));
    expect(programPool(nj)).toBe(0);
    const m: Meta = { states: ["NJ"], programs: { NJ: { file: "programs-NJ", source: "x", count: 0 } } };
    expect(heroLine(coverageFacts(m, "NJ"))).toBe("Federal grants, New Jersey foundations and programs that don't say who may apply.");
  });
});

describe("the top line", () => {
  it("names the foundations and the programs it counts, with a date for each source", () => {
    const m: Meta = { states: ["OH"], federal: "2026-11-13T12:23+00:00", programs: { OH: { file: "programs-OH", source: "x", count: 87, updated: "2026-11-19T05:00+00:00" } } };
    expect(heroLine(coverageFacts(m, "OH"))).toBe("Federal grants, Ohio foundations and 87 programs open to nonprofits. Federal grants checked Nov 13, 2026; Ohio programs checked Nov 19, 2026.");
  });
  it("never lets one source's newer date stand for the other", () => {
    const m: Meta = { states: ["CA"], federal: "2026-11-13T12:23+00:00", programs: { CA: { file: "programs-CA", source: "x", count: 40, updated: "2026-11-19T12:00+00:00" } } };
    const f = coverageFacts(m, "CA");
    expect([f.federalChecked, f.programsChecked]).toEqual(["Nov 13, 2026", "Nov 19, 2026"]);
    const line = heroLine(f);
    expect(line).toContain("Federal grants checked Nov 13, 2026");
    expect(line).not.toMatch(/checked Nov 19, 2026;|Federal grants checked Nov 19/);
    expect(line).toContain("California programs checked Nov 19, 2026");
  });
  it("says a held Florida catalog leaves county, city and agency programs", () => {
    const m: Meta = { states: ["FL"], florida: "held", florida_count: 214, florida_updated: "2026-11-29T12:00+00:00", florida_held: { why: "off the site", since: "2026-11-29" }, federal: "2026-11-13T12:23+00:00" };
    expect(heroLine(coverageFacts(m, "FL"))).toBe("Federal grants, Florida foundations and 214 county, city and agency programs. Federal grants checked Nov 13, 2026; Florida programs checked Nov 29, 2026.");
  });
  it("names a thin state and a paused one plainly", () => {
    const thin: Meta = { states: ["KS"], federal: "2026-11-13T12:23+00:00" };
    expect(heroLine(coverageFacts(thin, "KS"))).toBe("Federal grants and Kansas foundations. Federal grants checked Nov 13, 2026. There is no Kansas state catalog yet.");
    const paused: Meta = { states: ["IL"], programs: { IL: { file: "programs-IL", source: "x", count: 9, paused: "while the state fixes its list" } } };
    expect(heroLine(coverageFacts(paused, "IL"))).toMatch(/Reading Illinois's state list is paused\.$/);
    const local: Meta = { states: ["GA"], programs: { GA: { file: "programs-GA", source: "x", local_only: true, local: true, count: 6 } } };
    expect(heroLine(coverageFacts(local, "GA"))).toContain("6 county and city programs");
  });
});

// The Florida tab counts what scoreFlorida ranks: open to nonprofits and not an earmark. The top line says that number.
const florida = new URL("florida.json.gz", DIR);
describe.skipIf(!have || !existsSync(florida))("the count agrees with the Florida tab, on the test data", () => {
  it("is the programs the tab ranks that say who may apply, not every program in the file", () => {
    const records = (JSON.parse(gunzipSync(readFileSync(florida)).toString("utf8")) as { records: FloridaRec[] }).records;
    const ranked = scoreFlorida(records, toProfile({ ...BLANK, mission: "youth reading" }), null).length;
    const unstated = scoreFlorida(records.filter((r) => ELIGIBILITY_UNSTATED.test(r.applicant_types ?? "")), toProfile({ ...BLANK, mission: "youth reading" }), null).length;
    expect(programPool(records) + unstated).toBe(ranked);
    expect(ranked).toBeLessThan(records.length);
    // the tab's own tally: open state programs, plus the hand-kept ones with their own windows
    const stateOpen = records.filter((r) => !r.level && r.nonprofit_eligible && !r.earmark).length;
    const handKept = records.filter((r) => r.level && r.nonprofit_eligible && !r.earmark).length;
    expect(stateOpen + handKept).toBe(ranked);
    expect(programPool(records)).toBeLessThanOrEqual(stateOpen + handKept);
    expect(heroLine(coverageFacts({ ...meta, florida: "2026-2027", florida_count: programPool(records) }, "FL"))).toContain(`${programPool(records).toLocaleString("en-US")} programs open to nonprofits`);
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

describe("the totals line", () => {
  it("counts only states with programs the page counts", () => {
    const m: Meta = { states: [], florida: "2026-2027", florida_count: 247, programs: {
      OH: { file: "programs-OH", source: "x", count: 87 }, NJ: { file: "programs-NJ", source: "x", count: 0 }, DC: { file: "programs-DC", source: "x", count: 0 },
      CA: { file: "programs-CA", source: "x" } } }; // CA: an older export with no count
    expect(totalsLine(m, null)).toBe("Pro and Consultant open every match: federal grants, foundations in every state, and programs in 3 states.");
  });
});
