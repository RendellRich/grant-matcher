// Where the private export lives: the Supabase bucket "data", or a private Cloudflare R2 bucket.
//
// Why R2: every cold start of the search function, and every weekly email and reminder run, reads the export again
// (about 14 MB for a Florida search). Supabase's Free plan counts those reads as cached egress, 5 GB a month, and
// the November 2026 cycle used 6 GB. R2 charges nothing for reads out (docs/r2-data.md).
//
// The functions use R2 when all four secrets are set (R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID,
// R2_SECRET_ACCESS_KEY), else the Supabase bucket, so nothing changes until the secrets are set and the export is
// in R2. Every R2 request is a presigned URL (AWS Signature Version 4, query form, UNSIGNED-PAYLOAD), signed here with
// Web Crypto so no library is bundled; a Pro account's short-lived links are the same kind of URL.

export interface BlobStore {
  readonly kind: "supabase" | "r2";
  /** Every file's name and tag. The tag changes when the file is replaced. */
  list(): Promise<Map<string, string>>;
  /** The file's response, as fetch gives it: callers read the status (404 when it isn't there). */
  get(name: string): Promise<Response>;
  /** Links that read each file for `seconds`, by name. A name that can't be signed is left out. */
  sign(names: string[], seconds: number): Promise<Map<string, string>>;
}

export const BUCKET = "data";

/** The Supabase bucket "data", read with the service role. */
export function supabaseStore(base: string, serviceKey: string): BlobStore {
  const service = { Authorization: `Bearer ${serviceKey}`, apikey: serviceKey };
  const storage = `${base}/storage/v1/object`;
  return {
    kind: "supabase",
    async list() {
      const res = await fetch(`${storage}/list/${BUCKET}`, {
        method: "POST", headers: { ...service, "Content-Type": "application/json" },
        body: JSON.stringify({ prefix: "", limit: 1000, offset: 0, sortBy: { column: "name", order: "asc" } }),
      });
      if (!res.ok) throw new Error(`list ${res.status}`);
      const rows = (await res.json()) as { name: string; id?: string | null; updated_at?: string; metadata?: { eTag?: string } | null }[];
      // A folder comes back with no id and no metadata; every file has both.
      const files = rows.filter((r) => r.metadata || r.id !== null);
      return new Map(files.map((r) => [r.name, String(r.metadata?.eTag ?? r.updated_at ?? "")]));
    },
    get(name) {
      return fetch(`${storage}/authenticated/${BUCKET}/${name}`, { headers: service });
    },
    async sign(names, seconds) {
      if (!names.length) return new Map();
      const res = await fetch(`${storage}/sign/${BUCKET}`, {
        method: "POST", headers: { ...service, "Content-Type": "application/json" },
        body: JSON.stringify({ expiresIn: seconds, paths: names }),
      });
      if (!res.ok) throw new Error(`sign ${res.status}`);
      const rows = (await res.json()) as { path: string; signedURL?: string; error?: string | null }[];
      return new Map(rows.filter((r) => r.signedURL).map((r) => [r.path, `${base}/storage/v1${r.signedURL}`]));
    },
  };
}

export interface R2Config { accountId: string; bucket: string; accessKeyId: string; secretAccessKey: string }

/** A private R2 bucket, read through its S3-compatible endpoint with presigned URLs. */
export function r2Store(cfg: R2Config, now: () => Date = () => new Date()): BlobStore {
  const host = `${cfg.accountId}.r2.cloudflarestorage.com`;
  const signer = (path: string, query: Record<string, string>, seconds: number) => presign({
    method: "GET", host, path, query, accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey,
    region: "auto", service: "s3", now: now(), expires: seconds,
  });
  return {
    kind: "r2",
    async list() {
      const tags = new Map<string, string>();
      let token: string | null = null;
      for (let page = 0; page < 50; page++) {
        const query: Record<string, string> = { "list-type": "2", "max-keys": "1000" };
        if (token) query["continuation-token"] = token;
        const res = await fetch(await signer(`/${cfg.bucket}`, query, 300));
        if (!res.ok) throw new Error(`list ${res.status}`);
        const page_ = parseListing(await res.text());
        for (const [k, v] of page_.tags) tags.set(k, v);
        if (!page_.next) return tags;
        token = page_.next;
      }
      throw new Error("list: too many pages");
    },
    async get(name) {
      return fetch(await signer(`/${cfg.bucket}/${name}`, {}, 300));
    },
    async sign(names, seconds) {
      const out = new Map<string, string>();
      for (const name of names) out.set(name, await signer(`/${cfg.bucket}/${name}`, {}, seconds));
      return out;
    },
  };
}

