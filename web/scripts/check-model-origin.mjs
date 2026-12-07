// Before the Cloudflare copy is published: asks the model host for every file in model-bucket/ (npm run stage-model-bucket)
// and fails if one is missing, a different size, or sent without CORS for the site. The runtime files depend on the
// installed onnxruntime-web, so this catches a transformers.js update that was not re-uploaded.
// usage: node scripts/check-model-origin.mjs <model origin> <site origin>
import { readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

const [origin, site] = process.argv.slice(2).map((s) => s?.replace(/\/+$/, ""));
if (!origin || !site) throw new Error("usage: check-model-origin.mjs <model origin> <site origin>");
const root = "model-bucket";
const files = [];
(function walk(d) {
  for (const e of readdirSync(d, { withFileTypes: true })) (e.isDirectory() ? walk(join(d, e.name)) : files.push(join(d, e.name)));
})(root);

let bad = 0;
for (const f of files) {
  const rel = relative(root, f).split(sep).join("/");
  const want = statSync(f).size;
  const res = await fetch(`${origin}/${rel}`, { headers: { Range: "bytes=0-0", Origin: site, "Accept-Encoding": "identity" } });
  await res.body?.cancel();
  const got = Number(/\/(\d+)$/.exec(res.headers.get("content-range") ?? "")?.[1] ?? res.headers.get("content-length"));
  const cors = res.headers.get("access-control-allow-origin");
  const problem = !res.ok ? `HTTP ${res.status}` : got !== want ? `size ${got}, expected ${want}` : cors !== site && cors !== "*" ? `CORS ${cors ?? "missing"}` : "";
  console.log(`${problem ? "FAIL" : "ok  "} ${rel}${problem ? `  ${problem}` : ""}`);
  if (problem) bad++;
}
if (bad) { console.error(`${bad} of ${files.length} files are not right on ${origin}`); process.exit(1); }
