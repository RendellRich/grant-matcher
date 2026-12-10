// The light or dark button: the dark values written twice in styles.css stay the same, the head script sets the choice
// before the first paint and never inside ETO's frame, the cookie is shared only on solutionsbyrich.com, and the button
// is a real toggle that embed mode never shows.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { cookieTheme, isTheme, THEME_COLOR, THEME_KEY, themeCookie } from "../src/theme";

const WEB = join(__dirname, "..");
const read = (f: string) => readFileSync(join(WEB, f), "utf8").split(String.fromCharCode(13)).join("");
const css = read("src/styles.css");
const html = read("index.html");

const block = (start: string) => {
  const from = css.indexOf(start);
  expect(from, start).toBeGreaterThan(-1);
  const body = css.slice(css.indexOf("{", from + start.length - 1) + 1);
  return body.slice(0, body.indexOf("}")).split("\n").map((l) => l.trim()).filter(Boolean);
};

describe("the theme tokens", () => {
  it("writes the same dark values for the system setting and for the button", () => {
    const system = block(':root:not([data-theme="light"]) {');
    const chosen = block(':root[data-theme="dark"] {');
    expect(system.length).toBeGreaterThan(15);
    expect(chosen).toEqual(system);
  });

  it("draws the band only from band colors, so the theme can change it in one place", () => {
    const rules = css.split("\n").filter((l) => !/^\s*--/.test(l));
    expect(rules.filter((l) => l.includes("rgb(255 255 255"))).toEqual([]);
    expect(css).toContain(".band { background: var(--band); color: var(--on-band); border-bottom: 1px solid var(--band-edge); }");
    expect(css).not.toMatch(/color: #0b1220/);
  });

  it("puts the system's dark values behind a light choice", () => {
    expect(css).toMatch(/@media \(prefers-color-scheme: dark\) \{\n  :root:not\(\[data-theme="light"\]\) \{/);
  });
});

describe("the head script", () => {
  const start = html.indexOf("<script>");
  const script = html.slice(start, html.indexOf("</script>", start));

  it("runs before the app and its styles load", () => {
    expect(start).toBeGreaterThan(-1);
    expect(start).toBeLessThan(html.indexOf("</head>"));
    expect(start).toBeLessThan(html.indexOf('<script type="module"'));
    expect(start).toBeGreaterThan(html.lastIndexOf('<meta name="theme-color"'));
  });

  it("reads the same key and cookie as src/theme.ts, and leaves ETO's frame alone", () => {
    expect(script).toContain(`localStorage.getItem("${THEME_KEY}")`);
    expect(script).toContain("gm-theme=(light|dark)");
    expect(script).toMatch(/embed=.*window\.parent !== window\) return/);
    expect(script).toContain(`"${THEME_COLOR.dark}"`);
    expect(THEME_COLOR.light).toBe(THEME_COLOR.dark); // the SBR top bar is the same in both themes
  });
});

describe("the saved choice", () => {
  it("shares the cookie across solutionsbyrich.com only", () => {
    expect(themeCookie("dark", "grantmatcher.solutionsbyrich.com")).toBe("gm-theme=dark; Path=/; Max-Age=31536000; SameSite=Lax; Domain=solutionsbyrich.com; Secure");
    expect(themeCookie("light", "solutionsbyrich.com")).toContain("Domain=solutionsbyrich.com");
    expect(themeCookie("light", "localhost")).toBe("gm-theme=light; Path=/; Max-Age=31536000; SameSite=Lax");
    expect(themeCookie("light", "notsolutionsbyrich.com")).not.toContain("Domain");
  });

  it("reads only light or dark back from the cookie", () => {
    expect(cookieTheme("a=1; gm-theme=dark; b=2")).toBe("dark");
    expect(cookieTheme("gm-theme=light")).toBe("light");
    expect(cookieTheme("gm-theme=blue")).toBeNull();
    expect(cookieTheme("xgm-theme=dark")).toBeNull();
    expect(isTheme("dark")).toBe(true);
    expect(isTheme("system")).toBe(false);
  });
});

describe("the button", () => {
  it("is a toggle with a name, and embed mode never shows it", () => {
    const ui = read("src/ui.tsx");
    expect(ui).toMatch(/class="band-btn theme-btn" aria-pressed=\{dark\}/);
    expect(ui).toContain('<span class="sr-only">Dark mode</span>');
    expect(read("src/app.tsx")).toContain("{embedded ? null : <ThemeToggle />}");
  });

  it("is listed on the Privacy page and in the data inventory", () => {
    expect(read("../docs/data-inventory.md")).toContain("`gm-theme`");
    expect(read("../docs/policies/privacy.md")).toMatch(/light or dark/);
  });
});
