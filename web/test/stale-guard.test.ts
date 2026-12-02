// The stale-data guard (src/server/stale-guard.ts): what is dropped before an email is built, the date correction, the
// logged counts. Everything is a fixture; the clock and the export are passed in, so nothing reads a network.
import { describe, expect, it, vi } from "vitest";
import { BLANK } from "../src/profile";
import { digestEmail } from "../src/server/digest";
import { reminderEmail, type ReminderAccount } from "../src/server/reminder-email";
import {
  addCounts, currentOf, emptyCounts, freshChecked, guard, guardReminders, logCounts, lookupForKeys, lookupFrom, lookupFromSources, type Files, type Meta,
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
    const line = "Deadline moved from Dec 20, 2026 to Dec 9, 2026 (Grants.gov, checked Dec 1, 2026)";
    expect(mail.html).toContain(line);
    expect(mail.text).toContain(line);
    expect(g.account.items.find((x) => x.key === "fed:moved")).toMatchObject({ due: "2026-12-09", days: 7 });
    expect(mail.text).toContain("Dec 9, 2026, due in 7 days");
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

describe("loading what the reminder job checks", () => {
  // A whole export the way export_web.py writes it: meta.json, the federal, Florida, Texas program and foundation files with
  // their vectors, and foundation-states.json. Each test breaks one thing.
  const META: Meta = { federal: "2026-12-01", florida: "2026", states: ["FL", "TX"], programs: { TX: { file: "programs-TX" } } };
  const NAMES = ["meta.json", "foundation-states.json", ...["federal", "florida", "programs-TX", "foundations-FL", "foundations-TX"].flatMap((n) => [`${n}.json.gz`, `${n}.f16`])];
  const INDEX: Record<string, string> = { "111111111": "FL", "222222222": "FL", "333333333": "FL", "444444444": "TX", "555555555": "CA" };
  const read: string[] = [];
  const rig = ({ names, meta, ...over }: Omit<Partial<Files>, "names" | "meta"> & { names?: string[]; meta?: Meta } = {}): Files => ({
    names: async () => new Set(names ?? NAMES),
    meta: async () => meta ?? META,
    foundationStates: async () => INDEX,
    records: async (name) => {
      read.push(name);
      return name === "federal" ? [fed("1")] : name === "florida" ? [{ id: "12345", _checked: "2026-12-01" }] : name === "programs-TX" ? [call("local-tx-a", { level: "county" })]
        : name === "foundations-FL" ? [{ ein: "111111111", _checked: "2026-12-01", _old_after: 45 }, { ein: "333333333", _checked: "2026-12-01", _link: "dead" }, { ein: "999999999", _checked: "2026-10-01" }]
        : name === "foundations-TX" ? [{ ein: "444444444", _checked: "2026-11-30" }] : null;
    },
    ...over,
  } as Files);
  const ok = async (files: Files, keys: string[]) => {
    const got = await lookupForKeys(files, keys, now);
    if ("skip" in got) throw new Error(`skipped: ${got.skip}`);
    return got.lookup;
  };
  const skip = async (files: Files, keys = ["fed:1", "fdn:111111111"]) => {
    const got = await lookupForKeys(files, keys, now);
    return "skip" in got ? got.skip : null;
  };

  it("reads only the files the keys need", async () => {
    read.length = 0;
    const look = await ok(rig(), ["fed:1", "fed:2", "fl:local-tx-a", "fdn:111111111"]);
    expect(read.sort()).toEqual(["federal", "foundations-FL", "programs-TX"]);
    expect(look("fed:1")?.close).toBe("2026-12-20");
    expect(look("fed:2")).toBeNull();
    expect(look("fl:local-tx-a")?.oldAfter).toBe(90);
  });
  it("reads nothing past the file list for a run with nothing due", async () => {
    read.length = 0;
    await ok(rig(), []);
    expect(read).toEqual([]);
  });
  it("finds a program whose state has no file not listed", async () => {
    expect((await ok(rig(), ["fl:ny-9"]))("fl:ny-9")).toBeNull();
  });

  it("checks every foundation through the index: gone, missing from its file, and current, with none unchecked", async () => {
    const look = await ok(rig(), ["fdn:111111111", "fdn:222222222", "fdn:333333333", "fdn:777777777", "fdn:444444444", "fdn:999999999"]);
    const items = ["fdn:111111111", "fdn:222222222", "fdn:333333333", "fdn:777777777", "fdn:444444444", "fdn:999999999"].map((k) => item(k, "2026-12-20"));
    const g = guard(items, look, now);
    expect(g.kept.map((x) => x.key)).toEqual(["fdn:111111111", "fdn:444444444"]); // present in the index and its file, and current
    expect(Object.fromEntries(g.dropped.map((d) => [d.item.key, d.reason]))).toEqual({
      "fdn:222222222": "unlisted", // in the index, missing from foundations-FL
      "fdn:333333333": "dead", // in the file, its link dead
      "fdn:777777777": "unlisted", // not in the index: gone from the export
      "fdn:999999999": "unlisted", // in the file, but not in the index: the index is what the export lists
    });
    expect(g.counts.unchecked).toBe(0);
  });
  it("uses a record's own _old_after, and the table when it has none", async () => {
    const look = await ok(rig(), ["fdn:111111111", "fdn:444444444"]);
    expect(look("fdn:111111111")?.oldAfter).toBe(45);
    expect(look("fdn:444444444")?.oldAfter).toBe(45);
  });
  it("can't check a foundation whose state the export builds no file for, and says so", async () => {
    const look = await ok(rig(), ["fdn:555555555"]);
    expect(look("fdn:555555555")).toBeUndefined();
    expect(guard([item("fdn:555555555")], look, now).counts.unchecked).toBe(1);
  });

  it("skips the whole run when the export looks partly written", async () => {
    const without = (...gone: string[]) => rig({ names: NAMES.filter((n) => !gone.includes(n)) });
    expect(await skip(rig())).toBeNull();
    expect(await skip(rig({ names: NAMES.filter((n) => n !== "meta.json") }))).toBe("meta.json missing");
    expect(await skip(rig({ meta: { ...META, federal: "" } }))).toBe("meta.json has no federal date");
    expect(await skip(without("federal.f16"))).toBe("federal files missing");
    expect(await skip(without("federal.json.gz"))).toBe("federal files missing");
    expect(await skip(without("florida.json.gz"))).toBe("florida files missing");
    expect(await skip(without("foundation-states.json"))).toBe("foundation-states.json missing");
    expect(await skip(without("programs-TX.json.gz"))).toBe("programs-TX files missing");
    expect(await skip(without("foundations-TX.f16"))).toBe("foundations-TX files missing");
    expect(await skip(rig({ names: [...NAMES.filter((n) => n !== "federal.json.gz"), "federal.slim.json.gz"] }))).toBeNull(); // a slim copy is a copy
  });
  it("skips when the foundation index is missing, empty or far smaller than the export", async () => {
    expect(await skip(rig({ foundationStates: async () => null }))).toBe("foundation-states.json unreadable");
    expect(await skip(rig({ foundationStates: async () => ({}) }))).toBe("foundation-states.json is empty");
    const many: Meta = { ...META, states: ["FL", "TX", "CA", "NY", "OH"] };
    const allFiles = NAMES.concat(...["CA", "NY", "OH"].map((s) => [`foundations-${s}.json.gz`, `foundations-${s}.f16`]));
    expect(await skip(rig({ meta: many, names: allFiles, foundationStates: async () => ({ "111111111": "FL", "444444444": "TX" }) }))).toBe("foundation-states.json names 2 of 5 states");
    expect(await skip(rig({ meta: many, names: allFiles, foundationStates: async () => ({ "111111111": "FL", "444444444": "TX", "555555555": "CA" }) }))).toBeNull();
  });
  it("skips the whole run when a file the export names loads with no records", async () => {
    const empty = (name: string) => rig({ records: async (n) => (n === name ? [] : rig().records(n)) });
    expect(await skip(empty("federal"))).toBe("federal has no records");
    expect(await skip(empty("programs-TX"), ["fl:local-tx-a"])).toBe("programs-TX has no records");
    expect(await skip(empty("foundations-FL"), ["fdn:111111111"])).toBe("foundations-FL has no records");
    expect(await skip(empty("florida"), ["fl:12345"])).toBe("florida has no records");
    expect(await skip(rig({ records: async () => null }), ["fl:local-tx-a"])).toBe("programs-TX has no records"); // named in meta, answered missing
    expect(await skip(empty("programs-TX"), ["fed:1"])).toBeNull(); // an empty file nothing here needs is not this run's problem
  });
  it("skips when a file has fewer records than meta.json says it holds", async () => {
    const meta: Meta = { ...META, programs: { TX: { file: "programs-TX", count: 5 } }, florida_count: 9 };
    expect(await skip(rig({ meta }), ["fl:local-tx-a"])).toBe("programs-TX has 1 records, meta.json says at least 5");
    expect(await skip(rig({ meta }), ["fl:12345"])).toBe("florida has 1 records, meta.json says at least 9");
    expect(await skip(rig({ meta: { ...META, programs: { TX: { file: "programs-TX", count: 1 } } } }), ["fl:local-tx-a"])).toBeNull(); // a count is a lower bound
    expect(await skip(rig({ meta: { ...META, counts: { federal: 3 } } }), ["fed:1"])).toBe("federal has 1 records, meta.json says at least 3"); // the hook for a per-file map
  });
  it("finds a florida key not listed when the export has no florida file", async () => {
    const { florida: _f, ...noFlorida } = META;
    expect((await ok(rig({ meta: noFlorida, names: NAMES.filter((n) => !n.startsWith("florida")) }), ["fl:12345"]))("fl:12345")).toBeNull();
  });
  it("finds a foundation by the index's state, whatever state the record itself says", async () => {
    // Today the index holds a record's own state; once it holds the state of the file the record ships in, a New York funder
    // shown in Florida's file is indexed FL. Either way the file named by the index is the one read.
    const files = rig({ foundationStates: async () => ({ ...INDEX, "666666666": "FL" }),
      records: async (n) => (n === "foundations-FL" ? [{ ein: "666666666", state: "NY", _checked: "2026-12-01" }] : rig().records(n)) });
    const look = await ok(files, ["fdn:666666666"]);
    expect(guard([item("fdn:666666666")], look, now).counts).toMatchObject({ kept: 1, unchecked: 0 });
  });
  it("needs no foundation index for a run with no foundation reminders", async () => {
    expect(await skip(rig({ foundationStates: async () => null }), ["fed:1"])).toBeNull();
  });
  it("stops the run when a file can't be read, so nothing goes out unchecked", async () => {
    await expect(lookupForKeys(rig({ records: async () => { throw new Error("federal 500"); } }), ["fed:1"], now)).rejects.toThrow("federal 500");
    await expect(lookupForKeys(rig({ foundationStates: async () => { throw new Error("index 500"); } }), ["fdn:111111111"], now)).rejects.toThrow("index 500");
    await expect(lookupForKeys(rig({ records: async () => null }), ["fed:1"], now)).rejects.toThrow("missing");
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
    logCounts("deadline-reminders", emptyCounts(), { skipped: "federal files missing" });
    expect(log.mock.calls[0][0]).toContain('"error":"export unreadable"');
    expect(log.mock.calls[1][0]).toContain('"skipped":"federal files missing"');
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

  it("leaves out a match whose link is dead or whose data is old, and does not remember it as seen", () => {
    const all = freshChecked(f, src([rec("1"), rec("2", { _link: "dead" }), rec("3", { _checked: "2026-11-20" })]), null, null, now);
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