/** R2 when all four secrets are set, else the Supabase bucket. */
export function storeFromEnv(env: (name: string) => string | undefined, base: string, serviceKey: string): BlobStore {
  const cfg = {
    accountId: env("R2_ACCOUNT_ID") ?? "", bucket: env("R2_BUCKET") ?? "",
    accessKeyId: env("R2_ACCESS_KEY_ID") ?? "", secretAccessKey: env("R2_SECRET_ACCESS_KEY") ?? "",
  };
  return Object.values(cfg).every((v) => v.trim()) ? r2Store(cfg) : supabaseStore(base, serviceKey);
}

// ---------- ListObjectsV2 ----------

const XML_ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
function unxml(s: string): string {
  return s.replace(/&(amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);/g, (_, e: string) =>
    e[0] === "#" ? String.fromCodePoint(e[1] === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : XML_ENTITIES[e]);
}
const tag = (xml: string, name: string) => {
  const m = xml.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`));
  return m ? unxml(m[1]) : null;
};

/** One page of a ListObjectsV2 reply: each key's ETag (quotes dropped) and the next page's token. */
export function parseListing(xml: string): { tags: Map<string, string>; next: string | null } {
  const tags = new Map<string, string>();
  for (const m of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
    const key = tag(m[1], "Key");
    if (key !== null) tags.set(key, (tag(m[1], "ETag") ?? "").replace(/^"|"$/g, ""));
  }
  const truncated = tag(xml, "IsTruncated") === "true";
  return { tags, next: truncated ? tag(xml, "NextContinuationToken") : null };
}

// ---------- Signature Version 4, query form ----------

const te = new TextEncoder();
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

async function hmac(key: Uint8Array<ArrayBuffer> | string, msg: string): Promise<Uint8Array<ArrayBuffer>> {
  const raw = typeof key === "string" ? te.encode(key) : key;
  const k = await crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, te.encode(msg)));
}

/** RFC 3986 encoding as SigV4 wants it: everything but unreserved characters. */
export function uriEncode(s: string): string {
  return encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

export interface PresignInput {
  method: string; host: string; path: string; query: Record<string, string>;
  accessKeyId: string; secretAccessKey: string; region: string; service: string; now: Date; expires: number;
}

/** A presigned URL (headers signed: host only; body: UNSIGNED-PAYLOAD). */
export async function presign(p: PresignInput): Promise<string> {
  const amzDate = p.now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const day = amzDate.slice(0, 8);
  const scope = `${day}/${p.region}/${p.service}/aws4_request`;
  const params: Record<string, string> = {
    ...p.query,
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${p.accessKeyId}/${scope}`,
    "X-Amz-Date": amzDate,
    "X-Amz-Expires": String(p.expires),
    "X-Amz-SignedHeaders": "host",
  };
  const query = Object.entries(params).map(([k, v]) => [uriEncode(k), uriEncode(v)])
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, v]) => `${k}=${v}`).join("&");
  const path = p.path.split("/").map(uriEncode).join("/");
  const request = [p.method, path, query, `host:${p.host}\n`, "host", "UNSIGNED-PAYLOAD"].join("\n");
  const digest = hex(await crypto.subtle.digest("SHA-256", te.encode(request)));
  const toSign = ["AWS4-HMAC-SHA256", amzDate, scope, digest].join("\n");
  let key = await hmac(`AWS4${p.secretAccessKey}`, day);
  for (const part of [p.region, p.service, "aws4_request"]) key = await hmac(key, part);
  return `https://${p.host}${path}?${query}&X-Amz-Signature=${hex(await hmac(key, toSign))}`;
}
