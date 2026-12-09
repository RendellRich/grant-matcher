// Prepares the Cloudflare Pages copy of the site (npm run build:cf). Pages takes files up to 25 MiB and 20,000 files,
// so the model (public/models) and the bundled ONNX runtime wasm stay out of the upload: they load from
// VITE_MODEL_ORIGIN (see src/modelhost.ts and docs/hosting-move.md). Fails the build if anything left is over a limit.
import { copyFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";

const dist = process.argv[2] ?? "dist-cf";
const MAX_FILE = 25 * 1024 * 1024;
const MAX_FILES = 20000;

// Pages answers 404 for unknown paths only when the upload has a 404.html (otherwise it serves index.html with 200).
copyFileSync(new URL("404.html", import.meta.url), join(dist, "404.html"));
rmSync(join(dist, "models"), { recursive: true, force: true });
for (const f of readdirSync(join(dist, "assets"))) if (f.endsWith(".wasm")) rmSync(join(dist, "assets", f));

const files = [];
(function walk(d) {
  for (const e of readdirSync(d, { withFileTypes: true })) {
    const p = join(d, e.name);
    if (e.isDirectory()) walk(p);
    else files.push([p, statSync(p).size]);
  }
})(dist);
files.sort((a, b) => b[1] - a[1]);
console.log(`${files.length} files in ${dist}; largest:`);
for (const [p, n] of files.slice(0, 5)) console.log(`  ${n} ${p}`);
const bad = files.filter(([, n]) => n >= MAX_FILE);
if (bad.length || files.length >= MAX_FILES) {
  console.error(`Over the Cloudflare Pages limits: ${bad.map(([p]) => p).join(", ") || files.length + " files"}`);
  process.exit(1);
}
