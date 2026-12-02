// The stale-data guard (src/server/stale-guard.ts): what is dropped before an email is built, the date correction, the
// logged counts. Everything is a fixture; the clock and the export are passed in, so nothing reads a network.
import { describe, expect, it, vi } from "vitest";
import { BLANK } from "../src/profile";
import { digestEmail } from "../src/server/digest";
import { reminderEmail, type ReminderAccount } from "../src/server/reminder-email";
import {
  addCounts, currentOf, emptyCounts, emptyProblem, freshChecked, guard, guardReminders, logCounts, lookupForKeys, lookupFrom, lookupFromSources, type Files, type Meta,
} from "../src/server/stale-guard";
import type { Entry } from "../src/entries";
import type { RankSources } from "../src/rank";

const now = new Date("2026-12-02T15:00:00Z"); // Wednesday December 2 in New York

const fed = (id: string, over: Record<string, unknown> = {}) => ({
  id, status: "posted", close_date: "2026-12-20", _checked: "2026-12-01T10:00:00Z", _link: "ok", ...over,
});
const call = (id: string, over: Record<string, unknown> = {}) => ({ id, status: "active", closes: "2026-12-20", _checked: "2026-12-01", ...over });
const lookup = lookupFrom({
  fed: [fed("1"), fed("moved", { close_date: "2026-12-09" }), fed("dead", { _link: "dead" }), fed("closed", { close_date: "2026-12-01" }),
    fed("old", { _checked: "2026-11-27" }), fed("nodate", { _checked: undefined }), fed("forecast", { status: "forecasted", close_date: "2026-12-09" })],
  fl: [call("ca-1"), call("local-tx-a", { level: "county", _checked: "2026-10-10" }), call("local-tx-b", { level: "county", _checked: "2026-08-01" })],
  fdn: [{ ein: "111", _checked: "2026-11-01" }, { ein: "222", _checked: "2026-09-01" }],
}, now);
const item = (key: string, due = "2026-12-20", over = {}) => ({ key, due, ...over });

describe("what the export says about a record", () => {
  it("reads a firm date, and never an estimate", () => {
    expect(currentOf("fed:1", fed("1"), now)).toMatchObject({ close: "2026-12-20", dead: false, checked: "2026-12-01", oldAfter: 3, source: "Grants.gov" });
    expect(currentOf("fed:f", fed("f", { status: "forecasted" }), now).close).toBeNull();
    expect(currentOf("fed:f", fed("f", { close_date: "2099-01-01" }), now).close).toBeNull(); // a placeholder
    expect(currentOf("fl:ca-1", call("ca-1"), now)).toMatchObject({ close: "2026-12-20", oldAfter: 3 });
  });
  it("never takes a date from a 990 filing: a foundation has none", () => {
    const c = currentOf("fdn:111", { ein: "111", _checked: "2026-11-01", filingClose: 1798000000000, deadline: "2026-12-30" }, now);
    expect(c.close).toBeNull();
    expect(c.oldAfter).toBe(45);
  });
  it("uses the limit for the kind of source, or the record's own", () => {
    expect(currentOf("fl:local-tx-a", { level: "county" }, now).oldAfter).toBe(90);
    expect(currentOf("fl:12345", { csfa: "1" }, now).oldAfter).toBe(10);
    expect(currentOf("fl:ca-1", { status: "active", _old_after: 5 }, now).oldAfter).toBe(5);
  });
  it("gives a state call the limit of its state's refresh: 3, 10 or 14 days (docs/freshness.md)", () => {
    const limit = (code: string) => currentOf(`fl:${code}-x1`, { status: "active" }, now).oldAfter;
    expect(["ca", "il", "ia", "oh"].map(limit)).toEqual([3, 3, 3, 3]);
    expect(["wv", "nj"].map(limit)).toEqual([10, 10]);
    expect(["ny", "dc", "mn", "ar", "ky", "md", "mo", "mt", "wy"].map(limit)).toEqual(Array(9).fill(14));
    expect(currentOf("fl:local-tx-a", { status: "active", level: "county" }, now).oldAfter).toBe(90); // hand-kept, whatever its state
  });
  it("drops a daily state's call after 3 days, and keeps a weekly or slower one inside its limit", () => {
    const l = lookupFrom({ fl: [call("ca-1", { _checked: "2026-11-28" }), call("nj-1", { _checked: "2026-11-28" }), call("ny-1", { _checked: "2026-11-20" })] }, now);
    const g = guard([item("fl:ca-1"), item("fl:nj-1"), item("fl:ny-1")], l, now);
    expect(g.dropped.map((d) => d.item.key)).toEqual(["fl:ca-1"]); // 4 days old with limit 3; 4 days with limit 10; 12 days with limit 14
  });
  it("tells a record that is gone from a source that wasn't loaded", () => {
    expect(lookup("fed:nope")).toBeNull();
    expect(lookupFrom({ fed: [] }, now)("fdn:111")).toBeUndefined();
    expect(lookupFrom({}, now)("fed:1")).toBeUndefined();
  });
});

