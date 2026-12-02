// The export's files, read the way the weekly email reads them (weekly-email/index.ts), without the vectors. Shared by the
// deadline reminders and the weekly email's "Changed on your shortlist" check (web/src/server/stale-guard.ts lookupForKeys).
import type { Files, Meta } from "../../../web/src/server/stale-guard";

async function parse<T>(res: Response): Promise<T> {
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    return JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).text()) as T;
  }
  return JSON.parse(new TextDecoder().decode(bytes)) as T;
}

/** The export in the private `data` bucket, read with the service role. */
export function exportFiles(base: string, serviceKey: string): Files {
  const service = { Authorization: `Bearer ${serviceKey}`, apikey: serviceKey, "Content-Type": "application/json" };
  const storage = `${base}/storage/v1/object`;
  const data = (name: string) => fetch(`${storage}/authenticated/data/${name}`, { headers: service });
  return {
    async names() {
      const res = await fetch(`${storage}/list/data`, { method: "POST", headers: service, body: JSON.stringify({ prefix: "", limit: 1000, offset: 0 }) });
      if (!res.ok) throw new Error(`list ${res.status}`);
      return new Set(((await res.json()) as { name: string }[]).map((r) => r.name));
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
