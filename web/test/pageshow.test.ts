// Back from Stripe or Google can bring the page back from the browser's cache with a button still busy.
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { onRestoredFromCache } from "../src/pageshow";

const listeners = new Map<string, (e: unknown) => void>();
(globalThis as { window?: unknown }).window = {
  addEventListener: (t: string, f: (e: unknown) => void) => listeners.set(t, f),
  removeEventListener: (t: string) => listeners.delete(t),
};
afterEach(() => listeners.clear());

describe("restoring from the back-forward cache", () => {
  it("runs only when the page was restored, and stops listening on cleanup", () => {
    let n = 0;
    const off = onRestoredFromCache(() => n++);
    listeners.get("pageshow")!({ persisted: false });
    expect(n).toBe(0);
    listeners.get("pageshow")!({ persisted: true });
    expect(n).toBe(1);
    off();
    expect(listeners.has("pageshow")).toBe(false);
  });
  it("is what clears the payment button and the sign-in button", () => {
    const src = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
    expect(src("app.tsx")).toContain("onRestoredFromCache(() => setBillBusy(false))");
    expect(src("signin.tsx")).toContain("onRestoredFromCache(() => setBusy(false))");
  });
});
