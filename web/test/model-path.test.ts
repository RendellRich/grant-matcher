// The model loads from this site and nowhere else. transformers.js checks a local model file only when its path is
// not a URL; with a full URL it skips that check and sends 1-byte Range requests to huggingface.co (and the host
// Hugging Face redirects to). A browser run confirmed it; these read the sources, since the tests have no browser.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { modelSource } from "../src/modelhost";

const src = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

describe("the model path the page hands the worker", () => {
  it("is the site's path, not a full URL", () => {
    const post = src("embed.ts").match(/postMessage\(\{[^\n]*\}\)/)![0];
    expect(post).toContain("new URL(import.meta.env.BASE_URL, location.href).pathname");
    expect(post).not.toContain("BASE_URL, location.href).href");
  });
  it("is read as a local model only: a missing models folder fails instead of downloading from Hugging Face", () => {
    const w = src("embed-worker.ts");
    expect(w).toContain("env.allowLocalModels = true");
    // Remote lookups only in origin mode (VITE_MODEL_ORIGIN), where "remote" is the model host itself (src/modelhost.ts).
    expect(w).toContain("env.allowRemoteModels = !!src.remote");
    expect(w).not.toMatch(/env\.allowRemoteModels = true/);
    expect(w).not.toMatch(/huggingface\.co\//);
    expect(modelSource(undefined, "/grant-matcher/").remote).toBeNull(); // the default build is not remote
  });
});
