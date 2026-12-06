// Collects what goes in the public model bucket (models.solutionsbyrich.com): the matching model and the ONNX
// runtime files transformers.js asks for, into model-bucket/{models,ort}/. Upload that folder's contents to the
// bucket by hand (docs/hosting-move.md). Run `npm run model` first. The ort files must match the installed
// onnxruntime-web version, so re-stage and re-upload whenever @huggingface/transformers is updated.
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";

const out = "model-bucket";
rmSync(out, { recursive: true, force: true });
if (!existsSync("public/models")) throw new Error("public/models is missing: run `npm run model` first");
mkdirSync(join(out, "ort"), { recursive: true });
cpSync("public/models", join(out, "models"), { recursive: true });
for (const f of ["ort-wasm-simd-threaded.asyncify.mjs", "ort-wasm-simd-threaded.asyncify.wasm", "ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"]) {
  cpSync(join("node_modules/onnxruntime-web/dist", f), join(out, "ort", f));
}
console.log(`staged ${out}/ (models and ort)`);
