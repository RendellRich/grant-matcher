// Main-thread side of the embedding worker. One request at a time; the newest wins.
export type ModelProgress = { loaded: number; total: number };

/** How long the worker may say nothing before every waiting call fails. Every message starts it again: progress while
 *  the model file downloads, and the worker's "alive" beat (embed-worker.ts) through the silent runtime download and
 *  compile, so a slow phone keeps going as long as the worker is working. */
export const SILENCE_MS = 90_000;

let worker: Worker | null = null;
let next = 0;
const waiting = new Map<number, { resolve: (v: number[]) => void; reject: (e: Error) => void }>();
let onProgress: ((p: ModelProgress) => void) | null = null;
let silence: ReturnType<typeof setTimeout> | undefined;

/** The worker died or went quiet: every waiting call fails, and the next call starts a new worker. */
function fail(message: string) {
  clearTimeout(silence);
  worker?.terminate();
  worker = null;
  const calls = [...waiting.values()];
  waiting.clear();
  for (const w of calls) w.reject(new Error(message));
}

function listen() {
  clearTimeout(silence);
  if (waiting.size) silence = setTimeout(() => fail("The matching model stopped answering."), SILENCE_MS);
}

function ensure(): Worker {
  if (!worker) {
    worker = new Worker(new URL("./embed-worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e) => {
      const m = e.data;
      if (m.type === "progress") onProgress?.({ loaded: m.loaded, total: m.total });
      else if (m.type !== "alive") {
        const w = waiting.get(m.id);
        waiting.delete(m.id);
        if (m.type === "vector") w?.resolve(m.vector);
        else w?.reject(new Error(m.message));
      }
      listen();
    };
    worker.onerror = () => fail("The matching model could not start.");
    worker.onmessageerror = () => fail("The matching model sent something unreadable.");
  }
  return worker;
}

/** Whether the model library's cache (transformers.js's default "transformers-cache") already holds the model file.
 *  It reports download progress even when reading that cache, so this is how a return visit isn't told about a
 *  download it won't make. Any doubt counts as not cached. */
export async function modelCached(): Promise<boolean> {
  try {
    if (typeof caches === "undefined" || !(await caches.has("transformers-cache"))) return false;
    return (await (await caches.open("transformers-cache")).keys()).some((r) => new URL(r.url).pathname.endsWith(".onnx"));
  } catch {
    return false;
  }
}

export function embedMission(text: string, progress: (p: ModelProgress) => void): Promise<number[]> {
  onProgress = progress;
  const id = ++next;
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    // A path, not a full URL: transformers.js only checks a local model file when the path is not a URL, and otherwise
    // asks huggingface.co for its size. The worker reads the model from this same site either way.
    ensure().postMessage({ id, text, base: new URL(import.meta.env.BASE_URL, location.href).pathname });
    listen();
  });
}
