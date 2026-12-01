// The plain search box above the results (src/search.ts): words from a title, funder or description filter the
// matches on screen and put the best answers first.
import { describe, expect, it } from "vitest";
import { isNarrowed, narrow, NO_NARROW, type Entry } from "../src/entries";
import { relevance, searchCount, searchOrder, searchWords } from "../src/search";

// As the scorer builds them, a federal entry's first fact is its agency (entries.ts federalEntry).
const e = (key: string, extra: Partial<Entry>): Entry => ({
  key, source: "fed", title: key, url: "", catalog: "", facts: extra.agency ? [extra.agency] : [], side: "", score: 50, tier: "Possible",
  fits: [], cautions: [], also: [], status: [], ...extra,
});

const rows = [
  e("fed:1", { title: "Youth tutoring grants", agency: "Department of Education", summary: "Supports reading help after school." }),
  e("fed:2", { title: "Rural broadband", agency: "Reading Is Fundamental Agency", summary: "Fiber for counties." }),
  e("fed:3", { title: "Reading and literacy partnerships", agency: "Library Office", summary: "Reading programs." }),
  e("fed:4", { title: "Disaster relief", agency: "FEMA", summary: "Storm recovery.", facts: ["FEMA", "Mentions reading rooms"] }),
];

describe("words typed", () => {
  it("are lower case, split on spaces, and counted once", () => {
    expect(searchWords("  Reading  READING after-school ")).toEqual(["reading", "after-school"]);
    expect(searchWords('"reading help"')).toEqual(["reading", "help"]);
    expect(searchWords("   ")).toEqual([]);
  });
});

describe("relevance", () => {
  it("counts a title above a funder, a funder above the description, and the description above the rest", () => {
    const w = ["reading"];
    const [, funder, title, rest] = [rows[0], rows[1], rows[2], rows[3]].map((r) => relevance(r, w));
    expect(title).toBeGreaterThan(funder);
    expect(funder).toBeGreaterThan(relevance(rows[0], w)); // the description of row 1
    expect(relevance(rows[0], w)).toBeGreaterThan(rest);
    expect(rest).toBeGreaterThan(0);
  });

  it("is 0 when nothing was typed or the word is nowhere", () => {
    expect(relevance(rows[0], [])).toBe(0);
    expect(relevance(rows[0], ["zebra"])).toBe(0);
  });

  it("likes the words together in the title", () => {
    const together = e("fed:a", { title: "After school reading" });
    const apart = e("fed:b", { title: "Reading in the school after hours" });
    expect(relevance(together, ["after", "school"])).toBeGreaterThan(relevance(apart, ["after", "school"]));
  });
});

describe("filtering and sorting the matches on screen", () => {
  const found = (q: string) => searchOrder(narrow(rows, { ...NO_NARROW, q }), q).map((r) => r.key);

  it("keeps only entries with every word, best answer first", () => {
    expect(found("reading")).toEqual(["fed:3", "fed:2", "fed:1", "fed:4"]);
    expect(found("reading help")).toEqual(["fed:1"]);
    expect(found("storm")).toEqual(["fed:4"]);
    expect(found('"reading help"')).toEqual(["fed:1"]);
  });

  it("finds a funder as well as a title or description", () => {
    expect(found("fema")).toEqual(["fed:4"]);
    expect(found("education")).toEqual(["fed:1"]);
  });

  it("gives back the same list when nothing is typed, and none when nothing matches", () => {
    expect(searchOrder(rows, "")).toBe(rows);
    expect(searchOrder(rows, "   ")).toBe(rows);
    expect(found("zebra")).toEqual([]);
  });

  it("is only a view: the entries and their scores are untouched", () => {
    const before = JSON.stringify(rows);
    searchOrder(narrow(rows, { ...NO_NARROW, q: "reading" }), "reading");
    expect(JSON.stringify(rows)).toBe(before);
    expect(isNarrowed({ ...NO_NARROW, q: "reading" })).toBe(true);
    expect(isNarrowed({ ...NO_NARROW, q: "  " })).toBe(false);
  });

  it("keeps ties in the order they came in", () => {
    const same = [e("fed:x", { title: "Alpha reading" }), e("fed:y", { title: "Beta reading" })];
    expect(searchOrder(same, "reading").map((r) => r.key)).toEqual(["fed:x", "fed:y"]);
  });
});

describe("the count line", () => {
  it("says how many matched, and what to try when none did", () => {
    expect(searchCount("reading", 3)).toBe('3 matches for "reading".');
    expect(searchCount("  reading ", 1)).toBe('1 match for "reading".');
    expect(searchCount("zebra", 0)).toBe('No matches for "zebra". Try fewer or different words.');
    expect(searchCount("", 0)).toBe("");
    expect(searchCount("1234", 1200)).toBe('1,200 matches for "1234".');
  });

  it("uses no dash words", () => {
    expect(searchCount("x", 0)).not.toMatch(/[–—]/);
  });
});
