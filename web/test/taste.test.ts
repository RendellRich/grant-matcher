// "More like this" and "Not for us" (src/taste.ts): kept in this browser only, they reorder and hide, and never touch a score.
import { describe, expect, it } from "vitest";
import {
  arrangeByLikes, isTasteEmpty, LIKE_BOOST, likedRows, likeness, meanVector, NO_TASTE, parseTaste, recordId, tasteNote, TASTE_MAX,
  toggleHide, toggleLike, withoutHidden,
} from "../src/taste";
import type { VectorSet } from "../src/vectors";

const unit = (...x: number[]) => { const n = Math.hypot(...x); return x.map((v) => v / n); };
const set = (rows: Record<string, number[]>): VectorSet => {
  const ids = Object.keys(rows);
  const dim = rows[ids[0]].length;
  return { ids, dim, data: Float32Array.from(ids.flatMap((i) => rows[i])) };
};
const entry = (key: string, score: number) => ({ key, score, tier: score >= 60 ? "Strong" : "Possible" });

describe("what is remembered", () => {
  it("starts empty and ignores anything unreadable", () => {
    expect(parseTaste(null)).toEqual(NO_TASTE);
    expect(parseTaste("not json")).toEqual(NO_TASTE);
    expect(parseTaste("[1,2]")).toEqual(NO_TASTE);
    expect(parseTaste('{"liked":"a","hidden":7}')).toEqual(NO_TASTE);
    expect(isTasteEmpty(NO_TASTE)).toBe(true);
  });

  it("reads keys once each, drops junk, and never lists a key as both liked and hidden", () => {
    const t = parseTaste(JSON.stringify({ liked: ["fed:1", "fed:1", 5, "", "fdn:9"], hidden: ["fed:1", "fl:2", null] }));
    expect(t).toEqual({ liked: ["fed:1", "fdn:9"], hidden: ["fl:2"] });
  });

  it("keeps the newest picks when there are too many", () => {
    const many = Array.from({ length: TASTE_MAX + 25 }, (_, i) => `fed:${i}`);
    const t = parseTaste(JSON.stringify({ liked: many }));
    expect(t.liked).toHaveLength(TASTE_MAX);
    expect(t.liked.at(-1)).toBe(`fed:${TASTE_MAX + 24}`);
    expect(t.liked).not.toContain("fed:0");
  });

  it("round-trips through JSON, which is all the page stores", () => {
    const t = toggleHide(toggleLike(NO_TASTE, "fed:1"), "fdn:2");
    expect(parseTaste(JSON.stringify(t))).toEqual(t);
  });
});

describe("liking and hiding", () => {
  it("likes, and un-likes on a second press", () => {
    const once = toggleLike(NO_TASTE, "fed:1");
    expect(once.liked).toEqual(["fed:1"]);
    expect(toggleLike(once, "fed:1")).toEqual(NO_TASTE);
  });

  it("hides, and brings the entry back on a second press", () => {
    const once = toggleHide(NO_TASTE, "fed:1");
    expect(once.hidden).toEqual(["fed:1"]);
    expect(toggleHide(once, "fed:1")).toEqual(NO_TASTE);
  });

  it("hiding a liked entry drops the like, and liking a hidden one brings it back", () => {
    expect(toggleHide(toggleLike(NO_TASTE, "fed:1"), "fed:1")).toEqual({ liked: [], hidden: ["fed:1"] });
    expect(toggleLike(toggleHide(NO_TASTE, "fed:1"), "fed:1")).toEqual({ liked: ["fed:1"], hidden: [] });
  });

  it("says how many of each, and nothing when there is nothing", () => {
    expect(tasteNote(NO_TASTE)).toBeNull();
    expect(tasteNote({ liked: ["a:1", "a:2"], hidden: ["a:3"] })).toBe("2 liked, 1 hidden");
    expect(tasteNote({ liked: [], hidden: ["a:3"] })).toBe("0 liked, 1 hidden");
  });

  it("takes hidden entries out of a list and counts them", () => {
    const list = [entry("fed:1", 80), entry("fed:2", 70), entry("fed:3", 40)];
    const out = withoutHidden(list, new Set(["fed:2"]));
    expect(out.entries!.map((e) => e.key)).toEqual(["fed:1", "fed:3"]);
    expect(out.hidden).toBe(1);
    expect(withoutHidden(list, new Set()).entries).toBe(list);
    expect(withoutHidden(null, new Set(["fed:2"]))).toEqual({ entries: null, hidden: 0 });
  });

  it("uses no words with a dash in its note", () => {
    expect(tasteNote({ liked: ["a:1"], hidden: [] })).not.toMatch(/[–—]/);
  });
});