describe("a record merged into another (_also)", () => {
  const also = (...k: string[]) => ({ _also: k.map((x) => ({ s: "Grants.gov forecast", k: x })) });
  const merged = lookupFrom({
    fed: [fed("10", { close_date: "2026-12-20", ...also("fed:9", "fed:8") }), fed("20", { close_date: "2026-12-01", ...also("fed:19") }),
      fed("30", { _link: "dead", ...also("fed:29") }), fed("40", { status: "forecasted", close_date: "2026-12-30", ...also("fed:39") })],
    fl: [call("ca-1", { ...also("st:ca-0") }), call("fl-7", { ...also("fl:fl-6") })],
  }, now);

  it("answers a forecast's key with the posting it was merged into", () => {
    expect(merged("fed:9")).toMatchObject({ close: "2026-12-20", dead: false, checked: "2026-12-01", source: "Grants.gov" });
    expect(merged("fed:8")).toEqual(merged("fed:10")); // a cluster can name several
    expect(guard([item("fed:9", "2026-12-20")], merged, now).counts).toMatchObject({ kept: 1, dropped: { unlisted: 0 } });
  });
  it("still finds a key that is in no _also not listed", () => {
    expect(merged("fed:11")).toBeNull();
    expect(guard([item("fed:11")], merged, now).dropped[0].reason).toBe("unlisted");
  });
  it("drops a resolved key for what the merged record is: closed, or its link dead", () => {
    expect(guard([item("fed:19", "2026-12-25")], merged, now).dropped[0].reason).toBe("expired");
    expect(guard([item("fed:29")], merged, now).dropped[0].reason).toBe("dead");
  });
  it("never moves a date to an estimate: a merged record that is itself a forecast gives none", () => {
    const g = guard([item("fed:39", "2026-12-15")], merged, now);
    expect(g.kept[0].due).toBe("2026-12-15");
    expect(g.kept[0].moved).toBeUndefined();
    // the usual case: the forecast's own estimated date becomes the posting's firm one, said with where it came from
    const g2 = guard([item("fed:9", "2026-12-10")], merged, now);
    expect(g2.kept[0]).toMatchObject({ due: "2026-12-20", moved: { from: "2026-12-10", to: "2026-12-20", source: "Grants.gov" } });
  });
  it("reads a program file's _also, which names its removed records st: or fl:, by the page's fl: key", () => {
    expect(merged("fl:ca-0")?.close).toBe("2026-12-20");
    expect(merged("fl:fl-6")?.close).toBe("2026-12-20");
    expect(merged("fl:ca-9")).toBeNull();
  });
  it("builds the index once per source, on the first key no record carries, not once per key", () => {
    let reads = 0;
    const counted = Array.from({ length: 3 }, (_, i) => ({ ...fed(String(i)), get _also() { reads++; return [{ s: "x", k: `fed:f${i}` }]; } }));
    const look = lookupFrom({ fed: counted }, now);
    for (const k of ["fed:0", "fed:1", "fed:2"]) look(k);
    expect(reads).toBe(0); // keys the records carry never look at _also
    for (const k of ["fed:f0", "fed:f1", "fed:f2", "fed:nope", "fed:nope2"]) look(k);
    expect(reads).toBe(3); // one read of each record
  });
});

