// The files that tell search engines and Cloudflare Pages about the new address (web/public, web/index.html).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ALLOWED_PARENTS } from "../src/parent";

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
  it("lets only this site and the pages allowed to embed it frame it", () => {
    const rule = read("public/_headers").match(/^\/\*\n((?: {2}.*\n?)+)/m)![1]; // the headers for every path
    const csp = rule.match(/^  Content-Security-Policy: frame-ancestors (.*)$/m)![1].split(" ");
    expect(csp[0]).toBe("'self'");
    expect(csp.slice(1).sort()).toEqual([...ALLOWED_PARENTS].sort()); // every ETO origin, and nothing more
  });
});

describe("a failed Cloudflare deploy", () => {
  const flow = read("../.github/workflows/deploy-site.yml");
  const step = (name: string) => flow.slice(flow.indexOf(`- name: ${name}`)).split(/\n      - name: /)[0];
  it("still never fails the run, while GitHub Pages is the copy ETO frames", () => {
    for (const s of ["Build the Cloudflare Pages copy", "Push the Cloudflare Pages copy", "Say that the Cloudflare deploy failed"]) {
      expect(step(s)).toContain("continue-on-error: true");
    }
  });
  it("is said in the run, naming the step", () => {
    expect(step("Build the Cloudflare Pages copy")).toContain("id: cfbuild");
    expect(step("Push the Cloudflare Pages copy")).toContain("id: cfpush");
    const say = step("Say that the Cloudflare deploy failed");
    expect(say).toContain("if: always() && (steps.cfbuild.outcome == 'failure' || steps.cfpush.outcome == 'failure')");
    expect(say).toContain('echo "::error::');
    expect(say).toContain('>> "$GITHUB_STEP_SUMMARY"');
    expect(say).not.toMatch(/exit [1-9]/);
  });
});
