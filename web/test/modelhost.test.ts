// Where the matching model and ONNX runtime load from (src/modelhost.ts): beside the site by default, or from VITE_MODEL_ORIGIN.
import { describe, expect, it } from "vitest";
import { modelSource, moveOrtPaths } from "../src/modelhost";

const BASE = "https://grantmatcher.solutionsbyrich.com/";

describe("the model host", () => {
  it("changes nothing when no origin is set", () => {
    for (const unset of [undefined, "", "  "]) {
      expect(modelSource(unset, BASE)).toEqual({ modelPath: `${BASE}models/`, ortDir: null, remote: null });
    }
  });
  it("moves the model, the runtime and the hub fallback to the origin, so no other host is asked", () => {
    const s = modelSource("https://models.solutionsbyrich.com/", BASE);
    expect(s.modelPath).toBe("https://models.solutionsbyrich.com/models/");
    expect(s.ortDir).toBe("https://models.solutionsbyrich.com/ort/");
    expect(s.remote).toEqual({ host: "https://models.solutionsbyrich.com/", template: "models/{model}/" });
  });
  it("keeps the runtime file names transformers.js chose", () => {
    const jsd = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.0/dist/";
    expect(moveOrtPaths({ mjs: `${jsd}ort-wasm-simd-threaded.asyncify.mjs`, wasm: `${jsd}ort-wasm-simd-threaded.asyncify.wasm` }, "https://m.test/ort/"))
      .toEqual({ mjs: "https://m.test/ort/ort-wasm-simd-threaded.asyncify.mjs", wasm: "https://m.test/ort/ort-wasm-simd-threaded.asyncify.wasm" });
    expect(moveOrtPaths({ wasm: `${jsd}ort-wasm-simd-threaded.wasm` }, "https://m.test/ort/")).toEqual({ mjs: undefined, wasm: "https://m.test/ort/ort-wasm-simd-threaded.wasm" });
  });
});