describe("the guard", () => {
  it("drops an item that is no longer listed, dead, expired or from stale data, and says why", () => {
    const items = ["fed:1", "fed:gone", "fed:dead", "fed:closed", "fed:old", "fed:nodate", "fl:local-tx-a", "fl:local-tx-b", "fdn:111", "fdn:222"].map((k) => item(k));
    const g = guard(items, lookup, now);
    expect(g.kept.map((x) => x.key)).toEqual(["fed:1", "fl:local-tx-a", "fdn:111"]);
    expect(Object.fromEntries(g.dropped.map((d) => [d.item.key, d.reason]))).toEqual({
      "fed:gone": "unlisted", "fed:dead": "dead", "fed:closed": "expired", "fed:old": "old", "fed:nodate": "old", "fl:local-tx-b": "old", "fdn:222": "old",
    });
    expect(g.counts).toEqual({ checked: 10, kept: 3, corrected: 0, unchecked: 0, dropped: { unlisted: 1, dead: 1, expired: 1, old: 4 } });
  });
  it("drops a closed grant on the person's own date too, and an item whose own date has passed", () => {
    expect(guard([item("fed:closed", "2026-12-30", { own: true })], lookup, now).dropped[0].reason).toBe("expired");
    expect(guard([item("fdn:111", "2026-12-01")], lookup, now).dropped[0].reason).toBe("expired");
    expect(guard([item("fdn:111", "2026-12-02")], lookup, now).kept).toHaveLength(1); // due today is still due
  });
  it("counts what it could not re-check, and keeps it", () => {
    const g = guard([item("fdn:777")], lookupFrom({ fed: [] }, now), now);
    expect(g.kept).toHaveLength(1);
    expect(g.counts).toMatchObject({ unchecked: 1, kept: 1 });
  });
  it("corrects a date that moved, with where it came from and when it was checked", () => {
    const g = guard([item("fed:moved", "2026-12-20")], lookup, now);
    expect(g.kept[0]).toMatchObject({ due: "2026-12-09", moved: { from: "2026-12-20", to: "2026-12-09", source: "Grants.gov", checked: "2026-12-01" } });
    expect(g.counts.corrected).toBe(1);
  });
  it("leaves the person's own date alone, and never corrects to an estimate", () => {
    expect(guard([item("fed:moved", "2026-12-20", { own: true })], lookup, now).kept[0]).toEqual(item("fed:moved", "2026-12-20", { own: true }));
    const est = guard([item("fed:forecast", "2026-12-20")], lookup, now).kept[0];
    expect(est.due).toBe("2026-12-20");
    expect(est.moved).toBeUndefined();
    const foundation = guard([item("fdn:111", "2026-12-20")], lookup, now).kept[0];
    expect(foundation.moved).toBeUndefined();
  });
  it("adds counts and logs them as one line with no names", () => {
    const a = guard([item("fed:gone")], lookup, now).counts;
    const t = addCounts(addCounts(emptyCounts(), a), a);
    expect(t.dropped.unlisted).toBe(2);
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    logCounts("deadline-reminders", t);
    expect(log).toHaveBeenCalledWith(`stale-guard deadline-reminders ${JSON.stringify(t)}`);
    log.mockRestore();
  });
});

