// The model worker (src/embed.ts): a worker that dies or goes quiet fails the waiting calls instead of hanging the
// page, and the next call starts a new one. A stub Worker stands in for the real one.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

class StubWorker {
  static made: StubWorker[] = [];
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  onmessageerror: ((e: unknown) => void) | null = null;
  posted: { id: number }[] = [];
  terminated = false;
  constructor() { StubWorker.made.push(this); }
  postMessage(m: { id: number }) { this.posted.push(m); }
  terminate() { this.terminated = true; }
  say(data: unknown) { this.onmessage?.({ data }); }
}

// embed.ts keeps its worker between calls, so each test loads a fresh copy.
const load = async () => (await import("../src/embed")) as typeof import("../src/embed");

describe("the model worker", () => {
  beforeEach(() => {
    vi.resetModules();
    StubWorker.made = [];
    vi.stubGlobal("Worker", StubWorker);
    vi.stubGlobal("location", { href: "http://localhost/" });
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it("answers with the vector", async () => {
    const { embedMission } = await load();
    const got = embedMission("Synthetic literacy", () => undefined);
    const w = StubWorker.made[0];
    w.say({ type: "vector", id: w.posted[0].id, vector: [0.5, 0.5] });
    await expect(got).resolves.toEqual([0.5, 0.5]);
  });

  it("rejects every waiting call when the worker fails, and the next call makes a new worker", async () => {
    const { embedMission } = await load();
    const a = embedMission("one", () => undefined);
    const b = embedMission("two", () => undefined);
    StubWorker.made[0].onerror?.(new Event("error"));
    await expect(a).rejects.toThrow();
    await expect(b).rejects.toThrow();
    expect(StubWorker.made[0].terminated).toBe(true);
    const c = embedMission("three", () => undefined);
    expect(StubWorker.made).toHaveLength(2);
    const w = StubWorker.made[1];
    w.say({ type: "vector", id: w.posted[0].id, vector: [1] });
    await expect(c).resolves.toEqual([1]);
  });

  it("rejects on a message it can't read", async () => {
    const { embedMission } = await load();
    const a = embedMission("one", () => undefined);
    StubWorker.made[0].onmessageerror?.(new Event("messageerror"));
    await expect(a).rejects.toThrow();
  });

  it("gives up after a long silence, but not while the download is still moving", async () => {
    vi.useFakeTimers();
    const { embedMission, SILENCE_MS } = await load();
    const seen: number[] = [];
    const a = embedMission("one", (p) => seen.push(p.loaded));
    const failed = vi.fn();
    a.catch(failed);
    const w = StubWorker.made[0];
    // a slow download: progress every so often, for far longer than the silence allowed
    for (let i = 1; i <= 5; i++) {
      await vi.advanceTimersByTimeAsync(SILENCE_MS - 1000);
      w.say({ type: "progress", loaded: i * 1e6, total: 73e6 });
    }
    expect(failed).not.toHaveBeenCalled();
    expect(seen).toHaveLength(5);
    await vi.advanceTimersByTimeAsync(SILENCE_MS);
    expect(failed).toHaveBeenCalledOnce();
    expect(w.terminated).toBe(true);
  });

  it("waits that long for a slow 73 MB download, and starts no timer with nothing waiting", async () => {
    vi.useFakeTimers();
    const { embedMission, SILENCE_MS } = await load();
    expect(SILENCE_MS).toBeGreaterThanOrEqual(60_000);
    const a = embedMission("one", () => undefined);
    const w = StubWorker.made[0];
    w.say({ type: "vector", id: w.posted[0].id, vector: [1] });
    await a;
    expect(vi.getTimerCount()).toBe(0);
  });
});
