// From the December 5 launch check: one retry and a Try again button when a search fails, the chosen plan named in
// the sign-in dialog, legal links at the payment step, a title for each view, and room held while results load.
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RETRY_MS, search } from "../src/access";
import { chosenLine, priceLine, priceOf, SEARCH_FAILED_NOTE, TRY_AGAIN, TRYING_AGAIN, updatedLine } from "../src/plancopy";
import { HOME_TITLE, titleFor } from "../src/post";
import { BLANK } from "../src/profile";
import { SearchFailed } from "../src/ui";

const src = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const reply = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status });
const ok = () => reply(200, { access: "preview", reason: "visitor" });

describe("a search that fails", () => {
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  async function run(answers: (() => Response | Promise<Response>)[], signal?: AbortSignal) {
    vi.useFakeTimers();
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    const fetch = vi.fn(() => Promise.resolve().then(answers.shift()!));
    vi.stubGlobal("fetch", fetch);
    const done = search(BLANK, null, signal).then((gate) => ({ gate }), (error) => ({ error }));
    await vi.advanceTimersByTimeAsync(RETRY_MS + 10);
    return { ...(await done) as { gate?: { state: string }; error?: Error }, calls: fetch.mock.calls.length };
  }
  const drop = () => Promise.reject(new TypeError("Failed to fetch"));

  it("is asked once more after a 546 or a dropped connection", async () => {
    expect(await run([() => reply(546), ok])).toMatchObject({ gate: { state: "preview" }, calls: 2 });
    expect(await run([drop, ok])).toMatchObject({ gate: { state: "preview" }, calls: 2 });
  });
  it("gives up after the second failure", async () => {
    expect(await run([() => reply(546), () => reply(546)])).toMatchObject({ gate: { state: "error" }, calls: 2 });
    // a retry that doesn't connect is a failed search too, with its reason, not a thrown error
    const dropped = await run([drop, drop]);
    expect(dropped).toMatchObject({ gate: { state: "error", message: expect.stringContaining("Check your connection") }, calls: 2 });
    expect(await run([() => reply(500), drop])).toMatchObject({ gate: { state: "error" }, calls: 2 });
  });
  it("logs the server's answer to the console", async () => {
    await run([() => reply(500), () => reply(546)]);
    expect(vi.mocked(console.log).mock.calls.flat().join(" ")).toMatch(/500[\s\S]*546/);
  });
  it("is not repeated for an answer that isn't a server error", async () => {
    expect(await run([() => reply(429, { error: "Slow down." })])).toMatchObject({ gate: { state: "error" }, calls: 1 });
  });
  it("doesn't retry a search that a newer one replaced", async () => {
    const ctl = new AbortController();
    const got = await run([() => { ctl.abort(); return reply(546); }], ctl.signal);
    expect(got.calls).toBe(1);
    expect(got.error?.name).toBe("AbortError");
  });

  it("offers a Try again button that stays focusable while busy", () => {
    const parts = (busy: boolean) => {
      const box = SearchFailed({ message: "Search is unavailable right now.", busy, onRetry: () => undefined }) as unknown as
        { props: Record<string, unknown> & { children: { props: Record<string, unknown> }[] } };
      expect(box.props).not.toHaveProperty("role"); // the h1 says it once; the list doesn't say it again
      expect(box.props).not.toHaveProperty("aria-live");
      return box.props.children.map((c) => c.props);
    };
    expect(parts(false)[0].children).toBe(`${SEARCH_FAILED_NOTE} Search is unavailable right now.`);
    expect(parts(false)[1].children).toBe(TRY_AGAIN);
    expect(parts(true)[1]).toMatchObject({ children: TRYING_AGAIN, "aria-busy": "true", "aria-disabled": "true" });
    expect(parts(true)[1]).not.toHaveProperty("disabled");
  });
  it("takes the place of the loading rows, with the message in the page's live heading", () => {
    const app = src("src/app.tsx");
    expect(app).toContain('<SearchFailed message={gate.state === "error" ? gate.message : ""} busy={checking} onRetry={searchAgain} />');
    expect(app).toMatch(/<h1 class="answer" aria-live="polite">[\s\S]{0,300}gate\.message/);
  });
  it("marks the band as a warning and drops the example note and Filters while it stands", () => {
    const app = src("src/app.tsx");
    expect(app).toContain('(failed && !checking) || modelDown ? " failed" : ""');
    expect(src("src/styles.css")).toMatch(/\.answer-block\.failed \{[^}]*border-left: 4px solid var\(--band-caution\)/);
    expect(app).toContain("{(isExample || examples === null) && !failed ? (");
    expect(app).toContain("{!blank && !pv && !failed && tab && ");
  });
});

