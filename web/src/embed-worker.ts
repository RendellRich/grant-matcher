// Turns a mission into a vector in the visitor's browser, off the main thread.
// Same model as grantmatch/embed.py (BAAI/bge-small-en-v1.5, CLS pooling, unit length); the fp16 ONNX
// export matches fastembed's vectors to within a tenth of a score point.
import { env, pipeline, type FeatureExtractionPipeline } from "@huggingface/transformers";
import { modelDownloading, modelSource, moveOrtPaths } from "./modelhost";

const MODEL = "Xenova/bge-small-en-v1.5";
let extractor: Promise<FeatureExtractionPipeline> | null = null;
let downloading = false; // the model file is on its way (modelDownloading); the beat waits meanwhile

function load(base: string) {
  if (!extractor) {
    // The deploy puts the model beside the site, or on VITE_MODEL_ORIGIN. The Hugging Face hub is never used: remote lookups
    // happen only in origin mode, and then "remote" is that same model host (src/modelhost.ts). In the default build the
    // model is read from the site as a local path, and a missing models/ folder fails visibly instead of downloading.
    const src = modelSource(import.meta.env.VITE_MODEL_ORIGIN, base);
    env.localModelPath = src.modelPath;
    if (src.remote) {
      env.remoteHost = src.remote.host;
      env.remotePathTemplate = src.remote.template;
    }
    const wasm = env.backends.onnx.wasm as { wasmPaths?: unknown } | undefined;
    if (src.ortDir && wasm && typeof wasm.wasmPaths === "object" && wasm.wasmPaths) {
      wasm.wasmPaths = moveOrtPaths(wasm.wasmPaths as { mjs?: string; wasm?: string }, src.ortDir);
    }
    env.allowLocalModels = true;
    env.allowRemoteModels = !!src.remote; // false by default; true only so the lookup reaches the model host above
    extractor = pipeline("feature-extraction", MODEL, {
      dtype: "fp16",
      device: "wasm",
      progress_callback: (p: { status: string; file?: string; loaded?: number; total?: number }) => {
        downloading = modelDownloading(downloading, p);
        if (p.status === "progress" && p.file?.endsWith(".onnx")) {
          postMessage({ type: "progress", loaded: p.loaded ?? 0, total: p.total ?? 0 });
        }
      },
    }) as Promise<FeatureExtractionPipeline>;
    extractor.catch(() => { extractor = null; });
  }
  return extractor;
}

/** How often the worker says it is still working. Only the model file reports progress; the 27 MB ONNX runtime wasm
 *  that loads after it, and its compile, report nothing, so this keeps embed.ts's silence timer (SILENCE_MS) from
 *  failing a slow phone there. It skips while the model file downloads: there only progress counts, so a stalled
 *  download still times out. */
const ALIVE_MS = 15_000;

onmessage = async (e: MessageEvent<{ id: number; text: string; base: string }>) => {
  const { id, text, base } = e.data;
  const alive = setInterval(() => { if (!downloading) postMessage({ type: "alive" }); }, ALIVE_MS);
  try {
    const ext = await load(base);
    const out = await ext(text, { pooling: "cls", normalize: true });
    postMessage({ type: "vector", id, vector: Array.from(out.data as Float32Array) });
  } catch (err) {
    postMessage({ type: "error", id, message: err instanceof Error ? err.message : String(err) });
  } finally {
    clearInterval(alive);
    downloading = false; // a failed or finished load leaves nothing behind for the next try
  }
};
