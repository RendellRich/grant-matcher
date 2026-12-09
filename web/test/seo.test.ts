// What a reader that runs no scripts gets from the first response: one H1, the Grants.gov notice, labels and structured
// data; and that the Cloudflare build ships a 404.html. The page source is run through the same copy step the build uses.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { landingCopy } from "../vite.config";
import { FREE_SHOWN, META_DESCRIPTION, OPERATOR, VISITOR_SHOWN } from "../src/plancopy";

const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const html = landingCopy.transformIndexHtml(read("index.html"));
const meta = (attr: string, name: string) => html.match(new RegExp(`<meta ${attr}="${name}" content="([^"]*)"`))?.[1];

describe("the page before scripts run", () => {
  it("has one H1 and no unfilled copy tokens", () => {
    expect(html.match(/<h1[ >]/g)).toHaveLength(1);
    expect(html).toContain("<h1>Grant Matcher: grant search for small nonprofits</h1>");
    expect(html).not.toContain("{{");
  });
  it("says the plan numbers from plancopy.ts", () => {
    expect(html).toContain(`You see the ${VISITOR_SHOWN} best matches with no account, the ${FREE_SHOWN} best matches in each list with a free account, and every match with Pro.`);
  });
  it("carries the Grants.gov notice word for word, and the plain links", () => {
    expect(html).toContain("<p>This product uses the Grants.gov API but is not endorsed or certified by the U.S. Department of Health and Human Services.</p>");
    expect(html).toContain('href="https://solutionsbyrich.com/grant-matcher/"');
    expect(html).toContain('href="https://solutionsbyrich.com/grant-matcher/privacy/"'); // real pages: crawlers drop the part after a #
    expect(html).toContain('href="https://solutionsbyrich.com/grant-matcher/terms/"');
    expect(html).toContain(`<p>${OPERATOR}</p>`); // the footer's line, from plancopy.ts
    expect(read("index.html")).not.toContain("Solutions by Rich LLC</p>");
    expect(html).toContain("<noscript>");
  });
  it("is dropped when the app mounts", () => {
    expect(html).toContain('<main id="gm-static"');
    expect(read("src/main.tsx")).toContain('document.getElementById("gm-static")?.remove()');
  });
  it("has no em dashes", () => expect(html.includes("—")).toBe(false));
});

describe("the page labels", () => {
  it("keeps the description between 70 and 160 characters", () => {
    const d = meta("name", "description")!;
    expect(d).toBe(META_DESCRIPTION);
    expect(d.length).toBeGreaterThanOrEqual(70);
    expect(d.length).toBeLessThanOrEqual(160);
  });
  it("has the open graph and twitter tags", () => {
    expect(meta("property", "og:type")).toBe("website");
    expect(meta("property", "og:title")).toBeTruthy();
    expect(meta("property", "og:description")).toBe(META_DESCRIPTION);
    expect(meta("property", "og:url")).toBe("https://grantmatcher.solutionsbyrich.com/");
    expect(meta("property", "og:image")).toBe("https://grantmatcher.solutionsbyrich.com/og-image.png");
    expect(meta("name", "twitter:card")).toBe("summary_large_image");
    const png = readFileSync(new URL("../public/og-image.png", import.meta.url));
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
  });
  it("has one valid WebApplication block with true facts only", () => {
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    expect(blocks).toHaveLength(1);
    const j = JSON.parse(blocks[0][1]);
    expect(j).toMatchObject({ "@type": "WebApplication", name: "Grant Matcher", applicationCategory: "BusinessApplication", operatingSystem: "Web", isAccessibleForFree: true, description: META_DESCRIPTION });
    expect(j.offers).toMatchObject({ "@type": "Offer", price: "0" });
    expect(j.provider).toEqual({ "@type": "Organization", name: "Solutions by Rich LLC", url: "https://solutionsbyrich.com" });
    expect(Object.keys(j).filter((k) => /^(aggregateRating|review|userCount|interactionStatistic)$/i.test(k))).toEqual([]);
  });
});

describe("the Cloudflare build", () => {
  it("puts a 404.html in dist-cf, with a heading and a link home", () => {
    expect(read("scripts/slim-dist.mjs")).toContain('join(dist, "404.html")');
    const p = read("scripts/404.html");
    expect(p).toContain("<h1>Page not found</h1>");
    expect(p).toContain('<a href="/">');
  });
});
