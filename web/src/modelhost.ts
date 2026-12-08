// Where the matching model and the ONNX runtime come from. Unset VITE_MODEL_ORIGIN keeps the model beside the
// site and the runtime on jsDelivr (transformers.js's own default). Set it (build time, for example
// https://models.solutionsbyrich.com) and both load from that origin instead: <origin>/models/ and <origin>/ort/.
// The host must send Access-Control-Allow-Origin for the site (docs/hosting-move.md).
// transformers.js asks its "remote host" for tokenizer_config.json even when the model is local, because a local
// URL skips its own existence check. With an origin set we make that host our own, so Hugging Face is never contacted.
export type ModelSource = { modelPath: string; ortDir: string | null; remote: { host: string; template: string } | null };
export function modelSource(origin: string | undefined, base: string): ModelSource {
  const o = (origin ?? "").trim().replace(/\/+$/, "");
  return o
    ? { modelPath: `${o}/models/`, ortDir: `${o}/ort/`, remote: { host: `${o}/`, template: "models/{model}/" } }
    : { modelPath: `${base}models/`, ortDir: null, remote: null };
}

// Keeps the file names transformers.js picked (it chooses the asyncify or the plain build by browser) and moves them to ortDir.
export function moveOrtPaths(paths: { mjs?: string; wasm?: string }, ortDir: string): { mjs?: string; wasm?: string } {
  const swap = (u?: string) => (u ? ortDir + u.slice(u.lastIndexOf("/") + 1) : u);
  return { mjs: swap(paths.mjs), wasm: swap(paths.wasm) };
}

/** Whether the model file is downloading, after one transformers.js progress event. The worker's "alive" beat stops
 *  while it is (embed-worker.ts), so a download whose bytes stop goes silent and embed.ts's timer fails it; the
 *  runtime wasm and its compile, which report nothing, still beat. Other files' events leave it as it was. */
export function modelDownloading(was: boolean, p: { status: string; file?: string }): boolean {
  if (!p.file?.endsWith(".onnx")) return was;
  if (p.status === "done") return false;
  return ["initiate", "download", "progress"].includes(p.status) || was;
}