describe("ordering around the likes", () => {
  // two clusters: reading (x) and food (y), with records in each
  const feds = set({ a: unit(1, 0.1), b: unit(1, 0.2), c: unit(0.1, 1), d: unit(0.2, 1), e: unit(0.5, 0.5) });

  it("finds a liked entry's row by its key's prefix, in whichever set has it", () => {
    const fdn = set({ "99": unit(0, 1) });
    const rows = likedRows(["fed:a", "fdn:99", "fed:missing", "other:1"], { fed: [feds], fdn: [fdn] });
    expect(rows).toHaveLength(2);
    expect(Array.from(rows[0])).toEqual(Array.from(feds.data.subarray(0, 2)));
    expect(recordId("fed:355824")).toBe("355824");
  });

  it("averages rows to a unit vector, and gives none for none", () => {
    const m = meanVector([[1, 0], [0, 1]])!;
    expect(Math.hypot(...m)).toBeCloseTo(1, 6);
    expect(m[0]).toBeCloseTo(m[1], 6);
    expect(meanVector([])).toBeNull();
    expect(meanVector([[1, 0], [-1, 0]])).toBeNull();
  });

  it("scores the neighbours of a liked entry high and the far ones low, from 0 to 1", () => {
    const like = likeness(feds, meanVector(likedRows(["fed:a"], { fed: [feds] }))!);
    expect([...like.values()].every((v) => v >= 0 && v <= 1)).toBe(true);
    expect(like.get("a")).toBe(1);
    expect(like.get("b")!).toBeGreaterThan(like.get("c")!);
    expect(like.get("d")).toBe(0);
  });

  it("lifts the neighbours of a liked entry above better-scored strangers, without changing any score", () => {
    const like = likeness(feds, meanVector(likedRows(["fed:a"], { fed: [feds] }))!);
    // d (food) scores higher than b (reading), but b is next to the liked a
    const list = [entry("fed:d", 70), entry("fed:b", 62), entry("fed:c", 60)];
    const out = arrangeByLikes(list, like);
    expect(out.map((e) => e.key)).toEqual(["fed:b", "fed:d", "fed:c"]);
    expect(out.map((e) => [e.key, e.score, e.tier])).toEqual(
      [["fed:b", 62, "Strong"], ["fed:d", 70, "Strong"], ["fed:c", 60, "Strong"]]);
    expect(LIKE_BOOST).toBeGreaterThan(0);
  });

  it("leaves the list alone with no likes, and keeps the old order for equal ranks", () => {
    const list = [entry("fed:d", 70), entry("fed:b", 62)];
    expect(arrangeByLikes(list, null)).toBe(list);
    expect(arrangeByLikes(list, new Map())).toBe(list);
    const flat = new Map([["d", 0], ["b", 0]]);
    expect(arrangeByLikes([entry("fed:x", 50), entry("fed:y", 50)], flat).map((e) => e.key)).toEqual(["fed:x", "fed:y"]);
  });

  it("does not mutate the list it was given", () => {
    const like = new Map([["b", 1]]);
    const list = [entry("fed:d", 70), entry("fed:b", 62)];
    const copy = [...list];
    arrangeByLikes(list, like);
    expect(list).toEqual(copy);
  });
});
