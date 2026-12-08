// Profile and shortlist on any device: how two copies of the shortlist come together (web/src/sync.ts).
import { describe, expect, it } from "vitest";
import type { Entry } from "../src/entries";
import { setDue, setStage, toggle, type Item } from "../src/shortlist";
import { mergeShortlists, onLoad, parseWorkspace, type Workspace } from "../src/sync";

const entry = (key: string) => ({ key, title: key, source: "fed" }) as unknown as Entry;
const t = (h: number) => new Date(Date.UTC(2026, 10, 20, h));
const ws = (shortlist: Item[] | null, version = 3, id: string | null = "p1"): Workspace => ({ paid: true, plan: "pro", on: true, freeSaving: true, clients: [], id, profile: null, vector: null, version, shortlist });

describe("account sync", () => {
  it("dates every change, so the newer copy of an item wins", () => {
    const a = toggle([], entry("fed:1"), t(1));
    expect(a[0].at).toBe(t(1).toISOString());
    expect(setStage(a, "fed:1", "applying", t(2))[0].at).toBe(t(2).toISOString());
    expect(setDue(a, "fed:1", "2026-12-01", t(3))[0].at).toBe(t(3).toISOString());
    expect(setDue(a, "fed:1", "", t(4))).toEqual(a); // nothing changed, no new date
  });
  it("keeps everything on either list and the latest copy of each item", () => {
    const base = toggle(toggle([], entry("fed:1"), t(1)), entry("fed:2"), t(1));
    const phone = setStage(toggle(base, entry("fed:3"), t(2)), "fed:1", "applying", t(2));
    const laptop = setStage(base, "fed:1", "submitted", t(3));
    const merged = mergeShortlists(laptop, phone);
    expect(merged.map((x) => x.key)).toEqual(["fed:1", "fed:2", "fed:3"]);
    expect(merged[0].stage).toBe("submitted");
    expect(mergeShortlists(phone, laptop)[0].stage).toBe("submitted");
  });
  it("takes the account's copy when this browser has no changes of its own", () => {
    const local = toggle([], entry("fed:1"), t(1));
    const saved = toggle([], entry("fed:9"), t(2));
    expect(onLoad(local, { account: "a@x", version: 2, dirty: false }, "a@x", ws(saved))).toEqual({ items: saved, push: false });
  });
  it("saves this browser's changes over the version it started from, and merges over a newer one", () => {
    const local = toggle([], entry("fed:1"), t(1));
    const saved = toggle([], entry("fed:9"), t(2));
    expect(onLoad(local, { account: "a@x", version: 3, dirty: true }, "a@x", ws(saved, 3))).toEqual({ items: local, push: true });
    const r = onLoad(local, { account: "a@x", version: 2, dirty: true }, "a@x", ws(saved, 3));
    expect(r.push).toBe(true);
    expect(r.items.map((x) => x.key)).toEqual(["fed:1", "fed:9"]);
    expect(onLoad([], { account: "a@x", version: 3, dirty: true }, "a@x", ws(saved, 3))).toEqual({ items: [], push: true }); // cleared here
  });
  it("brings a browser's list into the account the first time, and never mixes two accounts", () => {
    const local = toggle([], entry("fed:1"), t(1));
    const saved = toggle([], entry("fed:9"), t(2));
    expect(onLoad(local, null, "a@x", ws(saved)).items.map((x) => x.key)).toEqual(["fed:1", "fed:9"]);
    expect(onLoad(local, null, "a@x", ws(null))).toEqual({ items: local, push: true });
    expect(onLoad([], null, "a@x", ws(saved))).toEqual({ items: saved, push: false });
    expect(onLoad(local, { account: "b@x", version: 5, dirty: true }, "a@x", ws(saved))).toEqual({ items: saved, push: false });
  });
  it("takes the account's copy when this browser's list is another client's", () => {
    const local = toggle([], entry("fed:1"), t(1));
    const saved = toggle([], entry("fed:9"), t(2));
    expect(onLoad(local, { account: "a@x", version: 3, dirty: true, profile: "p2" }, "a@x", ws(saved, 3, "p1"))).toEqual({ items: saved, push: false });
    expect(onLoad(local, { account: "a@x", version: 3, dirty: true, profile: "p1" }, "a@x", ws(saved, 3, "p1"))).toEqual({ items: local, push: true });
  });
  it("reads what the account sends", () => {
    expect(parseWorkspace(null)).toMatchObject({ paid: false, on: false, shortlist: null, version: 0 });
    const w = parseWorkspace({ paid: true, on: true, version: 4, vector: [1, 2], profile: { mission: "m" }, shortlist: [{ key: "fed:1" }, { nokey: 1 }] });
    expect(w.vector).toBeNull();
    expect(w.shortlist?.map((x) => x.key)).toEqual(["fed:1"]);
    expect(w.shortlist?.[0].stage).toBe("saved");
    const c = parseWorkspace({ plan: "consultant", id: "p2", profiles: [{ id: "p1", label: "Tampa Literacy" }, { id: "p2", label: " " }, { nope: 1 }] });
    expect(c.clients).toEqual([{ id: "p1", label: "Tampa Literacy" }, { id: "p2", label: "My organization" }]);
    expect(c).toMatchObject({ plan: "consultant", id: "p2" });
  });
  it("turning saving back on over an emptied first profile keeps this browser's shortlist and loads no profile", () => {
    // set_sync(false) empties a former Consultant's first profile; my_workspace then sends no profile and an empty list, and
    // turning it off cleared this browser's link (writeSync(null)), so the browser's list is merged in and saved.
    const w = parseWorkspace({ paid: false, plan: "free", on: true, free_saving: true, id: "p1", profiles: [{ id: "p1", label: "Tampa Literacy" }], profile: null, shortlist: [], version: 5 });
    expect(w).toMatchObject({ on: true, profile: null, shortlist: [], clients: [{ id: "p1", label: "Tampa Literacy" }] });
    const mine = toggle([], entry("fed:9"), t(1));
    expect(onLoad(mine, null, "a@b.org", w)).toEqual({ items: mine, push: true });
  });
  it("treats a free account as not saving until the database says free saving is applied", () => {
    // The older my_workspace says 'on' for every free account (sync_on defaults to true) and refuses its saves.
    expect(parseWorkspace({ paid: false, plan: "free", on: true })).toMatchObject({ on: false, freeSaving: false });
    expect(parseWorkspace({ paid: false, plan: "free", on: true, free_saving: true })).toMatchObject({ on: true, freeSaving: true });
    expect(parseWorkspace({ paid: false, plan: "free", on: false, free_saving: true })).toMatchObject({ on: false, freeSaving: true });
    expect(parseWorkspace({ paid: true, plan: "pro", on: true })).toMatchObject({ on: true }); // paid accounts as before
  });
});

import { saveLine } from "../src/accountsync";
describe("save status line", () => {
  it("says what happened to the last change", () => {
    expect(saveLine({ kind: "idle" })).toBeNull();
    expect(saveLine({ kind: "saving" })?.warn).toBe(false);
    expect(saveLine({ kind: "saved", at: new Date(2026, 10, 20, 14, 5) })?.text).toBe("Last saved at 2:05 PM.");
    expect(saveLine({ kind: "failed", what: "save" })).toMatchObject({ warn: true });
    expect(saveLine({ kind: "failed", what: "load" })?.text).toMatch(/Couldn't reach your account/);
  });
});
