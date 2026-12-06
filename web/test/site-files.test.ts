// The files that tell search engines and Cloudflare Pages about the new address (web/public, web/index.html).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const HOST = "https://grantmatcher.solutionsbyrich.com/";
const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

describe("the site files for the new address", () => {
  it("puts the canonical tag only in the Cloudflare build (--mode cf), not in the page source or the GitHub Pages build", () => {
    expect(read("index.html")).not.toContain("canonical");
    expect(read("vite.config.ts")).toContain(`<link rel="canonical" href="${HOST}" />`);
    expect(read("package.json")).toMatch(/"build:cf": "[^"]*--mode cf /);
    expect(read("package.json")).toMatch(/"build": "tsc --noEmit && vite build"/);
  });
  it("lets crawlers in and points at the sitemap", () => {
    const r = read("public/robots.txt");
    expect(r).toMatch(/^User-agent: \*\nAllow: \/$/m);
    expect(r).not.toMatch(/Disallow/);
    expect(r).toContain(`Sitemap: ${HOST}sitemap.xml`);
  });
  it("lists only the home page, since the # views are not separate pages", () => {
    const locs = [...read("public/sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(locs).toEqual([HOST]);
  });
  it("caches built files for a year and the page and data not at all", () => {
    const h = read("public/_headers");
    expect(h).toMatch(/\/assets\/\*\n  Cache-Control: public, max-age=31536000, immutable/);
    expect(h).toMatch(/\/index\.html\n  Cache-Control: no-cache/);
    expect(h.match(/^\S.*$/gm)!.filter((l) => !l.startsWith("#")).length).toBeLessThanOrEqual(100); // Pages allows 100 rules
  });
});
