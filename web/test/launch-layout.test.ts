// Layout promises from the December 5 launch check that a browser measured: 320px tabs, focus under the pinned
// Update matches bar, and 44px skip links. These read the sources, since the tests have no layout engine.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const src = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const css = src("styles.css");

describe("the narrow results tabs", () => {
  it("let both columns shrink and put a count that doesn't fit under its label", () => {
    expect(css).toContain(".tabs { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));");
    const tab = css.match(/\n  \.tabs \[role="tab"\] \{[^}]*\}/)![0];
    expect(tab).toContain("flex-wrap: wrap");
    expect(tab).not.toContain("nowrap");
  });
});

describe("focus and the pinned Update matches bar", () => {
  it("pads the form's scroll area by the bar's measured height, and the page's on a phone", () => {
    expect(css).toMatch(/\.profile-panel \{[^}]*scroll-padding-bottom: calc\(var\(--apply-h, 8rem\) \+ 4px\)/);
    expect(css).toMatch(/html:has\(\.phone-dock\):has\(\.profile-panel\.open\) \{ scroll-padding-bottom: calc\(var\(--apply-h/);
    expect(src("form.tsx")).toContain('setProperty("--apply-h"');
    expect(src("form.tsx")).toContain('<div class="apply" ref={applyRef}>');
  });
});

describe("skip links", () => {
  it("are 44px whether or not they have focus", () => {
    expect(css).toMatch(/\n\.skip-link, \.skip \{[^}]*min-height: 44px/);
  });
});

describe("the selected tab while the underline moves", () => {
  it("keeps its cloth fill, so its white label never sits on paper (about 1.1:1)", () => {
    expect(css).toMatch(/\n\.tabs \[role="tab"\]\[aria-selected="true"\] \{ background: var\(--cloth\); color: var\(--on-cloth\); \}/);
    // no later rule (the old .tabs.inked one) swaps the fill for paper once script runs
    expect(css).not.toMatch(/aria-selected="true"\][^{]*\{[^}]*background: var\(--paper\)/);
    expect(css).not.toContain(".inked");
  });
  it("slides only a thin underline, by transform and width, and marks the tab in forced colors", () => {
    const ink = css.match(/\n\.tab-ink \{[^}]*\}/)![0];
    expect(ink).toContain("height: 3px");
    expect(css).toMatch(/\.motion \.tab-ink \{ transition: transform [^;]*, width [^;]*; \}/);
    expect(css).toMatch(/@media \(forced-colors: active\) \{[^@]*\.tab-ink \{ forced-color-adjust: none; background: Highlight; \}/);
    expect(src("app.tsx")).not.toContain("ink.style.height");
  });
});