describe("the reminder email after the guard", () => {
  const acct: ReminderAccount = { account_id: "a", email: "x@example.org", token: "t", items: [
    { key: "fed:moved", title: "Synthetic moved grant", url: "https://example.org/m", source: "fed", stage: "saved", due: "2026-12-20", days: 18 },
    { key: "fed:gone", title: "Synthetic removed grant", url: "https://example.org/g", source: "fed", stage: "saved", due: "2026-12-05", days: 3 },
    { key: "fed:dead", title: "Synthetic dead grant", url: "https://example.org/d", source: "fed", stage: "saved", due: "2026-12-05", days: 3 },
    { key: "fed:closed", title: "Synthetic closed grant", url: "https://example.org/c", source: "fed", stage: "applying", due: "2026-12-05", days: 3 },
    { key: "fed:1", title: "Synthetic good grant", url: "https://example.org/1", source: "fed", stage: "saved", due: "2026-12-20", days: 18 },
  ] };
  const g = guardReminders(acct, lookup, now);
  const mail = reminderEmail(g.account, "https://site/", "https://off/");
  it("says a moved date the way the spec words it, in the html and the plain text", () => {
    const line = "Deadline moved from December 20, 2026 to December 9, 2026 (Grants.gov, checked December 1, 2026)";
    expect(mail.html).toContain(line);
    expect(mail.text).toContain(line);
    expect(g.account.items.find((x) => x.key === "fed:moved")).toMatchObject({ due: "2026-12-09", days: 7 });
    expect(mail.text).toContain("December 9, 2026, due in 7 days");
  });
  it("sends nothing that points to a removed, dead or closed record", () => {
    for (const out of [mail.subject, mail.html, mail.text]) expect(out).not.toMatch(/Synthetic (removed|dead|closed) grant|example\.org\/[gdc]/);
    expect(mail.text).toContain("Synthetic good grant");
    expect(g.account.items.map((x) => x.key)).toEqual(["fed:moved", "fed:1"]);
    expect(g.dropped.map((x) => [x.item.key, x.reason])).toEqual([["fed:gone", "unlisted"], ["fed:dead", "dead"], ["fed:closed", "expired"]]);
  });
  it("gives an account whose items are all dropped nothing to send", () => {
    const none = guardReminders({ ...acct, items: acct.items.slice(1, 4) }, lookup, now);
    expect(none.account.items).toEqual([]);
    expect(none.dropped).toHaveLength(3);
  });
});

/** A whole export in the shapes export_web.py writes: record files with their vectors (and a slim copy of each foundation
 *  file), meta.json with `files` holding each file's exact record count, and foundation-states.json as { EIN: [states] }. */
type Rec = Record<string, unknown>;
interface Spec { federal: Rec[]; florida?: Rec[]; programs?: Record<string, Rec[]>; foundations?: Record<string, Rec[]> }
function fixture(spec: Spec) {
  const files: Record<string, { records: number }> = {};
  const names = new Set(["meta.json", "foundation-states.json"]);
  const data = new Map<string, Rec[]>();
  const add = (name: string, records: Rec[], slim = false) => {
    files[`${name}.json.gz`] = { records: records.length };
    for (const n of [`${name}.json.gz`, `${name}.f16`, ...(slim ? [`${name}.slim.json.gz`] : [])]) names.add(n);
    data.set(name, records);
  };
  add("federal", spec.federal);
  if (spec.florida) add("florida", spec.florida);
  for (const [st, r] of Object.entries(spec.programs ?? {})) add(`programs-${st}`, r);
  for (const [st, r] of Object.entries(spec.foundations ?? {})) add(`foundations-${st}`, r, true);
  files["funders-FL.json"] = { records: 3 }; // the local funder directory: listed in meta, never loaded by a job
  names.add("funders-FL.json");
  const meta: Meta = {
    federal: "2026-12-01", ...(spec.florida ? { florida: "2026" } : {}), states: Object.keys(spec.foundations ?? {}),
    programs: Object.fromEntries(Object.keys(spec.programs ?? {}).map((st) => [st, { file: `programs-${st}` }])), files,
  };
  const index: Record<string, string[]> = {};
  for (const [st, r] of Object.entries(spec.foundations ?? {})) for (const x of r) (index[String(x.ein)] ??= []).push(st);
  return { names, meta, data, index };
}
type Fixture = ReturnType<typeof fixture>;
const read: string[] = [];
const filesOf = (fx: Fixture, over: Partial<Files> = {}): Files => ({
  names: async () => fx.names, meta: async () => fx.meta, foundationStates: async () => fx.index,
  records: async (name) => { read.push(name); return fx.data.get(name) ?? null; }, ...over,
});

