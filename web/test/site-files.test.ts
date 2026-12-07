// The files that tell search engines and Cloudflare Pages about the new address (web/public, web/index.html).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const HOST = "https://grantmatcher.solutionsbyrich.com/";
const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

describe("the site files for the new address", () => {
  it("puts the canonical tag in the page source, so the GitHub Pages and Cloudflare builds both point at the new address", () => {
    expect(read("index.html").match(/rel="canonical"/g)).toHaveLength(1);
    expect(read("index.html")).toContain(`<link rel="canonical" href="${HOST}" />`);
    expect(read("vite.config.ts")).not.toContain('rel="canonical"'); // no second copy added at build time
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