describe("the Updated line", () => {
  const old = { ...BLANK, mission: "Old profile" }, next = { ...BLANK, mission: "New profile" };
  it("is never said for results found for the last profile", () => {
    expect(updatedLine("updated", true, old, next, next, 41)).toBeNull();
    expect(updatedLine("updated", true, null, next, next, 41)).toBeNull(); // no results yet
  });
  it("says the count once the new profile's results are in", () => {
    expect(updatedLine("updated", false, next, next, next, 33)).toBeNull(); // the full lists are still loading
    expect(updatedLine("updated", true, next, next, next, 33)).toBe("Updated: 33 strong matches.");
    expect(updatedLine("updated", true, next, next, next, 1)).toBe("Updated: 1 strong match.");
    expect(updatedLine("Loaded your profile.", true, next, next, next, 33)).toBeNull();
  });
  it("is never said for a filter change after an Update that failed", () => {
    // Update was pressed for `next` and failed, so the status stayed "updated"; a filter checkbox then searched again
    const filtered = { ...next, include_forecasted: !next.include_forecasted };
    expect(updatedLine("updated", true, filtered, filtered, next, 12)).toBeNull();
    expect(src("src/app.tsx")).toMatch(/pressedFor\.current = f;\n\s*setApplied\(f\);/);
  });
  it("knows which profile the results are for on every search path", () => {
    const app = src("src/app.tsx");
    // preview, full and ETO's results all come through the one gate search, which records the profile it asked for
    expect(app.match(/setGate\(g\); setGateFor\(asked\);/g)).toHaveLength(1);
    expect(app).toContain('setGateFor(asked); setChecking(false); } });'); // a failed search too
    expect(app).toContain("updatedLine(status, ready, gateFor, applied, pressedFor.current, total, modelDown)");
    expect(app).toMatch(/eto:profile[\s\S]{0,200}void update\(m\.profile, true\)/);
  });
});

describe("the chosen plan in the sign-in dialog", () => {
  it("names the plan and the price from the one price list", () => {
    expect(chosenLine("pro", "year")).toContain(`Pro: ${priceLine(priceOf("pro", "year")!)}`);
    // Consultant has no yearly price, so the monthly one that is for sale is named.
    expect(chosenLine("consultant", "year")).toContain(`Consultant: ${priceLine(priceOf("consultant", "month")!)}`);
    expect(src("src/signin.tsx")).toContain("chosenLine(picked.plan, picked.interval)");
    expect(src("src/app.tsx")).toContain("picked={pendingUpgrade.current}");
  });
});

describe("the payment step", () => {
  it("links Terms and Privacy", () => {
    const app = src("src/app.tsx");
    const step = app.slice(app.indexOf('<section class="note pay-step"'));
    expect(step.slice(0, step.indexOf("</section>"))).toContain("<LegalLinks newTab plans={false} />");
  });
});

describe("page titles", () => {
  it("name each view, and the matcher keeps index.html's", () => {
    expect(titleFor("")).toBe(HOME_TITLE);
    expect(src("index.html")).toContain(`<title>${HOME_TITLE}</title>`);
    const views = ["post-grant", "posting-rules", "remove-posting", "plans", "privacy", "terms", "correct"] as const;
    const titles = views.map(titleFor);
    expect(new Set([...titles, HOME_TITLE]).size).toBe(views.length + 1);
    expect(titleFor("terms")).toBe("Terms | Grant Matcher");
    expect(src("src/main.tsx")).toContain("document.title = titleFor(page)");
  });
});

describe("while results load", () => {
  it("holds the answer, the source chips and the sample note unseen", () => {
    const app = src("src/app.tsx");
    for (const held of ['class="answer-hold" aria-hidden="true"', 'class={`src-chips${waiting ? " hold" : ""}`}', 'class={`note sample-results${isExample ? "" : " hold"}`}']) {
      expect(app).toContain(held);
    }
    expect(src("src/styles.css")).toMatch(/\.answer-hold, [^{]*\.src-chips\.hold, \.note\.hold \{ visibility: hidden; \}/);
  });
});
