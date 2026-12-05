// Terms and Privacy links: on sign-in and in the footer, pointing at the routes the app really has.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LegalLinks } from "../src/legallinks";

const hrefs = (node: unknown): string[] => {
  const n = node as { props?: { href?: string; children?: unknown } } | unknown[] | null;
  if (Array.isArray(n)) return n.flatMap(hrefs);
  if (!n || typeof n !== "object") return [];
  return [...(n.props?.href ? [n.props.href] : []), ...hrefs(n.props?.children)];
};
const src = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");

describe("the Plans, Terms and Privacy links", () => {
  it("go to #/terms and #/privacy, which main.tsx draws", () => {
    expect(hrefs(LegalLinks({ newTab: true }))).toEqual(["#/plans", "#/terms", "#/privacy"]);
    expect(hrefs(LegalLinks({ plans: false }))).toEqual(["#/terms", "#/privacy"]); // the payment step
    expect(src("main.tsx")).toContain('page === "plans" ? <PlansPage />');
    const main = src("main.tsx");
    expect(main).toContain('page === "privacy" ? <PrivacyPage />');
    expect(main).toContain('page === "terms" ? <TermsPage />');
  });
  it("appear on the sign-in dialog and in the footer, as 44px links", () => {
    expect(src("signin.tsx")).toContain("<LegalLinks newTab />");
    expect(src("app.tsx")).toContain("<LegalLinks />");
    expect(src("styles.css")).toMatch(/\.legal-link \{[^}]*min-height: 44px/);
  });
});