describe("loading what the reminder job checks", () => {
  const fnd = (ein: string, over: Rec = {}) => ({ ein, _checked: "2026-12-01", ...over });
  const build = () => fixture({
    federal: [fed("1")], florida: [{ id: "12345", _checked: "2026-12-01" }],
    programs: { TX: [call("local-tx-a", { level: "county" })] },
    foundations: {
      FL: [fnd("111111111"), fnd("333333333", { _link: "dead" }), fnd("777777777", { state: "TX" })], // 7777: a Texas funder that gives in Florida
      TX: [fnd("444444444", { _checked: "2026-11-30" }), fnd("888888888")],
    },
  });
  const ok = async (fx: Fixture, keys: string[]) => {
    const got = await lookupForKeys(filesOf(fx), keys, now);
    if ("skip" in got) throw new Error(`skipped: ${got.skip}`);
    return got.lookup;
  };
  const skip = async (fx: Fixture, keys = ["fed:1", "fdn:111111111"], over: Partial<Files> = {}) => {
    const got = await lookupForKeys(filesOf(fx, over), keys, now);
    return "skip" in got ? got.skip : null;
  };

  it("reads only the files the keys need", async () => {
    read.length = 0;
    const look = await ok(build(), ["fed:1", "fed:2", "fl:local-tx-a", "fdn:111111111"]);
    expect(read.sort()).toEqual(["federal", "foundations-FL", "programs-TX"]);
    expect(look("fed:1")?.close).toBe("2026-12-20");
    expect(look("fed:2")).toBeNull();
    expect(look("fl:local-tx-a")?.oldAfter).toBe(90);
  });
  it("reads nothing past the file list and meta for a run with nothing due", async () => {
    read.length = 0;
    await ok(build(), []);
    expect(read).toEqual([]);
  });
  it("finds a program whose state has no file, and a florida key when the export has none, not listed", async () => {
    expect((await ok(build(), ["fl:ny-9"]))("fl:ny-9")).toBeNull();
    const fx = fixture({ federal: [fed("1")] });
    expect((await ok(fx, ["fl:12345"]))("fl:12345")).toBeNull();
  });

  // Item 9: every foundation reminder is checked
  it("checks every foundation: none is unchecked, a removed EIN is unlisted, a Texas funder in Florida's file is kept", async () => {
    const keys = ["fdn:111111111", "fdn:333333333", "fdn:777777777", "fdn:444444444", "fdn:555555555", "fdn:999999999"];
    const fx = build();
    fx.data.get("foundations-FL")!.push(fnd("999999999")); // in a file but gone from the index (the index is what the export lists)
    fx.meta.files!["foundations-FL.json.gz"].records++;
    const look = await ok(fx, keys);
    const g = guard(keys.map((k) => item(k, "2026-12-20")), look, now);
    expect(g.kept.map((x) => x.key)).toEqual(["fdn:111111111", "fdn:777777777", "fdn:444444444"]);
    expect(Object.fromEntries(g.dropped.map((d) => [d.item.key, d.reason]))).toEqual({
      "fdn:333333333": "dead", "fdn:555555555": "unlisted" /* never exported */, "fdn:999999999": "unlisted" /* not in the index */,
    });
    expect(g.counts.unchecked).toBe(0);
  });
  it("drops a funder the index lists in a file that no longer holds it", async () => {
    const fx = build();
    fx.index["222222222"] = ["FL"];
    const g = guard([item("fdn:222222222", "2026-12-20")], await ok(fx, ["fdn:222222222"]), now);
    expect(g.dropped[0].reason).toBe("unlisted");
    expect(g.counts.unchecked).toBe(0);
  });
  it("looks in each file an EIN is listed in until it finds it", async () => {
    const fx = build();
    fx.index["888888888"] = ["FL", "TX"]; // listed in two files; only the second holds it now
    const look = await ok(fx, ["fdn:888888888"]);
    expect(look("fdn:888888888")).toMatchObject({ oldAfter: 45, checked: "2026-12-01" });
    const both = build();
    both.data.get("foundations-FL")!.push(fnd("888888888", { _link: "dead" })); // held by both: the first answer is the file's
    both.meta.files!["foundations-FL.json.gz"].records++;
    both.index["888888888"] = ["FL", "TX"];
    expect((await ok(both, ["fdn:888888888"]))("fdn:888888888")?.dead).toBe(true);
  });
  it("finds a foundation by the files the index lists, whatever state the record itself says", async () => {
    const look = await ok(build(), ["fdn:777777777"]);
    expect(guard([item("fdn:777777777")], look, now).counts).toMatchObject({ kept: 1, unchecked: 0 });
  });
  it("uses a record's own _old_after, and the table when it has none", async () => {
    const fx = build();
    fx.data.get("foundations-FL")![0]._old_after = 12;
    const look = await ok(fx, ["fdn:111111111", "fdn:444444444"]);
    expect(look("fdn:111111111")?.oldAfter).toBe(12);
    expect(look("fdn:444444444")?.oldAfter).toBe(45);
  });
  it("reads each foundation file once, and no file no listed EIN needs", async () => {
    read.length = 0;
    await ok(build(), ["fdn:111111111", "fdn:333333333", "fdn:777777777"]);
    expect(read).toEqual(["foundations-FL"]);
  });

  // Item B: a partly written export is skipped whole, in every shape
  it("is whole when nothing is missing", async () => {
    expect(await skip(build())).toBeNull();
  });
  it("skips when a file listed in meta.json files is missing from the bucket", async () => {
    for (const name of ["federal.json.gz", "florida.json.gz", "programs-TX.json.gz", "foundations-FL.json.gz", "funders-FL.json"]) {
      const fx = build();
      fx.names.delete(name);
      expect(await skip(fx), name).toBe(`${name} missing`);
    }
  });
  it("skips when a vectors file is missing: federal, florida, a program file, a foundation file", async () => {
    for (const base of ["federal", "florida", "programs-TX", "foundations-TX"]) {
      const fx = build();
      fx.names.delete(`${base}.f16`);
      expect(await skip(fx), base).toBe(`${base}.f16 missing`);
    }
  });
  it("skips when a foundation file has no slim copy, and takes the slim copy as proof of the rest", async () => {
    const fx = build();
    fx.names.delete("foundations-TX.slim.json.gz");
    expect(await skip(fx)).toBe("foundations-TX.slim.json.gz missing");
    const plain = build();
    expect(plain.names.has("federal.slim.json.gz")).toBe(false); // only foundation files have one
    expect(await skip(plain)).toBeNull();
  });
  it("skips when the foundation index, or meta's files list, is missing", async () => {
    const noIndex = build();
    noIndex.names.delete("foundation-states.json");
    expect(await skip(noIndex)).toBe("foundation-states.json missing");
    const old = build();
    delete old.meta.files; // an export from before the files list
    expect(await skip(old)).toBe("meta.json has no files list");
    const empty = build();
    empty.meta.files = {};
    expect(await skip(empty)).toBe("meta.json has no files list");
    const meta = build();
    meta.names.delete("meta.json");
    expect(await skip(meta)).toBe("meta.json missing");
  });
  it("skips when meta contradicts itself or the listing", async () => {
    const noFed = build();
    noFed.meta.federal = "";
    expect(await skip(noFed)).toBe("meta.json has no federal date");
    const zero = build();
    zero.meta.files!["federal.json.gz"].records = 0;
    expect(await skip(zero)).toBe("federal.json.gz has no records");
    const flo = build();
    delete flo.meta.files!["florida.json.gz"];
    expect(await skip(flo)).toBe("florida.json.gz is not in meta.json files");
    const prog = build();
    delete prog.meta.files!["programs-TX.json.gz"];
    expect(await skip(prog)).toBe("programs-TX.json.gz is not in meta.json files");
    const st = build();
    delete st.meta.files!["foundations-TX.json.gz"];
    expect(await skip(st)).toBe("foundations-TX.json.gz is not in meta.json files");
    const long = build();
    for (let i = 0; i < 1000; i++) long.names.add(`counties-${i}.json`);
    expect(await skip(long)).toBe("the file list may be cut off at 1000");
  });
  it("skips when a file loads with no records, or with other than the count meta.json gives", async () => {
    const emptyOf = async (name: string, keys: string[]) => {
      const fx = build();
      fx.data.set(name, []);
      return skip(fx, keys);
    };
    expect(await emptyOf("federal", ["fed:1"])).toBe("federal has no records");
    expect(await emptyOf("programs-TX", ["fl:local-tx-a"])).toBe("programs-TX has no records");
    expect(await emptyOf("foundations-FL", ["fdn:111111111"])).toBe("foundations-FL has no records");
    expect(await emptyOf("florida", ["fl:12345"])).toBe("florida has no records");
    for (const [name, keys] of [["federal", ["fed:1"]], ["programs-TX", ["fl:local-tx-a"]], ["foundations-FL", ["fdn:111111111"]], ["florida", ["fl:12345"]]] as const) {
      const fewer = build();
      fewer.meta.files![`${name}.json.gz`].records += 1; // meta says one more than the file holds
      const n = fewer.data.get(name)!.length;
      expect(await skip(fewer, [...keys]), name).toBe(`${name} has ${n} records, meta.json says ${n + 1}`);
      if (name === "federal") continue; // a count of 0 is the rule above it
      const more = build();
      more.meta.files![`${name}.json.gz`].records -= 1;
      expect(await skip(more, [...keys]), name).toBe(`${name} has ${n} records, meta.json says ${n - 1}`);
    }
    const missing = build();
    expect(await skip(missing, ["fl:local-tx-a"], { records: async () => null })).toBe("programs-TX has no records"); // named, but not there
    expect(await skip(build(), ["fed:1"], { records: async (n) => (n === "programs-TX" ? [] : build().data.get(n) ?? null) })).toBeNull(); // not this run's file
  });
  it("skips when the foundation index is missing, empty, the wrong shape or cut short", async () => {
    expect(await skip(build(), undefined, { foundationStates: async () => null })).toBe("foundation-states.json unreadable");
    expect(await skip(build(), undefined, { foundationStates: async () => ({}) })).toBe("foundation-states.json is empty");
    expect(await skip(build(), undefined, { foundationStates: async () => ({ "111111111": "FL" } as never) })).toBe("foundation-states.json is not { EIN: [states] }");
    expect(await skip(build(), undefined, { foundationStates: async () => ({ "111111111": ["FL", "GA"], "444444444": ["TX"] }) })).toBe("foundation-states.json names GA, which has no foundation file");
    expect(await skip(build(), undefined, { foundationStates: async () => ({ "111111111": ["FL"] }) })).toBe("no funder in foundation-states.json points to foundations-TX"); // cut short
  });
  it("holds a loaded file to the count meta.json lists for it, and to being listed at all", () => {
    const meta: Meta = { files: { "programs-TX.json.gz": { records: 2 }, "programs-NV.json.gz": { records: 0 } } };
    expect(emptyProblem("programs-TX", 2, meta)).toBeNull();
    expect(emptyProblem("programs-TX", 1, meta)).toBe("programs-TX has 1 records, meta.json says 2");
    expect(emptyProblem("programs-TX", 0, meta)).toBe("programs-TX has no records");
    expect(emptyProblem("programs-NV", 0, meta)).toBeNull(); // listed as empty, and empty
    expect(emptyProblem("programs-ZZ", 3, meta)).toBe("programs-ZZ.json.gz is not in meta.json files");
  });
  it("needs no foundation index for a run with no foundation reminders", async () => {
    expect(await skip(build(), ["fed:1"], { foundationStates: async () => null })).toBeNull();
  });
  it("stops the run when a file can't be read, so nothing goes out unchecked", async () => {
    await expect(lookupForKeys(filesOf(build(), { records: async () => { throw new Error("federal 500"); } }), ["fed:1"], now)).rejects.toThrow("federal 500");
    await expect(lookupForKeys(filesOf(build(), { foundationStates: async () => { throw new Error("index 500"); } }), ["fdn:111111111"], now)).rejects.toThrow("index 500");
    await expect(lookupForKeys(filesOf(build(), { records: async () => null }), ["fed:1"], now)).rejects.toThrow("missing");
  });

  it("counts a weekly digest's foundations as checked: they come from the export it scored", () => {
    const src = { fed: null, fl: null, counts: null, fdn: { records: [{ ein: "111", _checked: "2026-12-01" }], vecs: { ids: [], dim: 1, data: new Float32Array(0) } } } as never;
    const look = lookupFromSources(src, now);
    expect(look("fdn:111")).toMatchObject({ oldAfter: 45, checked: "2026-12-01" });
    expect(look("fdn:999")).toBeNull();
  });
  it("logs a run that stopped early or was skipped, with its counts and the reason", () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    logCounts("deadline-reminders", emptyCounts(), { error: "export unreadable" });
    logCounts("deadline-reminders", emptyCounts(), { skipped: "federal.json.gz missing" });
    expect(log.mock.calls[0][0]).toContain('"error":"export unreadable"');
    expect(log.mock.calls[1][0]).toContain('"skipped":"federal.json.gz missing"');
    log.mockRestore();
  });
});

