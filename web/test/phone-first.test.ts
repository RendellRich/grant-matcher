// Phone-first search: a phone's first screen says what this is, the sample note leads to the person's own search in
// one tap, a pressed search lands on its results, a model that didn't load says so in the band, and the 67 MB
// download is named beside Find grants until the model is in. Most of these read the sources (the tests have no DOM).
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { modelCached } from "../src/embed";
import { FIRST_DOWNLOAD, FIRST_TIME, MODEL_FAILED, NO_MODEL, PHONE_LEDE, updatedLine } from "../src/plancopy";
import { BLANK } from "../src/profile";

const src = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const app = src("app.tsx");
const css = src("styles.css");

describe("a pressed search lands on its results", () => {
  it("is marked as pressed from Find grants and from the form's Update matches, and only from those", () => {
    expect(app).toMatch(/function findGrants[\s\S]{0,400}void update\(draft, false, true\);/);
    expect(app).toContain("onUpdate: () => void update(draft, false, true),");
    expect(app).toMatch(/async function update\(f: ProfileForm = draft, force = false, pressed = false\)/);
    // set after the "already up to date" check, so an account or ETO load (update(f, true)) clears an old press
    expect(app).toMatch(/already up to date[^\n]*\n\s*jump\.current = pressed;/);
    expect(app).toMatch(/void update\(f, true\)/);
    expect(app).toMatch(/void update\(m\.profile, true\)/);
  });

  it("closes the phone's profile, moves focus to #results and brings the tabs into view once the results are in", () => {
    const effect = app.slice(app.indexOf("useEffect(() => {\n    if (!updated) return;"));
    const body = effect.slice(0, effect.indexOf("}, [updated]);"));
    expect(body).toContain("setStatus(updated);");
    expect(body).toMatch(/if \(!jump\.current\) return;[\s\S]*jump\.current = false;/);
    expect(body).toContain("setPhoneOpen(false);");
    expect(body).toContain('document.getElementById("results")?.focus({ preventScroll: true });');
    expect(body).toContain("showTabs();");
    // with the model down, the band (its reason and button) stays in view instead
    expect(body).toMatch(/if \(modelDown\) window\.scrollTo\(\{ top: 0 \}\);\s*else showTabs\(\);/);
    expect(app).toContain('<main id="results" tabIndex={-1} class="main">');
  });

  it("scrolls the tabs the way the source chips do, gliding only when motion is on", () => {
    const show = app.slice(app.indexOf("function showTabs()"));
    expect(show.slice(0, show.indexOf("\n  }"))).toContain('behavior: document.documentElement.classList.contains("motion") ? "smooth" : "auto"');
    expect(app).toMatch(/function openTab[\s\S]{0,200}showTabs\(\);/);
    // the motion class is only there when reduced motion wasn't asked for
    expect(src("main.tsx")).toContain('if (!reducedMotion()) document.documentElement.classList.add("motion");');
  });
});

