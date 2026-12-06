import { defineConfig } from "vite";
import preact from "@preact/preset-vite";

// GitHub Pages serves the site from /grant-matcher/; BASE overrides it for other hosts.
// The canonical tag goes only into the Cloudflare Pages build (npm run build:cf uses --mode cf), so the GitHub Pages
// copy never points search engines at an address that may not serve the site yet.
const CANONICAL = '<link rel="canonical" href="https://grantmatcher.solutionsbyrich.com/" />';
const canonical = (mode: string) => ({
  name: "canonical-link",
  transformIndexHtml: (html: string) => (mode === "cf" ? html.replace("</head>", `  ${CANONICAL}\n  </head>`) : html),
});

export default defineConfig(({ mode }) => ({
  base: process.env.BASE ?? "/grant-matcher/",
  plugins: [preact(), canonical(mode)],
  worker: { format: "es" },
  build: { target: "es2022", chunkSizeWarningLimit: 1200 },
  test: { include: ["test/**/*.test.ts"] },
}) as never);