describe("the weekly email after the guard", () => {
  // Two strong matches the same way a search finds them: both mention literacy, the vectors are all equal.
  const rec = (id: string, over: Record<string, unknown> = {}) => ({
    id, number: `N-${id}`, title: `Literacy tutoring grant ${id}`, agency_code: "ED", agency: "Dept of Education", status: "posted",
    close_date: "2027-01-20", award_ceiling: 50000, award_floor: 10000, cost_sharing: false, applicant_types: ["nonprofit"],
    categories: ["ED"], category_labels: ["Education"], description: "Literacy tutoring after school for children, reading literacy tutoring.",
    eligibility_text: "", url: `https://example.gov/${id}`, _checked: "2026-12-01", ...over,
  });
  const src = (records: Record<string, unknown>[]): RankSources => ({
    fed: { records: records as never, vecs: { ids: [], dim: 1, data: new Float32Array(0) } }, fdn: null, fl: null, counts: null,
  } as never);
  const f = { ...BLANK, mission: "Literacy tutoring after school", keywords: "literacy, tutoring", categories: [], funder_types: ["federal"], state: "FL" };

  // A source read over 3 days ago is already capped below Strong by the score (M8), so it never reaches the guard; the guard's own limit (_old_after) is what drops an old match here.
  it("leaves out a match whose link is dead or whose data is old, and does not remember it as seen", () => {
    const all = freshChecked(f, src([rec("1"), rec("2", { _link: "dead" }), rec("3", { _checked: "2026-11-30", _old_after: 1 })]), null, null, now);
    expect(all.fresh.map((e) => e.key)).toEqual(["fed:1"]);
    expect(all.all).toEqual(["fed:1"]);
    expect(all.counts.dropped).toMatchObject({ dead: 1, old: 1 });
    expect(all.counts.checked).toBe(3);
  });
  it("keeps every match when nothing is stale", () => {
    const got = freshChecked(f, src([rec("1"), rec("2")]), null, null, now);
    expect(got.fresh).toHaveLength(2);
    expect(got.counts).toMatchObject({ kept: 2, corrected: 0 });
  });
  it("shows no date that is an estimate or comes from a 990 filing", () => {
    const e = (over: Partial<Entry>): Entry => ({ key: "fed:9", source: "fed", title: "Synthetic", url: "", catalog: "", facts: [], side: "Est. due Jan 20, 2027", score: 80, tier: "Strong", fits: [], cautions: [], also: [], status: [], ...over });
    const mail = (x: Entry) => digestEmail(f, [x], "https://site/", "https://off/").html;
    expect(mail(e({ forecast: true }))).not.toContain("Est. due");
    expect(mail(e({ source: "fdn", side: "Next Jan 05, 2027", filingClose: 1 }))).not.toContain("Jan 05, 2027");
    expect(mail(e({ source: "fdn", side: "Due Feb 01, 2027", sortClose: 2, filingClose: 1 }))).toContain("Due Feb 01, 2027"); // its own website's date
    expect(mail(e({ side: "Due Jan 20, 2027" }))).toContain("Due Jan 20, 2027");
  });
});
