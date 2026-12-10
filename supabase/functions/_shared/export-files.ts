// The export's files, read the way the weekly email reads them (weekly-email/index.ts), without the vectors. Shared by the
// deadline reminders and the weekly email's "Changed on your shortlist" check (web/src/server/stale-guard.ts lookupForKeys).
import type { Files, Meta } from "../../../web/src/server/stale-guard";
import type { BlobStore } from "../../../web/src/server/blobstore";

async function parse<T>(res: Response): Promise<T> {
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    return JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).text()) as T;
  }
  return JSON.parse(new TextDecoder().decode(bytes)) as T;
}

/** The export in the private store: the Supabase bucket `data` or the R2 bucket (web/src/server/blobstore.ts). */
export function exportFiles(store: BlobStore): Files {
  const data = (name: string) => store.get(name);
  return {
    async names() {
      return new Set((await store.list()).keys());
    },
    async meta() {
      const res = await data("meta.json");
      if (!res.ok) throw new Error(`meta.json ${res.status}`);
      return parse<Meta>(res);
    },
    async records(name) {
      // A foundation file has a slim copy, the one the search and the weekly email read.
      for (const file of name.startsWith("foundations-") ? [`${name}.slim.json.gz`, `${name}.json.gz`] : [`${name}.json.gz`]) {
        const res = await data(file);
        if (res.status === 404 || res.status === 400) continue;
        if (!res.ok) throw new Error(`${file} ${res.status}`);
        return (await parse<{ records: Record<string, unknown>[] }>(res)).records;
      }
      return null;
    },
    async foundationStates() {
      const res = await data("foundation-states.json");
      if (res.status === 404 || res.status === 400) return null;
      if (!res.ok) throw new Error(`foundation-states ${res.status}`);
      return parse<Record<string, string[]>>(res);
    },
  };
}
