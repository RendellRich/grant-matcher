import { defineConfig } from "vite";
import preact from "@preact/preset-vite";
import { FREE_SHOWN, META_DESCRIPTION, OPERATOR, VISITOR_SHOWS } from "./src/plancopy";

// GitHub Pages serves the site from /grant-matcher/; BASE overrides it for other hosts.
// The canonical tag is in index.html, so both builds point search engines at the new address.
// The landing text in index.html takes its numbers from plancopy.ts here, so it can't drift from the app.
const copy: Record<string, string> = { META_DESCRIPTION, OPERATOR, VISITOR_SHOWS, FREE_SHOWN: `the ${FREE_SHOWN} best matches` };
export const landingCopy = { name: "landing-copy", transformIndexHtml: (html: string) => html.replace(/\{\{(\w+)\}\}/g, (_, k) => copy[k] ?? `{{${k}}}`) };

export default defineConfig(() => ({
  base: process.env.BASE ?? "/grant-matcher/",
  plugins: [preact(), landingCopy],
  worker: { format: "es" },
  build: { target: "es2022", chunkSizeWarningLimit: 1200 },
  test: { include: ["test/**/*.test.ts"] },
}) as never);