describe("a model that didn't load", () => {
  const next = { ...BLANK, mission: "New profile" };
  it("is the Update line's answer, never a count of 0", () => {
    const line = updatedLine("updated", true, next, next, next, 0, true);
    expect(line).toBe(`Updated. ${NO_MODEL}`);
    expect(line).not.toContain("strong");
    expect(updatedLine("updated", true, next, next, next, 0)).toBe("Updated: 0 strong matches."); // with the model in, unchanged
    expect(updatedLine("updated", false, next, next, next, 0, true)).toBeNull(); // still only once the results are in
  });

  it("puts its reason in the band's live heading, before the count, with the retry button beside it", () => {
    const h1 = app.slice(app.indexOf('<h1 class="answer" aria-live="polite">'));
    const heading = h1.slice(0, h1.indexOf("</h1>"));
    expect(heading).toContain(": modelDown ? `${NO_MODEL} ${MODEL_FAILED}`");
    expect(heading.indexOf("modelDown ?")).toBeLessThan(heading.indexOf("No strong matches yet"));
    expect(h1.slice(h1.indexOf("</h1>"), h1.indexOf("</h1>") + 300))
      .toContain("{modelDown ? <button type=\"button\" id=\"band-retry\" class=\"btn\" {...busyBtn(Boolean(busy), () => void getModel())}>{GET_MODEL}</button> : null}");
    expect(app).toContain("const modelDown = !blank && ready && !failed && modelFailed && !vector;");
    expect(app).toContain('(failed && !checking) || modelDown ? " failed" : ""');
  });

  it("is said once: by the band's live heading when it newly shows the reason, otherwise from the retry", () => {
    // no announcement on every failure, which doubled the heading
    expect(app).not.toMatch(/if \(modelFailed\) announce\(MODEL_FAILED\)/);
    expect(app.match(/announce\(MODEL_FAILED\)/g)).toHaveLength(1);
    const get = app.slice(app.indexOf("async function getModel()"));
    const body = get.slice(0, get.indexOf("\n  }\n"));
    // the heading text stays the same on a retry from the band (and a failed search keeps its message), so say it there
    expect(body).toContain("const bandSays = !modelDown && !failed;");
    expect(body).toContain("catch { setModelFailed(true); if (!bandSays) announce(MODEL_FAILED); }");
    // a failure from the lower note unmounts that note's button, so focus moves to the band's retry unless the person moved on
    expect(body).toContain('else if (bandSays) window.setTimeout(() => { if (document.activeElement === document.body) document.getElementById("band-retry")?.focus(); }, 80);');
    // a search's failure is left to the heading, and update() announces nothing (a full-data search passes through the ranking line; a preview-gate repeat does not)
    const upd = app.slice(app.indexOf("async function update("));
    expect(upd.slice(0, upd.indexOf("\n  }\n"))).not.toContain("announce(");
  });

  it("gives the band's retry button the band's spacing and Find grants' band teal fill", () => {
    // 12px from the reason above and the line below: the block's .25rem gap plus .5rem
    expect(css).toContain(".answer-block { display: grid; gap: .25rem;");
    expect(css).toContain(".answer-block .btn { justify-self: start; margin-block: .5rem; padding-block: .5rem; }");
    expect(css).toContain(".btn.ask-go, .answer-block .btn { background: var(--band-btn); color: var(--on-band-btn); border-color: var(--band-btn); }");
    expect(css).toContain(".btn.ask-go:hover, .answer-block .btn:hover {");
    // still a .btn: the 44px target, the on-cloth focus ring inside the band, and the high-contrast border
    expect(css).toMatch(/\.btn \{\n[^}]*min-height: 44px;/);
    expect(css).toContain(".band :focus-visible { outline-color: var(--band-focus); }");
    expect(css).toMatch(/@media \(forced-colors: active\) \{\n\s*\.btn, /);
  });

  it("moves the button out of the lower note, so it isn't there twice", () => {
    expect(app).toContain("{!blank && ready && !vector && !modelDown ? (");
    expect(MODEL_FAILED).toContain("press the button");
  });
});

describe("the download, named beside Find grants", () => {
  it("says the size from the one place it is set", () => {
    expect(FIRST_DOWNLOAD).toBe("The first search downloads about 67 MB, once.");
  });

  it("shows only while the model isn't in this browser, and goes once a search brings it", () => {
    expect(app).toMatch(/ask-go[^\n]*\n\s*<\/div>\n\s*\{modelHere === false && !busy \? <p class="ask-note">\{FIRST_DOWNLOAD\}<\/p> : null\}/);
    expect(app).toContain("useEffect(() => { void modelCached().then(setModelHere); }, []);");
    expect(app.match(/setModelFailed\(false\);\s*setModelHere\(true\);/g)).toHaveLength(2); // update() and getModel()
  });

  it("says 'only the first time' only when it really is a download", () => {
    expect(app).not.toContain("This happens only the first time");
    expect(FIRST_TIME).toBe("This happens only the first time.");
    expect(app.match(/<ModelProgress dl=\{dl\} first=\{modelHere === false\} \/>/g)).toHaveLength(2);
    expect(app).toContain("MB.${modelHere === false ? ` ${FIRST_TIME}` : \"\"}");
  });
});

describe("modelCached", () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  const stub = (has: boolean, urls: string[]) => vi.stubGlobal("caches", {
    has: async () => has,
    open: async () => ({ keys: async () => urls.map((url) => ({ url })) }),
  });

  it("is false with no cache, an empty one, or one holding only the runtime and tokenizer", async () => {
    expect(await modelCached()).toBe(false); // node has no Cache Storage
    stub(false, []);
    expect(await modelCached()).toBe(false);
    stub(true, ["https://example.org/models/Xenova/bge-small-en-v1.5/tokenizer.json", "https://example.org/ort/ort-wasm.wasm"]);
    expect(await modelCached()).toBe(false);
  });
  it("is true once the model file is cached", async () => {
    stub(true, ["https://example.org/models/Xenova/bge-small-en-v1.5/onnx/model_fp16.onnx"]);
    expect(await modelCached()).toBe(true);
  });
  it("is false when the cache can't be read", async () => {
    vi.stubGlobal("caches", { has: async () => { throw new Error("SecurityError"); } });
    expect(await modelCached()).toBe(false);
  });
});

describe("a phone's first screen", () => {
  it("keeps one short line saying what this is, in place of the full lede", () => {
    const phone = css.slice(css.indexOf("/* ---------- phones and narrow tablets ---------- */"));
    const block = phone.slice(0, phone.indexOf("\n}\n"));
    expect(block).not.toContain(".lede { display: none; }");
    expect(block).toContain(".lede-long { display: none; }");
    expect(block).toContain(".lede-short { display: inline; }");
    expect(css).toMatch(/\n\.lede-short \{ display: none; \}/); // desktop keeps the full lede only
    expect(app).toContain('<span class="lede-short">{PHONE_LEDE}</span>');
    expect(PHONE_LEDE).toBe("Ranks grants against your mission and says why each fits. Free to try, no account needed.");
  });

  it("leads from the sample to the person's own search in one tap, without naming a heading phones hide", () => {
    const note = app.slice(app.indexOf('class={`note sample-results'));
    const block = note.slice(0, note.indexOf("</div>"));
    expect(block).toContain('<button type="button" class="btn" onClick={() => chooseExample("blank")}>Search with your own work</button>');
    expect(block).not.toContain("under Your organization");
    // the same action as the form's "Clear the sample"
    expect(src("form.tsx")).toContain('onClick={() => p.onExample("blank")}>Clear the sample</button>');
    expect(app).toContain("onExample: chooseExample,");
  });

  it("has no em dashes in the new copy", () => {
    for (const s of [PHONE_LEDE, FIRST_DOWNLOAD, FIRST_TIME, `Updated. ${NO_MODEL}`, "Search with your own work"]) expect(s).not.toMatch(/—/);
  });
});
